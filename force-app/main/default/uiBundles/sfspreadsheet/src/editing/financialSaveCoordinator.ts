import type { FinancialSpreadRepository, LineValueChange, LineValueSaveResult } from "../types/financialSpread";
import { useDraftStore } from "./draftStore";
import { financialLineValueRegistry } from "./financialLineValueRegistry";
import { recordKeyToString } from "../types/record";

/**
 * The financial-grid counterpart to editing/saveCoordinator.ts. Reuses
 * `draftStore` as-is (see components/FinancialStatementGrid for the key
 * convention: `{objectApiName: "Financial_Line_Value__c", recordId:
 * periodId, fieldApiName: lineItemCode}`), but the save plan it builds is
 * fundamentally different: `saveCoordinator.ts` groups drafts into one
 * RecordChange per record (N changed fields -> 1 mutation); here, one
 * period's N changed line items are N separate child records, so the plan
 * is a flat list of per-cell LineValueChange entries, not grouped at all.
 */

export const FINANCIAL_LINE_VALUE_OBJECT = "Financial_Line_Value__c";

export interface FinancialSavePlan {
	changes: LineValueChange[];
	/** (periodId, lineItemCode) cells with a current validation error, excluded from the plan. */
	blockedCells: { periodId: string; lineItemCode: string }[];
	/** True for a change that is a RETRY of a Create this tab already attempted for that exact cell and never heard back from — see `financialLineValueRegistry.beginCreate`. Not yet acted on by any repository (no server-side idempotency-key support exists today — see `docs/financial-spreading/concurrency-contract.md` §2), but recorded on the plan so a future repository implementation, or a test, can tell a first attempt from a replay without re-deriving it from registry internals. */
	retriedCreateCells: { periodId: string; lineItemCode: string }[];
}

/**
 * Builds the save plan from pending drafts whose objectApiName matches the
 * financial-grid convention, resolving each cell's existing
 * Financial_Line_Value__c ID (if any) from financialLineValueRegistry so
 * the repository knows whether to Create or Update — there is no
 * database-level uniqueness constraint on (Financial_Period__c,
 * Line_Item_Code__c) to infer this from server-side, so it must come from
 * data already loaded into the registry when the spread was loaded.
 */
export function buildFinancialSavePlan(): FinancialSavePlan {
	const state = useDraftStore.getState();
	const changes: LineValueChange[] = [];
	const blockedCells: FinancialSavePlan["blockedCells"] = [];
	const retriedCreateCells: FinancialSavePlan["retriedCreateCells"] = [];

	for (const draft of state.drafts.values()) {
		if (draft.key.objectApiName !== FINANCIAL_LINE_VALUE_OBJECT) continue;

		const periodId = draft.key.recordId;
		const lineItemCode = draft.key.fieldApiName;

		if (draft.validationErrors.length > 0) {
			blockedCells.push({ periodId, lineItemCode });
			continue;
		}

		const newValue = draft.newValue === null || draft.newValue === undefined ? null : Number(draft.newValue);
		const existingLineValueId = financialLineValueRegistry.get(periodId, lineItemCode);

		if (!existingLineValueId && financialLineValueRegistry.hasPendingCreate(periodId, lineItemCode)) {
			// A prior Create for this exact cell was started and never
			// resolved (see `financialLineValueRegistry.beginCreate`'s header
			// comment) — this save attempt is a retry of that same logical
			// write, not a brand-new one.
			retriedCreateCells.push({ periodId, lineItemCode });
		}

		changes.push({
			periodId,
			lineItemCode,
			existingLineValueId,
			newValue,
		});
	}

	return { changes, blockedCells, retriedCreateCells };
}

export interface FinancialSaveOutcome extends LineValueSaveResult {
	blockedCells: { periodId: string; lineItemCode: string }[];
}

/**
 * Executes the deliberate "Save Changes" workflow for a financial
 * statement grid. Successful cells have their drafts cleared and the
 * registry updated with the (possibly newly-created) record ID, so a
 * second save of the same cell correctly performs an Update. Failed cells
 * keep their drafts intact — one cell's failure never discards another
 * cell's unsaved edit, same guarantee as the flat-grid save coordinator.
 */
export async function saveFinancialChanges(repository: FinancialSpreadRepository): Promise<FinancialSaveOutcome> {
	const { changes, blockedCells } = buildFinancialSavePlan();

	if (changes.length === 0) {
		return { successes: [], failures: [], blockedCells };
	}

	// Mark every Create (no existingLineValueId yet) as in-flight BEFORE the
	// network call, not after — see financialLineValueRegistry.beginCreate's
	// header comment. If this exact save attempt is interrupted (the SDK
	// throws, the tab closes, the response is lost) the marker survives and
	// the NEXT save attempt for the same cell is recognizable as a retry via
	// `hasPendingCreate`, rather than looking identical to a first attempt.
	for (const change of changes) {
		if (!change.existingLineValueId) {
			financialLineValueRegistry.beginCreate(change.periodId, change.lineItemCode);
		}
	}

	let result: LineValueSaveResult;
	try {
		result = await repository.saveLineValues(changes);
	} finally {
		// Resolve every Create attempt's in-flight marker once the call
		// settles, success or failure — a thrown/rejected call must still
		// clear the marker (via `finally`), otherwise a cell whose Create
		// genuinely failed outright (not merely "response lost") would be
		// stuck forever reporting itself as "a retry," even after the user
		// fixes the underlying problem and the save genuinely succeeds.
		for (const change of changes) {
			if (!change.existingLineValueId) {
				financialLineValueRegistry.resolveCreate(change.periodId, change.lineItemCode);
			}
		}
	}

	for (const success of result.successes) {
		financialLineValueRegistry.set(success.periodId, success.lineItemCode, success.lineValueId);
	}

	// draftStore.markSaved clears drafts AND advances the baseline by
	// replacing a whole record — neither half of that is safe to reuse
	// as-is here: it clears by record key prefix (objectApiName:recordId),
	// which would wipe EVERY line item for a period even if only some of
	// its cells succeeded (periods, not individual cells, share that
	// "record" identity by convention — see this file's header comment),
	// and it replaces a record's fields wholesale rather than merging one
	// saved field into whatever baseline already existed. So both the
	// draft-clearing and the baseline-advancing are done here at per-cell
	// granularity instead. Undo/redo stacks are still cleared wholesale on
	// any success, same history-boundary rule as the flat-grid coordinator:
	// a committed Salesforce write is never undoable, even if other
	// pending cells remain in draft afterward.
	applySuccessfulFinancialSaves(result.successes, changes);

	return { ...result, blockedCells };
}

/**
 * For each successfully-saved cell: clears its draft and merges its new
 * value into the period's baseline record (creating that baseline record
 * if this was the period's first-ever saved value), so the saved value
 * keeps displaying after the draft clears instead of falling back to an
 * empty pre-save baseline. Any other draft on the same period record is
 * left untouched — unlike `draftStore.markSaved`, which clears/replaces an
 * entire record by key prefix.
 */
function applySuccessfulFinancialSaves(successes: LineValueSaveResult["successes"], changes: LineValueChange[]): void {
	if (successes.length === 0) return;

	const changeByCell = new Map(changes.map((c) => [`${c.periodId}:${c.lineItemCode}`, c]));

	useDraftStore.setState((state) => {
		const drafts = new Map(state.drafts);
		const records = new Map(state.records);

		for (const success of successes) {
			const draftKey = `${FINANCIAL_LINE_VALUE_OBJECT}:${success.periodId}:${success.lineItemCode}`;
			drafts.delete(draftKey);

			const change = changeByCell.get(`${success.periodId}:${success.lineItemCode}`);
			if (!change) continue;

			const recordKey = recordKeyToString({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: success.periodId });
			const existingRecord = records.get(recordKey) ?? { key: { objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: success.periodId }, fields: {} };
			records.set(recordKey, {
				...existingRecord,
				fields: {
					...existingRecord.fields,
					[success.lineItemCode]: {
						value: change.newValue,
						displayValue: change.newValue === null ? null : String(change.newValue),
					},
				},
			});
		}

		return { drafts, records, undoStack: [], redoStack: [] };
	});
}
