import type { ColDef, ValueGetterParams } from "ag-grid-community";
import type { CustomCellRendererProps } from "ag-grid-react";
import { ChevronDown, ChevronRight, Trash2 } from "lucide-react";
import type { FinancialDetailItem, LineItemTemplateRow, Period } from "../../types/financialSpread";
import { useDraftStore } from "../../editing/draftStore";
import { DETAIL_ITEM_OBJECT } from "../../editing/detailItemSaveCoordinator";
import { evaluateFormula } from "../../editing/formulaEvaluator";
import { FINANCIAL_LINE_VALUE_OBJECT } from "../../editing/financialSaveCoordinator";
import { isProjectionDriven } from "../../editing/projectionEngine";
import { isCollapsibleRow } from "./lineItemHierarchy";
import { ExplainValuePanel } from "../financialSpreads/ExplainValuePanel";

/** Every itemized detail row for a spread, keyed by `periodId` — what a detail-aggregated row (see `LineItemTemplateRow.isDetailAggregated`) sums over. */
export type DetailItemsByPeriod = Record<string, FinancialDetailItem[]>;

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
	CF: "CashFlowStatement",
	KR: "KeyRatios",
	LBO: "LBO_CashFlow",
	LBO_DS: "LBO_DebtSchedule",
	LBO_RW: "LBO_ReturnsWaterfall",
	CRENOI: "CRE_NOI_Statement",
};

/** All statement templates currently loaded for this spread, keyed by Statement_Type__c — what a cross-statement formula reference resolves against. */
export type TemplatesByStatementType = Record<string, FinancialGridRowData[]>;

/**
 * The label cell's React-element content: the indentation/weight styling
 * stays on `cellStyle`/`cellClass` below (unchanged, per the comment on
 * `buildLineItemLabelColumn`) — this renderer only adds a clickable chevron
 * in front of a `SectionHeader` row's label, so clicking it toggles that
 * section's collapsed state. Returning JSX here (rather than constructing a
 * raw DOM node with e.g. `document.createElement`) is required: an
 * `ag-grid-react` `cellRenderer` that returns a plain DOM node instead of a
 * React component/element crashes with "Objects are not valid as a React
 * child" — the exact bug this column previously avoided entirely by not
 * using a `cellRenderer` at all. Non-header rows render their label as
 * plain text with no chevron (nothing to collapse), plus an
 * `ExplainValuePanel` trigger (FS-31's "Explain this value" — see that
 * component's own header comment) when the row is calculated or
 * detail-aggregated; `ExplainValuePanel` itself renders nothing for a plain
 * editable row or a SectionHeader, so it's always mounted here rather than
 * conditionally, keeping the "should this row show a trigger" decision in
 * one place (`shouldShowExplainTrigger`) instead of duplicated here too.
 */
function LineItemLabelCellRenderer(
	props: CustomCellRendererProps<FinancialGridRowData> & {
		collapsedSectionCodes: ReadonlySet<string>;
		onToggleSection: (code: string) => void;
	},
) {
	const row = props.data;
	if (!row) return null;

	if (!isCollapsibleRow(row)) {
		return (
			<span className="flex w-full items-center gap-1">
				<span>{row.label}</span>
				<ExplainValuePanel row={row} statementType={row.statementType} />
			</span>
		);
	}

	const isCollapsed = props.collapsedSectionCodes.has(row.code);

	return (
		<button
			type="button"
			className="flex w-full items-center gap-1 bg-transparent p-0 text-left"
			aria-expanded={!isCollapsed}
			aria-label={`${isCollapsed ? "Expand" : "Collapse"} ${row.label}`}
			onClick={(event) => {
				event.stopPropagation();
				props.onToggleSection(row.code);
			}}
		>
			{isCollapsed ? <ChevronRight className="size-3.5 shrink-0" /> : <ChevronDown className="size-3.5 shrink-0" />}
			<span>{row.label}</span>
		</button>
	);
}

/**
 * Pinned first column: the line item's label, indented per the template's
 * Indent_Level__c, plus (for `SectionHeader` rows) a collapse/expand
 * chevron. Indentation/weight is still applied via `cellStyle` (plain style
 * object), exactly as before this feature — a `cellRenderer` returning a
 * raw DOM node (as opposed to a React component) crashes under
 * `ag-grid-react`'s React rendering path with "Objects are not valid as a
 * React child," so `LineItemLabelCellRenderer` above returns JSX, and the
 * existing `cellStyle` styling is left untouched rather than folded into
 * the renderer.
 *
 * `collapsedSectionCodes`/`onToggleSection` are threaded in from
 * `FinancialStatementGrid.tsx`'s component-local collapse state (a
 * `Set<string>` of collapsed SectionHeader codes — not Enterprise Tree
 * Data, see lineItemHierarchy.ts for why) via `cellRendererParams`, the
 * standard AG Grid mechanism for passing extra props to a custom renderer.
 */
export function buildLineItemLabelColumn(
	collapsedSectionCodes: ReadonlySet<string> = new Set(),
	onToggleSection: (code: string) => void = () => {},
): ColDef<FinancialGridRowData> {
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
		cellRenderer: LineItemLabelCellRenderer,
		cellRendererParams: { collapsedSectionCodes, onToggleSection },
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
 *
 * `valuesByCode` is built LAZILY (see `LazySiblingValues` below) rather than
 * eagerly evaluating every other row in `allRows` up front: `evaluateFormula`
 * only ever calls `.get(code)` for a code its own formula actually
 * references, so eagerly resolving every sibling — most of which a given
 * formula never reads — did (and, if reintroduced, would again) cost a
 * sibling's full recursive evaluation on every OTHER sibling's turn through
 * this same loop. For a statement with N calculated rows that chain off each
 * other (e.g. the Cash Flow Statement's running Operating/Investing/
 * Financing/Ending-Cash chain, 15 calculated rows deep), that eager sweep
 * grows combinatorially with N and, in practice, never finishes. Laziness
 * fixes this without needing a result cache — `visiting`'s cycle guard still
 * does all the correctness work it always did; a cache keyed only on
 * row+period would be unsound here regardless, since the SAME row can
 * legitimately be probed once as a genuine cycle (correctly short-circuited
 * to 0 by `visiting`) and once for real later via a different branch of the
 * same evaluation — caching the first, cycle-guarded answer would corrupt
 * the second, real one.
 */
class LazySiblingValues extends Map<string, number | null> {
	constructor(
		private readonly otherRows: FinancialGridRowData[],
		private readonly skipCode: string,
		private readonly period: Period,
		private readonly allRows: FinancialGridRowData[],
		private readonly visiting: Set<string>,
		private readonly templatesByStatementType: TemplatesByStatementType,
		private readonly allPeriods: Period[],
		private readonly detailItemsByPeriod: DetailItemsByPeriod,
	) {
		super();
	}

	override get(code: string): number | null | undefined {
		if (code === this.skipCode) return undefined;
		if (super.has(code)) return super.get(code);
		const otherRow = this.otherRows.find((r) => r.code === code);
		if (!otherRow) return undefined;
		const value =
			otherRow.isCalculated || otherRow.isDetailAggregated
				? evaluateRowForPeriod(otherRow, this.period, this.allRows, this.visiting, this.templatesByStatementType, this.allPeriods, this.detailItemsByPeriod)
				: getRowValueForPeriod(this.period, otherRow.code);
		super.set(code, value);
		return value;
	}
}

/**
 * `detailItemsByPeriod` backs `isDetailAggregated` rows (Rent Roll's
 * REV_GPR, Personal Financial Statement's PFS_REAL_ESTATE/PFS_INVESTMENTS):
 * resolved BEFORE the `!row.formula` check below, since a detail-aggregated
 * row has no `Formula__c` at all — its value is the sum of this period's
 * `Financial_Detail_Item__c` rows whose `Target_Line_Item_Code__c` matches
 * `row.code`, not a computation over sibling codes. Sums to exactly `0`
 * (never `null`) when there are no matching detail items, same as any other
 * calculated row with nothing entered yet — see `getRowValueForPeriod`'s own
 * "missing means 0, not blank" convention.
 *
 * Each item's live (unsaved) `Amount__c` draft, if any, takes precedence
 * over its loaded `item.amount` — the same draft-over-baseline precedence
 * `getRowValueForPeriod` already applies to every ordinary cell in this
 * grid. Without this, editing an existing tenant's rent or an existing
 * holding's value in `DetailItemList`'s grid would only move this
 * aggregate total once that edit's autosave round-trip completed, instead
 * of instantly as the user types — inconsistent with how every other
 * number in this grid behaves pre-save.
 */
export function evaluateRowForPeriod(
	row: FinancialGridRowData,
	period: Period,
	allRows: FinancialGridRowData[],
	visiting: Set<string> = new Set(),
	templatesByStatementType: TemplatesByStatementType = {},
	allPeriods: Period[] = [],
	detailItemsByPeriod: DetailItemsByPeriod = {},
): number | null {
	if (row.isDetailAggregated) {
		const items = detailItemsByPeriod[period.periodId] ?? [];
		return items
			.filter((item) => item.targetLineItemCode === row.code)
			.reduce((sum, item) => {
				// FS-22 fix (A10): a Vacant unit contributes its MARKET rent (the
				// potential-income figure REV_GPR is meant to represent), never
				// its Amount__c, which is meaningless/stale for a unit with no
				// paying tenant — contributing amount for a Vacant row would
				// either silently add 0 (understating gross potential rent) or
				// double-count a prior tenant's leftover figure. An Occupied or
				// Unavailable row (or any row with no occupancyStatus set at
				// all — the default for every pre-existing Rent_Roll_Tenant row
				// predating this field, which are all occupied by construction)
				// keeps using Amount__c exactly as before this fix. See
				// docs/financial-spreading/cre-noi-contract.md section 2.
				const isVacant = item.occupancyStatus === "Vacant";
				const fieldApiName = isVacant ? "Market_Rent__c" : "Amount__c";
				const baseline = isVacant ? item.marketRent ?? 0 : item.amount;
				const cell = useDraftStore.getState().getCellValue({ objectApiName: DETAIL_ITEM_OBJECT, recordId: item.detailItemId, fieldApiName });
				const rawAmount = cell.isDirty ? Number(cell.value) || 0 : baseline;
				// FL-166 fix (A10): normalise every tenant's figure to an annual
				// basis before summing — a Monthly/Quarterly entry must not be
				// added directly to an Annual one. Defaults to Annual (x1) for
				// every row with no rentFrequency set, matching the behavior
				// every existing Rent_Roll_Tenant row already had before this
				// field existed (all were implicitly annual).
				const periodsPerYear = item.rentFrequency === "Monthly" ? 12 : item.rentFrequency === "Quarterly" ? 4 : 1;
				const annualizedAmount = rawAmount * periodsPerYear;
				return sum + annualizedAmount;
			}, 0);
	}
	if (!row.formula) return null;
	const visitKey = `${row.statementType}:${row.code}`;
	if (visiting.has(visitKey)) return 0;
	visiting.add(visitKey);

	try {
		const valuesByCode = new LazySiblingValues(allRows, row.code, period, allRows, visiting, templatesByStatementType, allPeriods, detailItemsByPeriod);

		const resolveCrossStatement = (statementPrefix: string, code: string): number | null => {
			const statementType = STATEMENT_PREFIXES[statementPrefix];
			if (!statementType) return null;
			const otherStatementRows = templatesByStatementType[statementType];
			if (!otherStatementRows) return null;
			const otherRow = otherStatementRows.find((r) => r.code === code);
			if (!otherRow) return null;

			return otherRow.isCalculated || otherRow.isDetailAggregated
				? evaluateRowForPeriod(otherRow, period, otherStatementRows, visiting, templatesByStatementType, allPeriods, detailItemsByPeriod)
				: getRowValueForPeriod(period, otherRow.code);
		};

		const resolvePrevPeriod = (code: string, statementPrefix: string | null): number | null => {
			// Find the prior period (one with a lower sequence number)
			const periodIndex = allPeriods.findIndex((p) => p.periodId === period.periodId);
			if (periodIndex <= 0) return null; // No prior period
			const priorPeriod = allPeriods[periodIndex - 1];

			// A bare PREV_PERIOD(CODE) means "this statement's own row, prior
			// period"; a PREV_PERIOD(PREFIX.CODE) means "the OTHER statement's
			// row, prior period" — resolved against that statement's own rows,
			// the same way resolveCrossStatement resolves the current period,
			// not against allRows (this statement), which would never contain it.
			const targetRows = statementPrefix === null ? allRows : templatesByStatementType[STATEMENT_PREFIXES[statementPrefix]];
			if (!targetRows) return null;
			const targetRow = targetRows.find((r) => r.code === code);
			if (!targetRow) return null;

			// Evaluate recursively for calculated rows
			return targetRow.isCalculated || targetRow.isDetailAggregated
				? evaluateRowForPeriod(targetRow, priorPeriod, targetRows, new Set(), templatesByStatementType, allPeriods, detailItemsByPeriod)
				: getRowValueForPeriod(priorPeriod, code);
		};

		// For IRR(): the holding period in years, from the earliest period's
		// endDate (entry) to this row's own period's endDate (exit) — using
		// actual dates rather than `sequence` since sequence numbers aren't
		// guaranteed to equal elapsed years (e.g. a seeded demo spread with
		// periods sequenced 1/2/3/4 but labeled Year 0/1/2/5). Earliest period
		// found by sortOrder of sequence, not array order, since allPeriods
		// isn't guaranteed pre-sorted by every caller.
		const resolveHoldingPeriodYears = (): number | null => {
			if (allPeriods.length === 0) return null;
			const entryPeriod = allPeriods.reduce((earliest, p) => (p.sequence < earliest.sequence ? p : earliest));
			const entryYear = new Date(entryPeriod.endDate).getFullYear();
			const exitYear = new Date(period.endDate).getFullYear();
			if (Number.isNaN(entryYear) || Number.isNaN(exitYear)) return null;
			return exitYear - entryYear;
		};

		return evaluateFormula(row.formula, valuesByCode, resolveCrossStatement, resolvePrevPeriod, resolveHoldingPeriodYears);
	} catch {
		return null;
	} finally {
		visiting.delete(visitKey);
	}
}

/**
 * Resolves one row's current value for one period, dispatching to the
 * correct strategy for the row type — the same branch `buildPeriodColumn`'s
 * `valueGetter` uses (plain draft-store lookup for a LineItem,
 * `evaluateRowForPeriod` for a calculated Subtotal/Total). Factored out so
 * the variance columns (below) can resolve "the number this row shows for
 * period X" identically to how the period's own column resolves it,
 * instead of re-deriving the branch and risking drift between the two.
 */
function resolveRowValueForPeriod(
	row: FinancialGridRowData,
	period: Period,
	allRows: FinancialGridRowData[],
	allPeriods: Period[] = [],
	detailItemsByPeriod: DetailItemsByPeriod = {},
): number | null {
	if (row.rowType === "SectionHeader") return null;
	if (row.isCalculated || row.isDetailAggregated) return evaluateRowForPeriod(row, period, allRows, new Set(), {}, allPeriods, detailItemsByPeriod);
	return getRowValueForPeriod(period, row.code);
}

export function formatCurrency(value: unknown): string {
	if (value === null || value === undefined || value === "") return "";
	const num = Number(value);
	if (Number.isNaN(num)) return "";
	return num.toLocaleString(undefined, { style: "currency", currency: "USD" });
}

/**
 * Formats currency values in thousands (K) — e.g. 500,000 displays as "$500.0K".
 * Uses one decimal place and standard grouping (2-3 significant figures before K).
 */
export function formatCurrencyThousands(value: unknown): string {
	if (value === null || value === undefined || value === "") return "";
	const num = Number(value);
	if (Number.isNaN(num)) return "";
	const scaled = num / 1000;
	return scaled.toLocaleString(undefined, { style: "currency", currency: "USD", minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "K";
}

/**
 * Formats currency values in millions (M) — e.g. 5,000,000 displays as "$5.0M".
 * Uses one decimal place and standard grouping.
 */
export function formatCurrencyMillions(value: unknown): string {
	if (value === null || value === undefined || value === "") return "";
	const num = Number(value);
	if (Number.isNaN(num)) return "";
	const scaled = num / 1_000_000;
	return scaled.toLocaleString(undefined, { style: "currency", currency: "USD", minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "M";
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
export function formatRatio(value: unknown): string {
	if (value === null || value === undefined || value === "") return "—";
	const num = Number(value);
	if (Number.isNaN(num)) return "—";
	return `${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}x`;
}

/**
 * Codes outside the KeyRatios statement that still display with the "x"
 * ratio suffix (via formatRatio) rather than currency — today just LBO's
 * MOIC (Multiple on Invested Capital), a dimensionless multiple exactly
 * like DSCR/Current Ratio/Debt-to-Equity, just computed on a different
 * statement (LBO_ReturnsWaterfall, not KeyRatios).
 */
const RATIO_CODES: ReadonlySet<string> = new Set(["MOIC"]);

/**
 * Codes whose value is stored/computed as a decimal fraction (e.g. `0.85`
 * for 85%, `0.1487` for 14.87%) but should display as a percentage, not as
 * currency or an "x"-suffixed ratio — Borrowing Base Certificate's advance
 * rates (user-entered), LBO's Sponsor IRR (calculated via IRR()), and CRE's
 * Debt Yield/Cap Rate (calculated ratios, not multiplier-style like
 * DSCR/Current Ratio/Debt-to-Equity). Checked in `buildPeriodColumn`'s
 * `valueFormatter` before the final currency fallback.
 */
const PERCENT_RATE_CODES: ReadonlySet<string> = new Set(["AR_ADV_RATE", "INV_ADV_RATE", "SPONSOR_IRR", "DEBT_YIELD", "CAP_RATE", "OLV_RAW_PCT", "OLV_WIP_PCT", "OLV_FG_PCT", "NOLV_RAW_PCT", "NOLV_WIP_PCT", "NOLV_FG_PCT", "AUCTIONEER_FEE_PCT", "RETAIN_RATE"]);

/** Decimal-fraction-to-percent display, e.g. `0.85` -> "85.0%" — see PERCENT_RATE_CODES. A `null`/non-numeric value renders "—", matching formatRatio's convention for "nothing to show" vs. "legitimately zero." */
function formatPercentFromDecimal(value: unknown): string {
	if (value === null || value === undefined || value === "") return "—";
	const num = Number(value);
	if (Number.isNaN(num)) return "—";
	return `${(num * 100).toFixed(1)}%`;
}

/** Signed currency string for variance $ display, e.g. "+$12,345" / "-$3,000". */
function formatSignedCurrency(value: number): string {
	const formatted = Math.abs(value).toLocaleString(undefined, { style: "currency", currency: "USD" });
	if (value > 0) return `+${formatted}`;
	if (value < 0) return `-${formatted}`;
	return formatted;
}

/** Signed percentage string for variance % display, e.g. "+12.3%" / "-4.0%". */
function formatSignedPercent(value: number): string {
	const pct = value * 100;
	const formatted = `${Math.abs(pct).toFixed(1)}%`;
	if (pct > 0) return `+${formatted}`;
	if (pct < 0) return `-${formatted}`;
	return formatted;
}

/** One variance column's computed result: absolute $ change and % change, or null for either when there is nothing to compare (no prior period, missing data, or a zero-valued prior period for the % leg). */
export interface VarianceResult {
	absolute: number | null;
	percent: number | null;
}

/**
 * Computes the variance between two sequence-adjacent periods for one row.
 * Returns `{ absolute: null, percent: null }` (never `NaN`/`Infinity`) for
 * SectionHeader rows, when either side's value can't be resolved, or — for
 * the percent leg only — when the prior period's value is exactly 0 (a
 * division by zero that would otherwise yield `Infinity` or `NaN`); the
 * absolute leg is still reported in that case since `Value(N) - 0` is
 * well-defined.
 */
export function computeVariance(
	row: FinancialGridRowData,
	priorPeriod: Period,
	currentPeriod: Period,
	allRows: FinancialGridRowData[],
	allPeriods: Period[] = [],
	detailItemsByPeriod: DetailItemsByPeriod = {},
): VarianceResult {
	if (row.rowType === "SectionHeader") return { absolute: null, percent: null };

	const priorValue = resolveRowValueForPeriod(row, priorPeriod, allRows, allPeriods, detailItemsByPeriod);
	const currentValue = resolveRowValueForPeriod(row, currentPeriod, allRows, allPeriods, detailItemsByPeriod);
	if (priorValue === null || currentValue === null) return { absolute: null, percent: null };

	const absolute = currentValue - priorValue;
	const percent = priorValue === 0 ? null : absolute / Math.abs(priorValue);
	return { absolute, percent };
}

/**
 * Cell renderer for a variance column: stacks the $ change above the %
 * change, colored green for a positive variance and red for negative
 * (neutral/gray at exactly zero or when there's nothing to show). Must
 * return JSX, not a raw DOM node — see this file's header comment on
 * `buildLineItemLabelColumn` for why a raw-DOM-node `cellRenderer` crashes
 * under `ag-grid-react`.
 */
function VarianceCellRenderer(params: CustomCellRendererProps<FinancialGridRowData, VarianceResult | null>) {
	const result = params.value;
	if (!result || result.absolute === null) return null;

	const colorClass = result.absolute > 0 ? "text-green-700" : result.absolute < 0 ? "text-red-700" : "text-gray-500";

	return (
		<div className={`flex flex-col items-end leading-tight ${colorClass}`}>
			<span>{formatSignedCurrency(result.absolute)}</span>
			<span className="text-xs opacity-80">{result.percent === null ? "—" : formatSignedPercent(result.percent)}</span>
		</div>
	);
}

/**
 * Builds one read-only variance column inserted between two
 * sequence-adjacent periods (`priorPeriod` immediately before
 * `currentPeriod`). Shows the $ and % change in `currentPeriod` relative to
 * `priorPeriod` for every row, resolving each side via
 * `resolveRowValueForPeriod` so calculated Subtotal/Total rows are diffed
 * using the same live formula evaluation the period columns themselves
 * use, not a stale/independent calculation.
 *
 * Deliberately omits `valueSetter` and sets `editable: false` (not just a
 * callback that happens to return false) so AG Grid never offers an edit
 * affordance for this column and a variance value can never be written
 * into the draft store.
 */
export function buildVarianceColumn(
	priorPeriod: Period,
	currentPeriod: Period,
	allRows: FinancialGridRowData[],
	allPeriods: Period[] = [],
	detailItemsByPeriod: DetailItemsByPeriod = {},
): ColDef<FinancialGridRowData> {
	return {
		colId: `__variance_${priorPeriod.periodId}_${currentPeriod.periodId}`,
		headerName: `Δ ${priorPeriod.label} → ${currentPeriod.label}`,
		headerTooltip: `Variance: ${currentPeriod.label} vs. ${priorPeriod.label}`,
		resizable: true,
		sortable: false,
		filter: false,
		editable: false,
		minWidth: 130,
		type: "rightAligned",
		cellClass: () => ["spreadsheet-cell--readonly", "financial-grid-variance-cell"],
		valueGetter: (params: ValueGetterParams<FinancialGridRowData>) => {
			const row = params.data;
			if (!row) return null;
			return computeVariance(row, priorPeriod, currentPeriod, allRows, allPeriods, detailItemsByPeriod);
		},
		cellRenderer: VarianceCellRenderer,
		// No valueFormatter: the custom cellRenderer owns display. AG Grid still
		// calls tooltipValueGetter/clipboard formatting against the raw value, so
		// keep it as the VarianceResult object rather than a pre-formatted string.
		tooltipValueGetter: (params) => {
			const result = params.value as VarianceResult | null;
			if (!result || result.absolute === null) return undefined;
			const pctText = result.percent === null ? "n/a (prior period was zero)" : formatSignedPercent(result.percent);
			return `${formatSignedCurrency(result.absolute)} (${pctText})`;
		},
	};
}

/**
 * Common-size ("vertical") analysis: the row Financial_Line_Item__mdt code
 * whose value is the percentage base for each statement type — Total
 * Revenue for the Income Statement, Total Assets for the Balance Sheet, per
 * the feature spec (ideas/completed/common_size_analysis_prompt.md).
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
 *
 * `readOnly` is true for a consolidated parent spread (see
 * SpreadSummary.isConsolidated) — its values are a computed roll-up of
 * child spreads, so the grid must never produce an editable draft for it in
 * the first place. This is enforced here, at the grid's own `editable`/
 * `valueSetter` layer, rather than by trying to block the save path after
 * the fact — the autosave coordinator has no way to distinguish "the user
 * intentionally edited this" from "a draft slipped in some other way," so
 * the only safe place to stop it is before a draft can ever be created.
 */
/**
 * True when a row's value for this period is driven by a projection
 * assumption rather than manual entry — i.e. the period is "Projected" AND
 * the row's code is one of the global drivers (Revenue/COGS/OpEx; see
 * editing/projectionEngine.ts). Such a cell is populated live by
 * FinancialStatementWorkbench's recompute effect (via `setCellValue`, the
 * same draft-store write path a manual edit would use — see that
 * component's header comment for why), so the grid itself must refuse to
 * let the user type over it directly.
 */
export function isProjectedAndDriven(row: FinancialGridRowData, period: Period): boolean {
	return period.periodType === "Projected" && isProjectionDriven(row.code);
}

/**
 * Column header content for a period column: the period's label plus a
 * trash-icon button to delete that period (and, via Financial_Period__c's
 * master-detail cascade, every Financial_Line_Value__c cell under it).
 * Hidden entirely for a consolidated parent spread (`readOnly`) — deleting
 * a period on a read-only roll-up would be confusing since its data isn't
 * owned there. `onDeletePeriod` is the caller's confirm-then-delete
 * handler (see FinancialStatementWorkbench.tsx) — this component only
 * triggers it, it doesn't own the confirmation UI itself.
 */
function PeriodColumnHeader({
	displayName,
	period,
	readOnly,
	onDeletePeriod,
}: {
	displayName: string;
	period: Period;
	readOnly: boolean;
	onDeletePeriod?: (period: Period) => void;
}) {
	return (
		<div className="flex w-full items-center justify-end gap-1.5">
			<span className="truncate">{displayName}</span>
			{!readOnly && onDeletePeriod && (
				<button
					type="button"
					className="shrink-0 rounded p-0.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
					aria-label={`Delete period ${period.label}`}
					title={`Delete period ${period.label}`}
					onClick={(event) => {
						event.stopPropagation();
						onDeletePeriod(period);
					}}
				>
					<Trash2 className="size-3.5" />
				</button>
			)}
		</div>
	);
}

export function buildPeriodColumn(
	period: Period,
	allRows: FinancialGridRowData[],
	statementType: string,
	isVerticalAnalysis: boolean,
	readOnly = false,
	templatesByStatementType: TemplatesByStatementType = {},
	onDeletePeriod?: (period: Period) => void,
	allPeriods: Period[] = [],
	valueScale: "actual" | "thousands" | "millions" = "actual",
	detailItemsByPeriod: DetailItemsByPeriod = {},
): ColDef<FinancialGridRowData> {
	return {
		colId: period.periodId,
		headerName: period.label,
		headerComponent: PeriodColumnHeader,
		headerComponentParams: { period, readOnly, onDeletePeriod },
		resizable: true,
		sortable: false,
		filter: false,
		minWidth: 140,
		type: "rightAligned",
		editable: (params) =>
			!readOnly &&
			!!params.data &&
			!params.data.isCalculated &&
			!params.data.isDetailAggregated &&
			params.data.isEditable &&
			!isProjectedAndDriven(params.data, period),
		cellClass: (params) => {
			const classes: string[] = [];
			const row = params.data;
			if (!row) return classes;
			const projectedAndDriven = isProjectedAndDriven(row, period);
			if (readOnly || row.isCalculated || row.isDetailAggregated || !row.isEditable || projectedAndDriven) classes.push("spreadsheet-cell--readonly");
			if (projectedAndDriven) classes.push("financial-grid-cell--projected");
			if (!row.isCalculated && !row.isDetailAggregated) {
				const cell = useDraftStore.getState().getCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: period.periodId, fieldApiName: row.code });
				if (cell.isDirty) classes.push("spreadsheet-cell--dirty");
				if (cell.errors.length > 0) classes.push("spreadsheet-cell--error");
			}
			return classes;
		},
		cellStyle: (params) => {
			// Borrowing Base Certificate's overadvance warning: NET_AVAIL going
			// negative means the facility is over-drawn against its borrowing
			// base, a condition a lender needs to see at a glance — inline style
			// rather than a CSS class, since cellClass-driven styling for this
			// grid has no backing stylesheet (see this file's module comment).
			if (params.data?.code === "NET_AVAIL") {
				const value = evaluateRowForPeriod(params.data, period, allRows, undefined, templatesByStatementType, allPeriods, detailItemsByPeriod);
				if (value !== null && value < 0) return { color: "#c23934", fontWeight: 700 };
			}
			return null;
		},
		valueGetter: (params: ValueGetterParams<FinancialGridRowData>) => {
			const row = params.data;
			if (!row) return null;
			if (row.rowType === "SectionHeader") return null;
			if (row.isCalculated || row.isDetailAggregated) return evaluateRowForPeriod(row, period, allRows, undefined, templatesByStatementType, allPeriods, detailItemsByPeriod);
			return getRowValueForPeriod(period, row.code);
		},
		valueSetter: (params) => {
			const row = params.data;
			if (readOnly || !row || row.isCalculated || row.isDetailAggregated || !row.isEditable || isProjectedAndDriven(row, period)) return false;
			useDraftStore.getState().setCellValue(
				{ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: period.periodId, fieldApiName: row.code },
				params.newValue === "" ? null : params.newValue,
			);
			return true;
		},
		valueFormatter: (params) => {
			const row = params.data;
			if (row && PERCENT_RATE_CODES.has(row.code)) return formatPercentFromDecimal(params.value);
			if (row && (row.statementType === "KeyRatios" || RATIO_CODES.has(row.code))) return formatRatio(params.value);
			if (isVerticalAnalysis && row && row.rowType !== "SectionHeader" && COMMON_SIZE_BASE_CODE_BY_STATEMENT_TYPE[statementType]) {
				const baseValue = getCommonSizeBaseValueForPeriod(statementType, period, allRows);
				return formatCommonSizePercent(params.value, baseValue);
			}
			// Apply currency scaling only for plain currency-formatted cells (not percents/ratios)
			if (valueScale === "thousands") return formatCurrencyThousands(params.value);
			if (valueScale === "millions") return formatCurrencyMillions(params.value);
			return formatCurrency(params.value);
		},
		cellEditor: "agNumberCellEditor",
		tooltipValueGetter: (params) => {
			const row = params.data;
			if (!row || row.isCalculated || row.isDetailAggregated) return undefined;
			if (readOnly) return "This spread is a consolidation of child accounts — edit values on the child spread instead.";
			const cell = useDraftStore.getState().getCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: period.periodId, fieldApiName: row.code });
			return cell.errors.length > 0 ? cell.errors.join(" ") : undefined;
		},
	};
}

/**
 * Builds the full column set: the pinned label column (with collapse/expand
 * chevrons for SectionHeader rows, driven by `collapsedSectionCodes`/
 * `onToggleSection` — see lineItemHierarchy.ts for why this is Community-AG-
 * Grid row filtering rather than Enterprise Tree Data), then one column per
 * period interleaved with one read-only variance column between every pair
 * of sequence-adjacent periods (none before the first period, since there's
 * no prior period to diff against). Periods are sorted by `sequence` first
 * so "adjacent" means adjacent in that order, not in whatever order the
 * caller happened to pass them in. `statementType`/`isVerticalAnalysis` are
 * threaded through to each period column for the common-size (%) toggle —
 * see buildPeriodColumn's header comment — and have no effect on the
 * variance columns, which always show a $ / % change regardless of
 * common-size mode. `readOnly` (see buildPeriodColumn's header comment)
 * forces every period column non-editable for a consolidated parent spread
 * — variance columns are always read-only regardless, so `readOnly` has no
 * effect on them either. `isVariance` gates whether the variance columns
 * are injected at all (default `true`, preserving the feature's original
 * always-on behavior) — a user-facing toggle so variance columns can be
 * hidden when not needed. `onDeletePeriod`, when provided, is threaded
 * through to each period column's header (see `PeriodColumnHeader`) for
 * the per-period delete action.
 */
export function buildFinancialColumnDefs(
	periods: Period[],
	templateRows: LineItemTemplateRow[],
	statementType: string,
	isVerticalAnalysis = false,
	collapsedSectionCodes: ReadonlySet<string> = new Set(),
	onToggleSection: (code: string) => void = () => {},
	readOnly = false,
	templatesByStatementType: TemplatesByStatementType = {},
	isVariance = true,
	onDeletePeriod?: (period: Period) => void,
	valueScale: "actual" | "thousands" | "millions" = "actual",
	detailItemsByPeriod: DetailItemsByPeriod = {},
): ColDef<FinancialGridRowData>[] {
	const sortedPeriods = [...periods].sort((a, b) => a.sequence - b.sequence);

	const columns: ColDef<FinancialGridRowData>[] = [buildLineItemLabelColumn(collapsedSectionCodes, onToggleSection)];
	sortedPeriods.forEach((period, index) => {
		if (index > 0 && isVariance) {
			columns.push(buildVarianceColumn(sortedPeriods[index - 1], period, templateRows, sortedPeriods, detailItemsByPeriod));
		}
		columns.push(
			buildPeriodColumn(
				period,
				templateRows,
				statementType,
				isVerticalAnalysis,
				readOnly,
				templatesByStatementType,
				onDeletePeriod,
				sortedPeriods,
				valueScale,
				detailItemsByPeriod,
			),
		);
	});

	return columns;
}
