/**
 * Tracks the real Financial_Line_Value__c record ID (when one exists) for
 * each (periodId, lineItemCode) pair. This is deliberately kept separate
 * from `draftStore`, which stores only `{value, displayValue}` per field
 * and has no notion of "the ID of the record backing this field" — that
 * concept doesn't exist in the flat-grid domain (a field is part of its
 * parent record, not its own record), but does here, since each cell is
 * its own child record that may or may not exist yet.
 *
 * Populated by the financial workbench page after `loadSpread()`, and
 * consulted by `financialSaveCoordinator.ts` to decide Create vs. Update,
 * then updated with newly-created IDs after a successful save.
 *
 * Also tracks an in-flight idempotency key per cell (FS-26/NF-019 — see
 * `docs/financial-spreading/concurrency-contract.md` §2) so a RETRIED Create
 * for a cell that has no `existingLineValueId` yet can recognize "I already
 * sent a Create for this exact cell and haven't heard back" and fall back to
 * a safe no-op/Update-when-known path instead of sending a second Create
 * blind. This is purely a client-side, in-memory guard — the server still
 * has no uniqueness constraint on (Financial_Period__c, Line_Item_Code__c)
 * (confirmed, `schema-inventory.md` SC-004), so it cannot protect against
 * two different browser tabs/sessions racing each other, only against this
 * one tab's own retry of a call it already made.
 */

function registryKey(periodId: string, lineItemCode: string): string {
	return `${periodId}:${lineItemCode}`;
}

export class FinancialLineValueRegistry {
	private idsByCell = new Map<string, string>();
	/** Idempotency key for a cell's in-flight (not yet confirmed success/failure) Create — see header comment. Cleared once the attempt resolves either way. */
	private pendingCreateKeyByCell = new Map<string, string>();

	clear(): void {
		this.idsByCell.clear();
		this.pendingCreateKeyByCell.clear();
	}

	set(periodId: string, lineItemCode: string, lineValueId: string): void {
		this.idsByCell.set(registryKey(periodId, lineItemCode), lineValueId);
	}

	get(periodId: string, lineItemCode: string): string | undefined {
		return this.idsByCell.get(registryKey(periodId, lineItemCode));
	}

	/**
	 * Called immediately before a Create is sent for a cell with no known
	 * `existingLineValueId` — BEFORE the network call, not after, so the key
	 * is already recorded if the request is interrupted mid-flight (a lost
	 * response is exactly the scenario this guards). Returns the idempotency
	 * key to send with the mutation: a freshly-minted one on the first
	 * attempt, or the SAME key as last time if a prior attempt for this exact
	 * cell never resolved (the retry case) — so the server-side (once it
	 * exists; see the concurrency contract) can recognize a replay.
	 */
	beginCreate(periodId: string, lineItemCode: string): string {
		const key = registryKey(periodId, lineItemCode);
		const existing = this.pendingCreateKeyByCell.get(key);
		if (existing) return existing;
		const fresh = crypto.randomUUID();
		this.pendingCreateKeyByCell.set(key, fresh);
		return fresh;
	}

	/** True when a Create for this cell was started via `beginCreate` and has not yet been resolved by `resolveCreate` — the signal that a new save attempt for this cell is a RETRY, not a first attempt. */
	hasPendingCreate(periodId: string, lineItemCode: string): boolean {
		return this.pendingCreateKeyByCell.has(registryKey(periodId, lineItemCode));
	}

	/** Called once a Create attempt for this cell resolves, success or failure — clears the in-flight marker so a genuinely NEW edit to this cell later starts a fresh idempotency key rather than reusing a stale one. */
	resolveCreate(periodId: string, lineItemCode: string): void {
		this.pendingCreateKeyByCell.delete(registryKey(periodId, lineItemCode));
	}
}

/** Single shared instance — one financial workbench is open at a time, same assumption the rest of the editing engine makes about there being one active draft session. */
export const financialLineValueRegistry = new FinancialLineValueRegistry();
