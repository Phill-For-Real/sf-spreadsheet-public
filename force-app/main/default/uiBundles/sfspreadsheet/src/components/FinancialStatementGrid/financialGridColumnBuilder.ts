import type { ColDef, ValueGetterParams } from "ag-grid-community";
import type { LineItemTemplateRow, Period } from "../../types/financialSpread";
import { useDraftStore } from "../../editing/draftStore";
import { evaluateFormula } from "../../editing/formulaEvaluator";
import { FINANCIAL_LINE_VALUE_OBJECT } from "../../editing/financialSaveCoordinator";

/**
 * One grid row: a line item from the statement template. Rows are fixed by
 * the template (Financial_Line_Item__mdt), unlike the flat SpreadsheetGrid
 * where rows are records — this grid is the transpose, so "row data" here
 * is config, not business data.
 */
export type FinancialGridRowData = LineItemTemplateRow;

/**
 * Pinned first column: the line item's label, indented per the template's
 * Indent_Level__c. Uses `cellStyle` (plain style object) rather than a
 * custom `cellRenderer` — a `cellRenderer` returning a raw DOM node (as
 * opposed to a React component) crashes under `ag-grid-react`'s React
 * rendering path with "Objects are not valid as a React child," so
 * indentation/weight styling is applied via `cellStyle` instead, which AG
 * Grid applies directly to its own cell wrapper element.
 */
export function buildLineItemLabelColumn(): ColDef<FinancialGridRowData> {
	return {
		colId: "__lineItemLabel",
		headerName: "Line Item",
		pinned: "left",
		editable: false,
		resizable: true,
		sortable: false,
		filter: false,
		minWidth: 220,
		cellClass: (params) => {
			const classes = ["spreadsheet-cell--readonly"];
			if (params.data?.rowType === "SectionHeader") classes.push("financial-grid-row--header");
			if (params.data?.rowType === "Subtotal" || params.data?.rowType === "Total") classes.push("financial-grid-row--total");
			return classes;
		},
		cellStyle: (params) => ({
			paddingLeft: `${(params.data?.indentLevel ?? 0) * 16 + 8}px`,
			fontWeight: params.data?.rowType === "Total" || params.data?.rowType === "SectionHeader" ? 600 : 400,
		}),
		valueGetter: (params) => params.data?.label ?? "",
	};
}

/**
 * Looks up the current value (draft-over-baseline, via the shared draft
 * store — same precedence rule as the flat grid) for one row's code within
 * one period, resolving to 0 when nothing has been entered yet so a
 * calculated row can always render a number.
 */
function getRowValueForPeriod(period: Period, code: string): number | null {
	const cell = useDraftStore.getState().getCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: period.periodId, fieldApiName: code });
	if (cell.value === null || cell.value === undefined || cell.value === "") return null;
	const num = Number(cell.value);
	return Number.isNaN(num) ? null : num;
}

/**
 * Builds the value for a calculated (Subtotal/Total) row by evaluating its
 * Formula__c against the other rows' current values for the same period —
 * recomputed live on every render via the same draft-store subscription the
 * flat grid uses to force a refresh on any draft change (see
 * FinancialStatementGrid.tsx), so a Subtotal updates the instant a
 * contributing line item is edited, before anything is saved.
 *
 * A formula can reference another calculated row (e.g. Net Income's
 * "GROSS_PROFIT - OPEX - DandA" references the Gross Profit subtotal, not
 * just plain line items), so this resolves each referenced code
 * recursively rather than only looking up plain LineItem rows — resolving
 * only plain rows would silently treat every calculated reference as 0.
 * `visiting` guards against a cyclical Formula__c configuration (e.g. two
 * rows that reference each other) turning into infinite recursion. It must
 * track only the chain of ANCESTOR rows currently being evaluated (the
 * current call stack), not every row ever visited anywhere in the tree —
 * so each code is removed from `visiting` again before returning. Without
 * that removal, evaluating one calculated row (e.g. Total Assets) as a
 * *sibling* lookup while computing a second calculated row (e.g. Net
 * Worth's reference to Total Liabilities) would permanently mark Total
 * Liabilities as "visited" even outside any real cycle, so Net Worth's own
 * later, legitimate reference to Total Liabilities would wrongly resolve
 * to 0 — exactly the bug this comment is warning against re-introducing.
 */
export function evaluateRowForPeriod(
	row: FinancialGridRowData,
	period: Period,
	allRows: FinancialGridRowData[],
	visiting: Set<string> = new Set(),
): number | null {
	if (!row.formula) return null;
	if (visiting.has(row.code)) return 0;
	visiting.add(row.code);

	try {
		const valuesByCode = new Map<string, number | null>();
		for (const otherRow of allRows) {
			if (otherRow.code === row.code) continue;
			valuesByCode.set(
				otherRow.code,
				otherRow.isCalculated ? evaluateRowForPeriod(otherRow, period, allRows, visiting) : getRowValueForPeriod(period, otherRow.code),
			);
		}

		return evaluateFormula(row.formula, valuesByCode);
	} catch {
		return null;
	} finally {
		visiting.delete(row.code);
	}
}

function formatCurrency(value: unknown): string {
	if (value === null || value === undefined || value === "") return "";
	const num = Number(value);
	if (Number.isNaN(num)) return "";
	return num.toLocaleString(undefined, { style: "currency", currency: "USD" });
}

/**
 * Common-size ("vertical") analysis: the row Financial_Line_Item__mdt code
 * whose value is the percentage base for each statement type — Total
 * Revenue for the Income Statement, Total Assets for the Balance Sheet, per
 * the feature spec (ideas/inprocess/common_size_analysis_prompt.md).
 * Statement types with no entry here (e.g. PersonalFinancialStatement)
 * simply never render in common-size mode — the toggle has no effect on
 * them and their columns keep showing currency.
 */
export const COMMON_SIZE_BASE_CODE_BY_STATEMENT_TYPE: Record<string, string> = {
	IncomeStatement: "NET_REVENUE",
	BalanceSheet: "TOTAL_ASSETS",
};

/**
 * Resolves the current value of a statement's common-size base row (e.g.
 * Net Revenue, Total Assets) for one period, the same way any other cell's
 * value is resolved — through the draft store for a plain line item, or
 * through `evaluateRowForPeriod` when the base row is itself calculated
 * (as Total Assets is). Returns null when the statement type has no
 * configured base, the base row isn't part of this template, or the base
 * value hasn't been entered/can't be computed yet.
 */
function getCommonSizeBaseValueForPeriod(statementType: string, period: Period, allRows: FinancialGridRowData[]): number | null {
	const baseCode = COMMON_SIZE_BASE_CODE_BY_STATEMENT_TYPE[statementType];
	if (!baseCode) return null;
	const baseRow = allRows.find((row) => row.code === baseCode);
	if (!baseRow) return null;
	return baseRow.isCalculated ? evaluateRowForPeriod(baseRow, period, allRows) : getRowValueForPeriod(period, baseRow.code);
}

/**
 * Formats a raw cell value as a percentage of the statement's common-size
 * base (e.g. "56.0%" for COGS over Net Revenue). Division-by-zero and
 * missing-base are both edge cases the feature spec calls out explicitly —
 * handled here by returning "" (a blank cell) rather than NaN/Infinity,
 * matching the null-safety pattern `getRowValueForPeriod`/
 * `evaluateRowForPeriod` already use elsewhere in this file.
 */
export function formatCommonSizePercent(rawValue: unknown, baseValue: number | null): string {
	if (rawValue === null || rawValue === undefined || rawValue === "") return "";
	const num = Number(rawValue);
	if (Number.isNaN(num)) return "";
	if (baseValue === null || baseValue === 0) return "";
	return `${((num / baseValue) * 100).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

/**
 * Builds one AG Grid column per period. Non-editable rows (SectionHeader,
 * Subtotal, Total) never enter edit mode regardless of period, matching the
 * flat grid's rule that read-only cells are enforced at the grid level, not
 * just by validation. A Subtotal/Total cell displays its live formula
 * result; a plain LineItem cell reads/writes through the draft store using
 * the period as the "record" and the line item code as the "field" — see
 * editing/financialSaveCoordinator.ts's header comment for why that key
 * convention is safe to reuse from the flat-grid editing engine unchanged.
 *
 * `isVerticalAnalysis` (the common-size toggle) is purely a display-layer
 * concern: it only swaps `valueFormatter`'s output between a dollar string
 * and a percent-of-base string. `valueGetter`/`valueSetter` always read and
 * write the raw dollar amount through the draft store, completely
 * unaffected by the toggle — so editing, validation, and dirty/error
 * tracking all keep working against real dollar values, and AG Grid's
 * built-in cell editor shows/accepts that same raw value when a cell is
 * double-clicked, toggle on or off (see FinancialStatementGrid.tsx's header
 * comment for why no custom cellEditor/valueParser is needed for this).
 */
export function buildPeriodColumn(
	period: Period,
	allRows: FinancialGridRowData[],
	statementType: string,
	isVerticalAnalysis: boolean,
): ColDef<FinancialGridRowData> {
	return {
		colId: period.periodId,
		headerName: period.label,
		resizable: true,
		sortable: false,
		filter: false,
		minWidth: 140,
		type: "rightAligned",
		editable: (params) => !!params.data && !params.data.isCalculated && params.data.isEditable,
		cellClass: (params) => {
			const classes: string[] = [];
			const row = params.data;
			if (!row) return classes;
			if (row.isCalculated || !row.isEditable) classes.push("spreadsheet-cell--readonly");
			if (!row.isCalculated) {
				const cell = useDraftStore.getState().getCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: period.periodId, fieldApiName: row.code });
				if (cell.isDirty) classes.push("spreadsheet-cell--dirty");
				if (cell.errors.length > 0) classes.push("spreadsheet-cell--error");
			}
			return classes;
		},
		valueGetter: (params: ValueGetterParams<FinancialGridRowData>) => {
			const row = params.data;
			if (!row) return null;
			if (row.rowType === "SectionHeader") return null;
			if (row.isCalculated) return evaluateRowForPeriod(row, period, allRows);
			return getRowValueForPeriod(period, row.code);
		},
		valueSetter: (params) => {
			const row = params.data;
			if (!row || row.isCalculated || !row.isEditable) return false;
			useDraftStore.getState().setCellValue(
				{ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: period.periodId, fieldApiName: row.code },
				params.newValue === "" ? null : params.newValue,
			);
			return true;
		},
		valueFormatter: (params) => {
			const row = params.data;
			if (isVerticalAnalysis && row && row.rowType !== "SectionHeader" && COMMON_SIZE_BASE_CODE_BY_STATEMENT_TYPE[statementType]) {
				const baseValue = getCommonSizeBaseValueForPeriod(statementType, period, allRows);
				return formatCommonSizePercent(params.value, baseValue);
			}
			return formatCurrency(params.value);
		},
		cellEditor: "agNumberCellEditor",
		tooltipValueGetter: (params) => {
			const row = params.data;
			if (!row || row.isCalculated) return undefined;
			const cell = useDraftStore.getState().getCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: period.periodId, fieldApiName: row.code });
			return cell.errors.length > 0 ? cell.errors.join(" ") : undefined;
		},
	};
}

export function buildFinancialColumnDefs(
	periods: Period[],
	templateRows: LineItemTemplateRow[],
	statementType: string,
	isVerticalAnalysis = false,
): ColDef<FinancialGridRowData>[] {
	const sortedPeriods = [...periods].sort((a, b) => a.sequence - b.sequence);
	return [
		buildLineItemLabelColumn(),
		...sortedPeriods.map((period) => buildPeriodColumn(period, templateRows, statementType, isVerticalAnalysis)),
	];
}
