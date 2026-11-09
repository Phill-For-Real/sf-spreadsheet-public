import { useEffect } from "react";
import { useDraftStore } from "../editing/draftStore";
import { FINANCIAL_LINE_VALUE_OBJECT } from "../editing/financialSaveCoordinator";
import { computeAllProjectedValues, type ProjectionAssumptionsByScenario } from "../editing/projectionEngine";
import type { LineItemTemplateRow, Period } from "../types/financialSpread";

/**
 * Live-recomputes every projection-driven cell (Revenue/COGS/OpEx on each
 * "Projected" period) and writes the result straight into the draft store
 * via `setCellValue` — the SAME write path a manual cell edit uses (see
 * financialGridColumnBuilder.ts's `valueSetter`). This is the deliberate
 * design choice called out in the feature spec and in this app's save
 * coordinator boundary: a projected value becomes an ordinary dirty draft,
 * so `financialSaveCoordinator.ts`'s existing save-plan/autosave machinery
 * picks it up and saves it with ZERO special-casing, exactly like a typed
 * value. The cell stays non-editable in the GRID (see
 * `isProjectedAndDriven` in financialGridColumnBuilder.ts) — this hook is
 * the only writer for those cells, the user can't type over them, but the
 * value underneath is a perfectly ordinary draft as far as save/undo/redo
 * are concerned.
 *
 * Runs as a `useEffect` (not inline during render) because it has a side
 * effect on another store; re-runs whenever:
 * - `assumptions` changes (user edited a growth-rate input) — the spec's
 *   "if the user changes 5% to 7%, the column updates instantly" case.
 * - `periods` changes (a period was added/reordered).
 * - `templateRows` changes (a different statement type's rows loaded).
 * - any OTHER draft changes (`drafts`, subscribed via the store hook below)
 *   — e.g. the user edits a historical period's actual Revenue, which must
 *   ripple forward through every later Projected period's chain.
 *
 * Guards against infinite effect loops (writing a draft changes `drafts`,
 * which is this effect's own dependency) by only calling `setCellValue`
 * when the newly computed value actually differs from what's already
 * stored for that cell — once the store reflects the computed values, a
 * second pass computes the identical numbers and writes nothing, so the
 * effect settles after one extra render instead of looping forever.
 */
export function useProjectionRecompute(
	periods: Period[],
	templateRows: LineItemTemplateRow[],
	assumptionsByScenario: ProjectionAssumptionsByScenario | null,
): void {
	const drafts = useDraftStore((s) => s.drafts);

	useEffect(() => {
		const hasProjectedPeriod = periods.some((p) => p.periodType === "Projected");
		if (!hasProjectedPeriod) return;

		const driverCodesPresent = new Set(templateRows.map((row) => row.code));
		const state = useDraftStore.getState();

		const getActualValue = (periodId: string, lineItemCode: string): number | null => {
			const cell = state.getCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: periodId, fieldApiName: lineItemCode });
			if (cell.value === null || cell.value === undefined || cell.value === "") return null;
			const num = Number(cell.value);
			return Number.isNaN(num) ? null : num;
		};

		const projectedValues = computeAllProjectedValues(periods, driverCodesPresent, assumptionsByScenario, getActualValue);

		for (const projected of projectedValues) {
			const current = getActualValue(projected.periodId, projected.lineItemCode);
			if (current === projected.value) continue;
			state.setCellValue(
				{ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: projected.periodId, fieldApiName: projected.lineItemCode },
				projected.value,
			);
		}
	}, [periods, templateRows, assumptionsByScenario, drafts]);
}
