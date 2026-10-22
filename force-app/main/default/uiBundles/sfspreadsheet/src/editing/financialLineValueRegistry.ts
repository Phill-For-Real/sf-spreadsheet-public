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
 */

function registryKey(periodId: string, lineItemCode: string): string {
	return `${periodId}:${lineItemCode}`;
}

export class FinancialLineValueRegistry {
	private idsByCell = new Map<string, string>();

	clear(): void {
		this.idsByCell.clear();
	}

	set(periodId: string, lineItemCode: string, lineValueId: string): void {
		this.idsByCell.set(registryKey(periodId, lineItemCode), lineValueId);
	}

	get(periodId: string, lineItemCode: string): string | undefined {
		return this.idsByCell.get(registryKey(periodId, lineItemCode));
	}
}

/** Single shared instance — one financial workbench is open at a time, same assumption the rest of the editing engine makes about there being one active draft session. */
export const financialLineValueRegistry = new FinancialLineValueRegistry();
