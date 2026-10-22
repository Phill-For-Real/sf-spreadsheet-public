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
 * Maps the short alias used in a Formula__c cross-statement reference
 * (e.g. `BS.TOTAL_LIABILITIES`) to the Statement_Type__c it refers to.
 * Deliberately a plain object (not metadata-driven) — unlike which
 * statement types apply to which subject (Spread_Subject_Mapping__mdt),
 * the set of *aliases* a formula author can type is a formula-grammar
 * concern, not a per-org configuration concern, so it lives in code next
 * to the rest of the grammar (see editing/formulaEvaluator.ts's header
 * comment for the grammar itself).
 */
export const STATEMENT_PREFIXES: Record<string, string> = {
	IS: "IncomeStatement",
	BS: "BalanceSheet",
	PFS: "PersonalFinancialStatement",
	KR: "KeyRatios",
};

/** All statement templates currently loaded for this spread, keyed by Statement_Type__c — what a cross-statement formula reference resolves against. */
export type TemplatesByStatementType = Record<string, FinancialGridRowData[]>;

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
 * A formula can reference another calculated row in the SAME statement
 * (e.g. Net Income's "GROSS_PROFIT - OPEX - DandA" references the Gross
 * Profit subtotal, not just plain line items), so this resolves each
 * referenced code recursively rather than only looking up plain LineItem
 * rows — resolving only plain rows would silently treat every calculated
 * reference as 0.
 *
 * A formula can also reference a row in a DIFFERENT statement via a
 * `PREFIX.CODE` token (e.g. a Key Ratios row's "BS.TOTAL_LIABILITIES /
 * BS.TOTAL_EQUITY") — see editing/formulaEvaluator.ts's grammar and
 * STATEMENT_PREFIXES above for the alias mapping. `templatesByStatementType`
 * is the full set of templates loaded for this spread (every statement type
 * applicable to the subject, per Spread_Subject_Mapping__mdt), which is what
 * makes that resolution possible — a single statement's `allRows` alone has
 * no way to find a row that lives in another statement.
 *
 * `visiting` guards against a cyclical Formula__c configuration (e.g. two
 * rows that reference each other, directly or across statements) turning
 * into infinite recursion. Entries are namespaced by statement
 * (`statementType:code`) so a code that happens to collide across two
 * statements' templates (e.g. two different statements both defining a
 * "TOTAL" row) isn't treated as the same node for cycle-detection purposes.
 * It must track only the chain of ANCESTOR rows currently being evaluated
 * (the current call stack), not every row ever visited anywhere in the
 * tree — so each key is removed from `visiting` again before returning
 * (try/finally, unconditionally). Without that removal, evaluating one
 * calculated row (e.g. Total Assets) as a *sibling* lookup while computing
 * a second calculated row (e.g. Net Worth's reference to Total Liabilities)
 * would permanently mark Total Liabilities as "visited" even outside any
 * real cycle, so Net Worth's own later, legitimate reference to Total
 * Liabilities would wrongly resolve to 0 — exactly the bug this comment is
 * warning against re-introducing (see financialGridColumnBuilder.test.ts's
 * "Net Worth" regression test, and its cross-statement counterpart for Key
 * Ratios).
 */
export function evaluateRowForPeriod(
	row: FinancialGridRowData,
	period: Period,
	allRows: FinancialGridRowData[],
	visiting: Set<string> = new Set(),
	templatesByStatementType: TemplatesByStatementType = {},
): number | null {
	if (!row.formula) return null;
	const visitKey = `${row.statementType}:${row.code}`;
	if (visiting.has(visitKey)) return 0;
	visiting.add(visitKey);

	try {
		const valuesByCode = new Map<string, number | null>();
		for (const otherRow of allRows) {
			if (otherRow.code === row.code) continue;
			valuesByCode.set(
				otherRow.code,
				otherRow.isCalculated
					? evaluateRowForPeriod(otherRow, period, allRows, visiting, templatesByStatementType)
					: getRowValueForPeriod(period, otherRow.code),
			);
		}

		const resolveCrossStatement = (statementPrefix: string, code: string): number | null => {
			const statementType = STATEMENT_PREFIXES[statementPrefix];
			if (!statementType) return null;
			const otherStatementRows = templatesByStatementType[statementType];
			if (!otherStatementRows) return null;
			const otherRow = otherStatementRows.find((r) => r.code === code);
			if (!otherRow) return null;

			return otherRow.isCalculated
				? evaluateRowForPeriod(otherRow, period, otherStatementRows, visiting, templatesByStatementType)
				: getRowValueForPeriod(period, otherRow.code);
		};

		return evaluateFormula(row.formula, valuesByCode, resolveCrossStatement);
	} catch {
		return null;
	} finally {
		visiting.delete(visitKey);
	}
}

function formatCurrency(value: unknown): string {
	if (value === null || value === undefined || value === "") return "";
	const num = Number(value);
	if (Number.isNaN(num)) return "";
	return num.toLocaleString(undefined, { style: "currency", currency: "USD" });
}

/**
 * Ratio rows (Key Ratios statement) display as a plain decimal with an "x"
 * suffix (e.g. "1.35x"), the conventional notation for DSCR/Current
 * Ratio/Debt-to-Equity — currency formatting would be actively misleading
 * for a dimensionless ratio. A `null` result (e.g. safe-division-by-zero
 * from editing/formulaEvaluator.ts, such as a Debt-to-Equity row before any
 * equity has been entered) renders as "—" rather than "$0.00" or blank, so
 * it's visually distinct from "the ratio is legitimately zero."
 */
function formatRatio(value: unknown): string {
	if (value === null || value === undefined || value === "") return "—";
	const num = Number(value);
	if (Number.isNaN(num)) return "—";
	return `${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}x`;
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
 * `templatesByStatementType` is threaded through to `evaluateRowForPeriod`
 * so a calculated row's formula can resolve a `PREFIX.CODE` cross-statement
 * reference against every statement loaded for this spread, not just
 * `allRows` (this statement's own rows) — see that function's header
 * comment. It defaults to `{}` so existing callers/tests that only care
 * about same-statement formulas don't need to pass it.
 */
export function buildPeriodColumn(
	period: Period,
	allRows: FinancialGridRowData[],
	templatesByStatementType: TemplatesByStatementType = {},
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
			if (row.isCalculated) return evaluateRowForPeriod(row, period, allRows, undefined, templatesByStatementType);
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
		valueFormatter: (params) => (params.data?.statementType === "KeyRatios" ? formatRatio(params.value) : formatCurrency(params.value)),
		cellEditor: "agNumberCellEditor",
		tooltipValueGetter: (params) => {
			const row = params.data;
			if (!row || row.isCalculated) return undefined;
			const cell = useDraftStore.getState().getCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: period.periodId, fieldApiName: row.code });
			return cell.errors.length > 0 ? cell.errors.join(" ") : undefined;
		},
	};
}

/**
 * `templatesByStatementType` defaults to `{}` for the same reason as
 * `buildPeriodColumn` — most callers (and all existing tests) build columns
 * for a statement with no cross-statement references and don't need it.
 */
export function buildFinancialColumnDefs(
	periods: Period[],
	templateRows: LineItemTemplateRow[],
	templatesByStatementType: TemplatesByStatementType = {},
): ColDef<FinancialGridRowData>[] {
	const sortedPeriods = [...periods].sort((a, b) => a.sequence - b.sequence);
	return [buildLineItemLabelColumn(), ...sortedPeriods.map((period) => buildPeriodColumn(period, templateRows, templatesByStatementType))];
}
