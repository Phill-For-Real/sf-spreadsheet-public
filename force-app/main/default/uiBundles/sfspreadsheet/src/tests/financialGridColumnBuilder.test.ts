import { beforeEach, describe, expect, it } from "vitest";
import type { ColDef, ValueFormatterParams, ValueGetterParams } from "ag-grid-community";
import { useDraftStore } from "../editing/draftStore";
import {
	buildFinancialColumnDefs,
	buildPeriodColumn,
	computeVariance,
	evaluateRowForPeriod,
	formatCommonSizePercent,
	formatCurrencyThousands,
	formatCurrencyMillions,
	isProjectedAndDriven,
	type DetailItemsByPeriod,
	type FinancialGridRowData,
	type TemplatesByStatementType,
} from "../components/FinancialStatementGrid/financialGridColumnBuilder";
import { FINANCIAL_LINE_VALUE_OBJECT } from "../editing/financialSaveCoordinator";
import { DETAIL_ITEM_OBJECT } from "../editing/detailItemSaveCoordinator";
import {
	BALANCE_SHEET_TEMPLATE,
	BORROWING_BASE_CERTIFICATE_TEMPLATE,
	ABL_NOLV_WATERFALL_TEMPLATE,
	CRE_CONSTRUCTION_DRAWDOWN_TEMPLATE,
	CRE_NOI_STATEMENT_TEMPLATE,
	INCOME_STATEMENT_TEMPLATE,
	KEY_RATIOS_TEMPLATE,
	LBO_DEBT_SCHEDULE_TEMPLATE,
	LBO_RETURNS_WATERFALL_TEMPLATE,
	PERSONAL_FINANCIAL_STATEMENT_TEMPLATE,
} from "../mocks/mockLineItemTemplates";
import type { FinancialDetailItem, Period } from "../types/financialSpread";

const PERIOD: Period = { periodId: "period-1", spreadId: "spread-1", label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1, scenario: "Base" as const };
const PRIOR_PERIOD: Period = { periodId: "period-0", spreadId: "spread-1", label: "FY2023", endDate: "2023-12-31", periodType: "Historical", sequence: 0, scenario: "Base" as const };

function seedCellForPeriod(period: Period, code: string, value: number) {
	useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: period.periodId, fieldApiName: code }, value);
}

function seedCell(code: string, value: number) {
	useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: PERIOD.periodId, fieldApiName: code }, value);
}

function findRow(code: string, template: FinancialGridRowData[] = INCOME_STATEMENT_TEMPLATE): FinancialGridRowData {
	const row = template.find((r) => r.code === code);
	if (!row) throw new Error(`No template row for ${code}`);
	return row;
}

/** `ColDef.valueGetter`/`valueFormatter` are typed as `string | Func`, since AG Grid also
 * accepts a dotted-path string — `buildPeriodColumn` always supplies a function, so these
 * helpers narrow that for the tests instead of asserting through `never` at every call site. */
function getValue(col: ColDef<FinancialGridRowData>, row: FinancialGridRowData): unknown {
	const getter = col.valueGetter;
	if (typeof getter !== "function") throw new Error("Expected a function valueGetter");
	return getter({ data: row } as ValueGetterParams<FinancialGridRowData>);
}

function formatValue(col: ColDef<FinancialGridRowData>, row: FinancialGridRowData, value: unknown): string {
	const formatter = col.valueFormatter;
	if (typeof formatter !== "function") throw new Error("Expected a function valueFormatter");
	return formatter({ data: row, value } as ValueFormatterParams<FinancialGridRowData>);
}

describe("financialGridColumnBuilder: evaluateRowForPeriod", () => {
	beforeEach(() => {
		useDraftStore.setState({
			records: new Map(),
			fieldMetadata: new Map(),
			drafts: new Map(),
			rowStatus: new Map(),
			undoStack: [],
			redoStack: [],
		});
	});

	it("evaluates a subtotal (Gross Profit) directly from plain line items", () => {
		seedCell("NET_REVENUE", 1_250_000);
		seedCell("COGS", 700_000);

		const result = evaluateRowForPeriod(findRow("GROSS_PROFIT"), PERIOD, INCOME_STATEMENT_TEMPLATE);
		expect(result).toBe(550_000);
	});

	it("evaluates a total (Net Income) that references another calculated row (Gross Profit), not just plain line items — regression test for the bug where a formula referencing a subtotal silently treated it as 0", () => {
		seedCell("NET_REVENUE", 1_250_000);
		seedCell("COGS", 700_000);
		seedCell("OPEX", 320_000);
		seedCell("DandA", 45_000);

		const result = evaluateRowForPeriod(findRow("NET_INCOME"), PERIOD, INCOME_STATEMENT_TEMPLATE);

		// Gross Profit = 1,250,000 - 700,000 = 550,000
		// Net Income = 550,000 - 320,000 - 45,000 = 185,000
		expect(result).toBe(185_000);
	});

	it("recomputes live when a contributing line item changes, without re-seeding anything else", () => {
		seedCell("NET_REVENUE", 1_250_000);
		seedCell("COGS", 700_000);
		seedCell("OPEX", 320_000);
		seedCell("DandA", 45_000);
		expect(evaluateRowForPeriod(findRow("NET_INCOME"), PERIOD, INCOME_STATEMENT_TEMPLATE)).toBe(185_000);

		seedCell("COGS", 600_000);
		expect(evaluateRowForPeriod(findRow("NET_INCOME"), PERIOD, INCOME_STATEMENT_TEMPLATE)).toBe(285_000);
	});

	it("treats a row with no formula as non-calculated and returns null", () => {
		const result = evaluateRowForPeriod(findRow("NET_REVENUE"), PERIOD, INCOME_STATEMENT_TEMPLATE);
		expect(result).toBeNull();
	});

	it("evaluates a row (Net Worth) that combines TWO independent calculated subtotals (Total Assets, Total Liabilities) — regression test for a bug where evaluating one calculated sibling as part of building valuesByCode permanently marked it 'visited', causing a later legitimate reference to the same code to wrongly resolve to 0", () => {
		seedCell("PFS_CASH", 85_000);
		// PFS_REAL_ESTATE/PFS_INVESTMENTS are isDetailAggregated — summed from
		// Financial_Detail_Item__c rows, not a seeded draft cell (see
		// evaluateRowForPeriod's detail-aggregation branch) — so this still
		// exercises the exact same two-independent-calculated-subtotals shape
		// the regression test is about (PFS_TOTAL_ASSETS now combines a plain
		// cell, a Formula__c row, AND a detail-aggregated row; the "visited"
		// bug this guards against would corrupt any of the three the same way).
		const detailItemsByPeriod = {
			[PERIOD.periodId]: [
				{ detailItemId: "d1", periodId: PERIOD.periodId, detailType: "HNW_Holding" as const, targetLineItemCode: "PFS_REAL_ESTATE", itemName: "Primary Residence", amount: 450_000, detail1: null, detail2: null, detail3: null },
				{ detailItemId: "d2", periodId: PERIOD.periodId, detailType: "HNW_Holding" as const, targetLineItemCode: "PFS_INVESTMENTS", itemName: "Brokerage", amount: 120_000, detail1: null, detail2: null, detail3: null },
			],
		};
		seedCell("PFS_MORTGAGES", 280_000);
		seedCell("PFS_OTHER_LIAB", 15_000);

		const totalAssets = evaluateRowForPeriod(findRow("PFS_TOTAL_ASSETS", PERSONAL_FINANCIAL_STATEMENT_TEMPLATE), PERIOD, PERSONAL_FINANCIAL_STATEMENT_TEMPLATE, undefined, {}, [], detailItemsByPeriod);
		const totalLiabilities = evaluateRowForPeriod(findRow("PFS_TOTAL_LIAB", PERSONAL_FINANCIAL_STATEMENT_TEMPLATE), PERIOD, PERSONAL_FINANCIAL_STATEMENT_TEMPLATE, undefined, {}, [], detailItemsByPeriod);
		const netWorth = evaluateRowForPeriod(findRow("PFS_NET_WORTH", PERSONAL_FINANCIAL_STATEMENT_TEMPLATE), PERIOD, PERSONAL_FINANCIAL_STATEMENT_TEMPLATE, undefined, {}, [], detailItemsByPeriod);

		expect(totalAssets).toBe(655_000);
		expect(totalLiabilities).toBe(295_000);
		expect(netWorth).toBe(360_000);
	});
});

describe("financialGridColumnBuilder: formatCommonSizePercent", () => {
	it("formats a plain line item as a percentage of a positive base", () => {
		// COGS 700,000 / Net Revenue 1,250,000 = 56.0%
		expect(formatCommonSizePercent(700_000, 1_250_000)).toBe("56.0%");
	});

	it("formats a value larger than the base (over 100%)", () => {
		expect(formatCommonSizePercent(1_500_000, 1_250_000)).toBe("120.0%");
	});

	it("formats a negative raw value (e.g. a net loss) as a negative percentage", () => {
		expect(formatCommonSizePercent(-62_500, 1_250_000)).toBe("-5.0%");
	});

	it("returns a blank string when the base value is zero, rather than Infinity", () => {
		expect(formatCommonSizePercent(700_000, 0)).toBe("");
	});

	it("returns a blank string when the base value is null (not yet entered for this period)", () => {
		expect(formatCommonSizePercent(700_000, null)).toBe("");
	});

	it("returns a blank string when the raw cell value itself is null/empty", () => {
		expect(formatCommonSizePercent(null, 1_250_000)).toBe("");
		expect(formatCommonSizePercent("", 1_250_000)).toBe("");
	});

	it("returns a blank string (not NaN%) for a non-numeric raw value", () => {
		expect(formatCommonSizePercent("not-a-number", 1_250_000)).toBe("");
	});
});

describe("financialGridColumnBuilder: buildPeriodColumn common-size valueFormatter", () => {
	beforeEach(() => {
		useDraftStore.setState({
			records: new Map(),
			fieldMetadata: new Map(),
			drafts: new Map(),
			rowStatus: new Map(),
			undoStack: [],
			redoStack: [],
		});
	});

	it("Income Statement: formats COGS as % of Net Revenue when isVerticalAnalysis is on, and as currency when off", () => {
		seedCell("NET_REVENUE", 1_250_000);
		seedCell("COGS", 700_000);

		const cogsRow = findRow("COGS");
		const colOn = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE, "IncomeStatement", true);
		const colOff = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE, "IncomeStatement", false);

		// valueGetter must return the same raw dollar amount regardless of the toggle —
		// editing/draft-store logic must never see a percentage.
		const rawOn = getValue(colOn, cogsRow);
		const rawOff = getValue(colOff, cogsRow);
		expect(rawOn).toBe(700_000);
		expect(rawOff).toBe(700_000);

		expect(formatValue(colOn, cogsRow, rawOn)).toBe("56.0%");
		expect(formatValue(colOff, cogsRow, rawOff)).toBe((700_000).toLocaleString(undefined, { style: "currency", currency: "USD" }));
	});

	it("Balance Sheet: formats Cash as % of the calculated Total Assets row", () => {
		seedCell("CASH", 85_000);
		seedCell("AR", 45_000);
		seedCell("INVENTORY", 120_000);
		seedCell("FIXED_ASSETS", 250_000);
		// Total Assets = 85,000 + 45,000 + 120,000 + 250,000 = 500,000

		const cashRow = findRow("CASH", BALANCE_SHEET_TEMPLATE);
		const col = buildPeriodColumn(PERIOD, BALANCE_SHEET_TEMPLATE, "BalanceSheet", true);
		const raw = getValue(col, cashRow);
		expect(raw).toBe(85_000);
		// 85,000 / 500,000 = 17.0%
		expect(formatValue(col, cashRow, raw)).toBe("17.0%");
	});

	it("Balance Sheet: shows a blank cell (not NaN%/Infinity%) when Total Assets is zero for the period", () => {
		seedCell("CASH", 85_000);
		// Every contributing line is seeded so the base resolves to a real, explicit zero
		// (rather than null from an un-seeded row, which would also format blank but for a
		// different reason) — this isolates the "base is exactly 0" edge case.
		seedCell("AR", 0);
		seedCell("INVENTORY", 0);
		seedCell("FIXED_ASSETS", -85_000);

		const cashRow = findRow("CASH", BALANCE_SHEET_TEMPLATE);
		const col = buildPeriodColumn(PERIOD, BALANCE_SHEET_TEMPLATE, "BalanceSheet", true);
		const raw = getValue(col, cashRow);
		expect(formatValue(col, cashRow, raw)).toBe("");
	});

	it("does not reformat a statement type with no configured common-size base (e.g. PersonalFinancialStatement)", () => {
		seedCell("PFS_CASH", 85_000);
		const cashRow = findRow("PFS_CASH", PERSONAL_FINANCIAL_STATEMENT_TEMPLATE);
		const col = buildPeriodColumn(PERIOD, PERSONAL_FINANCIAL_STATEMENT_TEMPLATE, "PersonalFinancialStatement", true);
		const raw = getValue(col, cashRow);
		expect(formatValue(col, cashRow, raw)).toBe((85_000).toLocaleString(undefined, { style: "currency", currency: "USD" }));
	});
});

describe("financialGridColumnBuilder: computeVariance", () => {
	beforeEach(() => {
		useDraftStore.setState({
			records: new Map(),
			fieldMetadata: new Map(),
			drafts: new Map(),
			rowStatus: new Map(),
			undoStack: [],
			redoStack: [],
		});
	});

	it("computes $ and % variance for a plain line item between two periods", () => {
		seedCellForPeriod(PRIOR_PERIOD, "NET_REVENUE", 1_000_000);
		seedCellForPeriod(PERIOD, "NET_REVENUE", 1_250_000);

		const result = computeVariance(findRow("NET_REVENUE"), PRIOR_PERIOD, PERIOD, INCOME_STATEMENT_TEMPLATE);

		expect(result.absolute).toBe(250_000);
		expect(result.percent).toBeCloseTo(0.25);
	});

	it("computes variance for a calculated subtotal row (Gross Profit), resolving each side via the formula rather than a raw lookup", () => {
		seedCellForPeriod(PRIOR_PERIOD, "NET_REVENUE", 1_000_000);
		seedCellForPeriod(PRIOR_PERIOD, "COGS", 600_000);
		seedCellForPeriod(PERIOD, "NET_REVENUE", 1_250_000);
		seedCellForPeriod(PERIOD, "COGS", 700_000);

		// Prior Gross Profit = 1,000,000 - 600,000 = 400,000
		// Current Gross Profit = 1,250,000 - 700,000 = 550,000
		const result = computeVariance(findRow("GROSS_PROFIT"), PRIOR_PERIOD, PERIOD, INCOME_STATEMENT_TEMPLATE);

		expect(result.absolute).toBe(150_000);
		expect(result.percent).toBeCloseTo(0.375);
	});

	it("returns null for both legs when there is no prior period value to compare against (e.g. the leading period)", () => {
		seedCellForPeriod(PERIOD, "NET_REVENUE", 1_250_000);
		// PRIOR_PERIOD's NET_REVENUE is never seeded — simulates "no data for the period before the first one."

		const result = computeVariance(findRow("NET_REVENUE"), PRIOR_PERIOD, PERIOD, INCOME_STATEMENT_TEMPLATE);

		expect(result.absolute).toBeNull();
		expect(result.percent).toBeNull();
	});

	it("returns null for % (not NaN/Infinity) when the prior period's value is zero, while still reporting the $ change", () => {
		seedCellForPeriod(PRIOR_PERIOD, "NET_REVENUE", 0);
		seedCellForPeriod(PERIOD, "NET_REVENUE", 500_000);

		const result = computeVariance(findRow("NET_REVENUE"), PRIOR_PERIOD, PERIOD, INCOME_STATEMENT_TEMPLATE);

		expect(result.absolute).toBe(500_000);
		expect(result.percent).toBeNull();
	});

	it("returns null for both legs on a SectionHeader row", () => {
		const result = computeVariance(findRow("IS_REVENUE_HEADER"), PRIOR_PERIOD, PERIOD, INCOME_STATEMENT_TEMPLATE);

		expect(result.absolute).toBeNull();
		expect(result.percent).toBeNull();
	});
});

describe("financialGridColumnBuilder: buildFinancialColumnDefs variance column injection", () => {
	const THIRD_PERIOD: Period = { periodId: "period-2", spreadId: "spread-1", label: "FY2025", endDate: "2025-12-31", periodType: "Projected", sequence: 2, scenario: "Base" as const };

	it("inserts exactly one variance column between each pair of sequence-adjacent periods, and none before the first period", () => {
		const columnDefs = buildFinancialColumnDefs([PERIOD, PRIOR_PERIOD, THIRD_PERIOD], INCOME_STATEMENT_TEMPLATE, "IncomeStatement");

		// Expect: label, PRIOR_PERIOD, variance(PRIOR->PERIOD), PERIOD, variance(PERIOD->THIRD), THIRD_PERIOD
		const colIds = columnDefs.map((c) => c.colId);
		expect(colIds).toEqual(["__lineItemLabel", PRIOR_PERIOD.periodId, expect.stringContaining("__variance_"), PERIOD.periodId, expect.stringContaining("__variance_"), THIRD_PERIOD.periodId]);
	});

	it("builds variance columns that are non-editable and carry no valueSetter, so AG Grid can never create a draft from them", () => {
		const columnDefs = buildFinancialColumnDefs([PRIOR_PERIOD, PERIOD], INCOME_STATEMENT_TEMPLATE, "IncomeStatement");
		const varianceCol = columnDefs.find((c) => typeof c.colId === "string" && c.colId.startsWith("__variance_"));

		expect(varianceCol).toBeDefined();
		expect(varianceCol?.editable).toBe(false);
		expect(varianceCol?.valueSetter).toBeUndefined();
	});

	it("omits every variance column when isVariance is false, leaving only the label column and one column per period", () => {
		const columnDefs = buildFinancialColumnDefs(
			[PERIOD, PRIOR_PERIOD, THIRD_PERIOD],
			INCOME_STATEMENT_TEMPLATE,
			"IncomeStatement",
			false,
			new Set(),
			() => {},
			false,
			{},
			false,
		);

		const colIds = columnDefs.map((c) => c.colId);
		expect(colIds).toEqual(["__lineItemLabel", PRIOR_PERIOD.periodId, PERIOD.periodId, THIRD_PERIOD.periodId]);
	});

	it("includes variance columns by default (isVariance defaults to true) when the parameter is omitted", () => {
		const columnDefs = buildFinancialColumnDefs([PRIOR_PERIOD, PERIOD], INCOME_STATEMENT_TEMPLATE, "IncomeStatement");
		expect(columnDefs.some((c) => typeof c.colId === "string" && c.colId.startsWith("__variance_"))).toBe(true);
	});
});

describe("financialGridColumnBuilder: buildPeriodColumn header delete-period action", () => {
	it("passes period/readOnly/onDeletePeriod through to the column's headerComponentParams", () => {
		const onDeletePeriod = () => {};
		const column = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE, "IncomeStatement", false, false, {}, onDeletePeriod);

		expect(column.headerComponentParams).toEqual({ period: PERIOD, readOnly: false, onDeletePeriod });
	});

	it("passes onDeletePeriod as undefined when the caller omits it (e.g. a consolidated parent spread)", () => {
		const column = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE, "IncomeStatement", false, true);

		expect(column.headerComponentParams).toEqual({ period: PERIOD, readOnly: true, onDeletePeriod: undefined });
	});
});

describe("financialGridColumnBuilder: buildPeriodColumn readOnly (consolidated parent spreads)", () => {
	beforeEach(() => {
		useDraftStore.setState({
			records: new Map(),
			fieldMetadata: new Map(),
			drafts: new Map(),
			rowStatus: new Map(),
			undoStack: [],
			redoStack: [],
		});
	});

	// Minimal stand-ins for AG Grid's callback param objects — only `data` is
	// read by this column's editable/valueSetter/cellClass functions.
	function paramsFor(row: FinancialGridRowData) {
		return { data: row } as unknown as Parameters<NonNullable<Exclude<ReturnType<typeof buildPeriodColumn>["editable"], boolean | undefined>>>[0];
	}

	it("a normal (non-consolidated) spread's plain line item column is editable", () => {
		const column = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE, "IncomeStatement", false, false);
		const row = findRow("NET_REVENUE");
		const editable = column.editable;
		expect(typeof editable).toBe("function");
		expect((editable as (p: unknown) => boolean)(paramsFor(row))).toBe(true);
	});

	it("a readOnly (consolidated parent) spread's plain line item column is never editable, even though the row itself is editable", () => {
		const column = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE, "IncomeStatement", false, true);
		const row = findRow("NET_REVENUE");
		const editable = column.editable;
		expect((editable as (p: unknown) => boolean)(paramsFor(row))).toBe(false);
	});

	it("a readOnly column's valueSetter refuses to write to the draft store, regardless of the row", () => {
		const column = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE, "IncomeStatement", false, true);
		const row = findRow("NET_REVENUE");
		const valueSetter = column.valueSetter as (p: unknown) => boolean;

		const result = valueSetter({ data: row, newValue: 999_999 });

		expect(result).toBe(false);
		const cell = useDraftStore.getState().getCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: PERIOD.periodId, fieldApiName: "NET_REVENUE" });
		expect(cell.isDirty).toBe(false);
	});

	it("a readOnly column's cellClass always marks the cell spreadsheet-cell--readonly, even for an otherwise-editable row", () => {
		const column = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE, "IncomeStatement", false, true);
		const row = findRow("NET_REVENUE");
		const cellClass = column.cellClass as (p: unknown) => string[];

		expect(cellClass(paramsFor(row))).toContain("spreadsheet-cell--readonly");
	});
});

describe("financialGridColumnBuilder: isProjectedAndDriven / buildPeriodColumn read-only behavior for Projected periods", () => {
	const PROJECTED_PERIOD: Period = { periodId: "period-2", spreadId: "spread-1", label: "FY2025", endDate: "2025-12-31", periodType: "Projected", sequence: 2, scenario: "Base" as const };

	beforeEach(() => {
		useDraftStore.setState({
			records: new Map(),
			fieldMetadata: new Map(),
			drafts: new Map(),
			rowStatus: new Map(),
			undoStack: [],
			redoStack: [],
		});
	});

	it("flags NET_REVENUE/COGS/OPEX as projected-and-driven on a Projected period, but not on a Historical period", () => {
		expect(isProjectedAndDriven(findRow("NET_REVENUE"), PROJECTED_PERIOD)).toBe(true);
		expect(isProjectedAndDriven(findRow("COGS"), PROJECTED_PERIOD)).toBe(true);
		expect(isProjectedAndDriven(findRow("OPEX"), PROJECTED_PERIOD)).toBe(true);
		expect(isProjectedAndDriven(findRow("NET_REVENUE"), PERIOD)).toBe(false);
	});

	it("does not flag a non-driven line item (DandA) even on a Projected period — it stays ordinary manual entry", () => {
		expect(isProjectedAndDriven(findRow("DandA"), PROJECTED_PERIOD)).toBe(false);
	});

	it("buildPeriodColumn's editable callback refuses to edit a driven row on a Projected period", () => {
		const column = buildPeriodColumn(PROJECTED_PERIOD, INCOME_STATEMENT_TEMPLATE, "IncomeStatement", false);
		const editable = column.editable as (params: { data: FinancialGridRowData }) => boolean;

		expect(editable({ data: findRow("NET_REVENUE") })).toBe(false);
		expect(editable({ data: findRow("DandA") })).toBe(true);
	});

	it("buildPeriodColumn's editable callback allows editing NET_REVENUE on a Historical period (same row, non-Projected period)", () => {
		const column = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE, "IncomeStatement", false);
		const editable = column.editable as (params: { data: FinancialGridRowData }) => boolean;

		expect(editable({ data: findRow("NET_REVENUE") })).toBe(true);
	});

	it("buildPeriodColumn's valueSetter rejects a direct write to a driven cell on a Projected period, leaving the draft store untouched", () => {
		const column = buildPeriodColumn(PROJECTED_PERIOD, INCOME_STATEMENT_TEMPLATE, "IncomeStatement", false);
		const valueSetter = column.valueSetter as (params: { data: FinancialGridRowData; newValue: unknown }) => boolean;

		const accepted = valueSetter({ data: findRow("NET_REVENUE"), newValue: 999_999 });

		expect(accepted).toBe(false);
		expect(useDraftStore.getState().draftCount()).toBe(0);
	});

	it("buildPeriodColumn's cellClass marks a driven cell on a Projected period read-only", () => {
		const column = buildPeriodColumn(PROJECTED_PERIOD, INCOME_STATEMENT_TEMPLATE, "IncomeStatement", false);
		const cellClass = column.cellClass as (params: { data: FinancialGridRowData }) => string[];

		const classes = cellClass({ data: findRow("NET_REVENUE") });
		expect(classes).toContain("spreadsheet-cell--readonly");
		expect(classes).toContain("financial-grid-cell--projected");
	});
});

describe("financialGridColumnBuilder: evaluateRowForPeriod with cross-statement (PREFIX.CODE) references", () => {
	const TEMPLATES: TemplatesByStatementType = {
		IncomeStatement: INCOME_STATEMENT_TEMPLATE,
		BalanceSheet: BALANCE_SHEET_TEMPLATE,
		KeyRatios: KEY_RATIOS_TEMPLATE,
		CRE_NOI_Statement: CRE_NOI_STATEMENT_TEMPLATE,
	};

	beforeEach(() => {
		useDraftStore.setState({
			records: new Map(),
			fieldMetadata: new Map(),
			drafts: new Map(),
			rowStatus: new Map(),
			undoStack: [],
			redoStack: [],
		});
	});

	it("evaluates Debt-to-Equity (BS.LT_DEBT + BS.SHORT_TERM_DEBT + BS.CURRENT_LT_DEBT / BS.EQUITY) — a debt-only numerator (FS-01 fix), not Total Liabilities (which would also include trade payables/accruals)", () => {
		seedCell("LT_DEBT", 230_000);
		seedCell("SHORT_TERM_DEBT", 50_000);
		seedCell("CURRENT_LT_DEBT", 70_000);
		seedCell("EQUITY", 175_000);

		const row = findRow("DEBT_TO_EQUITY", KEY_RATIOS_TEMPLATE);
		const result = evaluateRowForPeriod(row, PERIOD, KEY_RATIOS_TEMPLATE, undefined, TEMPLATES);

		// Interest-bearing debt = LT_DEBT + SHORT_TERM_DEBT + CURRENT_LT_DEBT = 230,000 + 50,000 + 70,000 = 350,000
		// Debt-to-Equity = 350,000 / 175,000 = 2
		expect(result).toBe(2);
	});

	it("evaluates DSCR, mixing an Income Statement TOTAL (calculated) and a Balance Sheet Subtotal (period Debt Service) across two different source statements", () => {
		seedCell("NET_REVENUE", 1_250_000);
		seedCell("COGS", 700_000);
		seedCell("OPEX", 320_000);
		seedCell("DandA", 45_000);
		seedCell("CASH_INTEREST", 130_000);
		seedCell("SCHEDULED_PRINCIPAL", 100_000);

		const row = findRow("DSCR", KEY_RATIOS_TEMPLATE);
		const result = evaluateRowForPeriod(row, PERIOD, KEY_RATIOS_TEMPLATE, undefined, TEMPLATES);

		// Net Income = (1,250,000 - 700,000) - 320,000 - 45,000 = 185,000
		// Debt Service = CASH_INTEREST + SCHEDULED_PRINCIPAL = 130,000 + 100,000 = 230,000
		// DSCR = (185,000 + 45,000) / 230,000 = 1
		expect(result).toBe(1);
	});

	it("returns null for Debt-to-Equity when Equity is zero, rather than NaN/Infinity (safe division)", () => {
		seedCell("LT_DEBT", 230_000);
		seedCell("EQUITY", 0);

		const row = findRow("DEBT_TO_EQUITY", KEY_RATIOS_TEMPLATE);
		const result = evaluateRowForPeriod(row, PERIOD, KEY_RATIOS_TEMPLATE, undefined, TEMPLATES);

		expect(result).toBeNull();
	});

	it("resolves correctly across statements without a visiting-set leak — a prior cross-statement lookup of BS.LT_DEBT must not block a later, legitimate lookup of the same code (regression for the same class of bug as the Net Worth test above, now across statement boundaries)", () => {
		seedCell("AP", 120_000);
		seedCell("LT_DEBT", 230_000);
		seedCell("EQUITY", 175_000);

		// Evaluate Debt-to-Equity (resolves BS.LT_DEBT once, among other debt codes) ...
		const debtToEquity = evaluateRowForPeriod(findRow("DEBT_TO_EQUITY", KEY_RATIOS_TEMPLATE), PERIOD, KEY_RATIOS_TEMPLATE, undefined, TEMPLATES);
		// ... then evaluate the Balance Sheet's own Total Liabilities + Equity total directly — a fresh
		// evaluation call (fresh `visiting` set, matching how the grid invokes evaluateRowForPeriod per
		// cell), which must still resolve LT_DEBT correctly rather than treating it as "visited".
		const totalLiabEquity = evaluateRowForPeriod(findRow("TOTAL_LIAB_EQUITY", BALANCE_SHEET_TEMPLATE), PERIOD, BALANCE_SHEET_TEMPLATE, undefined, TEMPLATES);

		expect(debtToEquity).toBeCloseTo(230_000 / 175_000, 5);
		expect(totalLiabEquity).toBe(525_000); // (120,000 + 230,000) + 175,000 — AP + LT_DEBT (only current liabilities seeded here) + Equity
	});

	it("treats an unrecognized statement prefix as an unresolvable (0-valued) reference rather than throwing", () => {
		const badRow: FinancialGridRowData = {
			statementType: "KeyRatios",
			code: "BOGUS",
			label: "Bogus Ratio",
			sortOrder: 99,
			indentLevel: 0,
			rowType: "LineItem",
			isCalculated: true,
			isEditable: false,
			formula: "ZZ.SOMETHING / BS.EQUITY",
		};
		seedCell("EQUITY", 175_000);

		const result = evaluateRowForPeriod(badRow, PERIOD, [badRow], undefined, TEMPLATES);
		expect(result).toBe(0);
	});

	// NOI, EGI, and TOTAL_OPEX are all isCalculated rows on CRE_NOI_Statement (NOI = EGI -
	// TOTAL_OPEX, EGI = REV_GROSS - VAC_CREDIT - CONCESS, TOTAL_OPEX = sum of 6 expense
	// codes) — resolveCrossStatement recomputes a calculated row from its own formula
	// rather than reading a seeded raw value, so these tests seed the real bottom-level
	// inputs and let NOI/EGI/TOTAL_OPEX compute through the chain, exactly as a real
	// CRE_NOI_Statement grid would. REV_GPR is itself isDetailAggregated (summed from
	// Rent Roll detail items, not a draft cell), so it's seeded via detailItemsByPeriod
	// rather than seedCell.
	function seedCreNoiInputs(): DetailItemsByPeriod {
		seedCell("REV_REIMB", 150_000);
		seedCell("REV_OTHER", 20_000);
		seedCell("VAC_CREDIT", 60_000);
		seedCell("CONCESS", 10_000);
		seedCell("EXP_TAX", 180_000);
		seedCell("EXP_INS", 40_000);
		seedCell("EXP_UTIL", 90_000);
		seedCell("EXP_MAINT", 70_000);
		seedCell("EXP_MGMT", 55_000);
		seedCell("EXP_GA", 25_000);
		// REV_GROSS = 1,370,000; EGI = 1,300,000; TOTAL_OPEX = 460,000; NOI = 840,000
		return {
			[PERIOD.periodId]: [
				{ detailItemId: "d-rev-gpr", periodId: PERIOD.periodId, detailType: "Rent_Roll_Tenant", targetLineItemCode: "REV_GPR", itemName: "Test Tenant", amount: 1_200_000, detail1: null, detail2: null, detail3: null },
			],
		};
	}

	it("resolves CRE_DSCR/DEBT_YIELD (CRENOI.NOI / CRENOI.PROPERTY_DEBT_SVC / CRENOI.SECURED_DEBT_BAL) through the real resolveCrossStatement wiring (FS-10 fix: no longer depends on BS.LT_DEBT, a Business-only field a Location subject never populates — see docs/financial-spreading/cre-noi-contract.md)", () => {
		const detailItemsByPeriod = seedCreNoiInputs();
		// CRE_DSCR's denominator is the explicit, CRE-local PROPERTY_DEBT_SVC row, not BS.LT_DEBT.
		// DEBT_YIELD's denominator is the explicit, CRE-local SECURED_DEBT_BAL row, not BS.LT_DEBT.
		// Both are plain editable LineItem codes on CRE_NOI_Statement, resolved the
		// same way every other same-statement sibling code is (seedCell keys purely
		// by code, with no statement-type dimension — matching how the draft store
		// itself is keyed).
		seedCell("PROPERTY_DEBT_SVC", 2_000_000);
		seedCell("SECURED_DEBT_BAL", 2_000_000);

		const creDscr = evaluateRowForPeriod(findRow("CRE_DSCR", KEY_RATIOS_TEMPLATE), PERIOD, KEY_RATIOS_TEMPLATE, undefined, TEMPLATES, [], detailItemsByPeriod);
		const debtYield = evaluateRowForPeriod(findRow("DEBT_YIELD", KEY_RATIOS_TEMPLATE), PERIOD, KEY_RATIOS_TEMPLATE, undefined, TEMPLATES, [], detailItemsByPeriod);

		// NOI 840,000 / 2,000,000 = 0.42
		expect(creDscr).toBeCloseTo(0.42, 2);
		expect(debtYield).toBeCloseTo(0.42, 2);
	});

	it("resolves CAP_RATE (CRENOI.NOI / CRENOI.PROPERTY_VALUE) through the real resolveCrossStatement wiring (FS-10 fix: no longer depends on BS.FIXED_ASSETS)", () => {
		const detailItemsByPeriod = seedCreNoiInputs();
		seedCell("PROPERTY_VALUE", 15_000_000);

		const capRate = evaluateRowForPeriod(findRow("CAP_RATE", KEY_RATIOS_TEMPLATE), PERIOD, KEY_RATIOS_TEMPLATE, undefined, TEMPLATES, [], detailItemsByPeriod);

		// NOI 840,000 / PROPERTY_VALUE 15,000,000 = 0.056
		expect(capRate).toBeCloseTo(0.056, 3);
	});

	it("resolves OER (CRENOI.TOTAL_OPEX / CRENOI.EGI) — both operands on the SAME other statement — through the real resolveCrossStatement wiring", () => {
		const detailItemsByPeriod = seedCreNoiInputs();

		const oer = evaluateRowForPeriod(findRow("OER", KEY_RATIOS_TEMPLATE), PERIOD, KEY_RATIOS_TEMPLATE, undefined, TEMPLATES, [], detailItemsByPeriod);

		// TOTAL_OPEX 460,000 / EGI 1,300,000 ≈ 0.354
		expect(oer).toBeCloseTo(0.354, 2);
	});

	it("resolves PREV_PERIOD(PREFIX.CODE) against the OTHER statement's prior-period value, not a nonexistent same-named row in this statement (regression: resolvePrevPeriod used to ignore the prefix entirely and search this statement's own rows, silently resolving to 0)", () => {
		seedCellForPeriod(PRIOR_PERIOD, "AR", 300_000);
		seedCellForPeriod(PERIOD, "AR", 250_000);

		const cfChgArRow: FinancialGridRowData = {
			statementType: "CashFlowStatement",
			code: "CF_CHG_AR",
			label: "Less: Increase in AR",
			sortOrder: 1,
			indentLevel: 1,
			rowType: "LineItem",
			isCalculated: true,
			isEditable: false,
			formula: "PREV_PERIOD(BS.AR) - BS.AR",
		};
		const allPeriods = [PRIOR_PERIOD, PERIOD];

		const result = evaluateRowForPeriod(cfChgArRow, PERIOD, [cfChgArRow], undefined, TEMPLATES, allPeriods);

		// AR decreased from 300,000 to 250,000 -> a 50,000 cash inflow.
		expect(result).toBe(50_000);
	});

	it("still resolves a bare PREV_PERIOD(CODE) (no prefix) against this statement's own rows at the prior period — the composed-prefix fix must not regress the existing unprefixed roll-forward mechanism, exercised here with a hand-built fixture (CRE_Construction_Drawdown's live CUMUL_DRAW row no longer uses this shape as of the FS-16 fix — see constructionDrawdown.test.ts — but the underlying PREV_PERIOD(CODE) capability this test checks is still real engine behavior, used elsewhere)", () => {
		seedCellForPeriod(PRIOR_PERIOD, "NET_DRAW", 603_000);
		seedCellForPeriod(PERIOD, "NET_DRAW", 123_300);

		const netDrawRow: FinancialGridRowData = {
			statementType: "CRE_Construction_Drawdown",
			code: "NET_DRAW",
			label: "Net Draw",
			sortOrder: 1,
			indentLevel: 0,
			rowType: "LineItem",
			isCalculated: false,
			isEditable: true,
			formula: null,
		};
		const cumulDrawRow: FinancialGridRowData = {
			statementType: "CRE_Construction_Drawdown",
			code: "CUMUL_DRAW",
			label: "Cumulative Draw",
			sortOrder: 2,
			indentLevel: 0,
			rowType: "Total",
			isCalculated: true,
			isEditable: false,
			formula: "PREV_PERIOD(CUMUL_DRAW) + NET_DRAW",
		};
		const allRows = [netDrawRow, cumulDrawRow];
		const allPeriods = [PRIOR_PERIOD, PERIOD];

		const result = evaluateRowForPeriod(cumulDrawRow, PERIOD, allRows, undefined, { CRE_Construction_Drawdown: allRows }, allPeriods);

		// Prior period's own CUMUL_DRAW has no period before it, so it bottoms out at just its own
		// NET_DRAW (603,000); this period's CUMUL_DRAW = 603,000 + 123,300 = 726,300.
		expect(result).toBe(726_300);
	});
});

describe("financialGridColumnBuilder: Borrowing Base Certificate '*' product formulas", () => {
	beforeEach(() => {
		useDraftStore.setState({
			records: new Map(),
			fieldMetadata: new Map(),
			drafts: new Map(),
			rowStatus: new Map(),
			undoStack: [],
			redoStack: [],
		});
	});

	it("AR_AVAIL evaluates AR_ELIG * AR_ADV_RATE as a real product, not the old addition placeholder", () => {
		seedCell("AR_GROSS", 500_000);
		seedCell("AR_INEL_90", 50_000);
		seedCell("AR_ADV_RATE", 0.85);
		// AR_TOT_INEL = 50,000 (only AR_INEL_90 set); AR_ELIG = 500,000 - 50,000 = 450,000
		// AR_AVAIL = 450,000 * 0.85 = 382,500
		const result = evaluateRowForPeriod(findRow("AR_AVAIL", BORROWING_BASE_CERTIFICATE_TEMPLATE), PERIOD, BORROWING_BASE_CERTIFICATE_TEMPLATE);
		expect(result).toBe(382_500);
	});

	it("INV_AVAIL evaluates MIN(INV_ELIG * INV_ADV_RATE, INV_CAP) with real multiplication inside MIN()", () => {
		seedCell("INV_RAW", 40_000);
		seedCell("INV_FG", 20_000);
		seedCell("INV_ADV_RATE", 0.5);
		seedCell("INV_CAP", 25_000);
		// INV_ELIG = 40,000 + 20,000 = 60,000; 60,000 * 0.5 = 30,000, capped at INV_CAP = 25,000
		const result = evaluateRowForPeriod(findRow("INV_AVAIL", BORROWING_BASE_CERTIFICATE_TEMPLATE), PERIOD, BORROWING_BASE_CERTIFICATE_TEMPLATE);
		expect(result).toBe(25_000);
	});

	it("renders the overadvance warning style (red/bold) on NET_AVAIL when it goes negative, via inline cellStyle", () => {
		seedCell("AR_GROSS", 10_000);
		seedCell("AR_ADV_RATE", 0.5);
		seedCell("FACILITY_LIMIT", 1_000_000);
		seedCell("REVOLVER_DRAW", 900_000); // far exceeds the borrowing base below
		const col = buildPeriodColumn(PERIOD, BORROWING_BASE_CERTIFICATE_TEMPLATE, "BorrowingBaseCertificate", false);
		const netAvailRow = findRow("NET_AVAIL", BORROWING_BASE_CERTIFICATE_TEMPLATE);

		const style = col.cellStyle;
		if (typeof style !== "function") throw new Error("Expected a function cellStyle");
		const result = style({ data: netAvailRow } as Parameters<typeof style>[0]);
		expect(result).toEqual({ color: "#c23934", fontWeight: 700 });
	});

	it("applies no special style to NET_AVAIL when it's non-negative", () => {
		seedCell("AR_GROSS", 500_000);
		seedCell("AR_ADV_RATE", 0.85);
		seedCell("FACILITY_LIMIT", 1_000_000);
		seedCell("REVOLVER_DRAW", 10_000);
		const col = buildPeriodColumn(PERIOD, BORROWING_BASE_CERTIFICATE_TEMPLATE, "BorrowingBaseCertificate", false);
		const netAvailRow = findRow("NET_AVAIL", BORROWING_BASE_CERTIFICATE_TEMPLATE);

		const style = col.cellStyle;
		if (typeof style !== "function") throw new Error("Expected a function cellStyle");
		const result = style({ data: netAvailRow } as Parameters<typeof style>[0]);
		expect(result).toBeNull();
	});
});

describe("financialGridColumnBuilder: PERCENT_RATE_CODES display formatting", () => {
	it("formats AR_ADV_RATE as a percent (85.0%) rather than currency, even though it's not a KeyRatios row", () => {
		const col = buildPeriodColumn(PERIOD, BORROWING_BASE_CERTIFICATE_TEMPLATE, "BorrowingBaseCertificate", false);
		const row = findRow("AR_ADV_RATE", BORROWING_BASE_CERTIFICATE_TEMPLATE);
		expect(formatValue(col, row, 0.85)).toBe("85.0%");
	});

	it("formats a null AR_ADV_RATE as '—', not '$0.00'", () => {
		const col = buildPeriodColumn(PERIOD, BORROWING_BASE_CERTIFICATE_TEMPLATE, "BorrowingBaseCertificate", false);
		const row = findRow("AR_ADV_RATE", BORROWING_BASE_CERTIFICATE_TEMPLATE);
		expect(formatValue(col, row, null)).toBe("—");
	});

	it("formats SPONSOR_IRR as a percent even though its statement type isn't KeyRatios", () => {
		const col = buildPeriodColumn(PERIOD, LBO_RETURNS_WATERFALL_TEMPLATE, "LBO_ReturnsWaterfall", false);
		const row = findRow("SPONSOR_IRR", LBO_RETURNS_WATERFALL_TEMPLATE);
		expect(formatValue(col, row, 0.1487)).toBe("14.9%");
	});

	it("formats a KeyRatios percent-style row (DEBT_YIELD) as a percent, not the 'x' ratio suffix KeyRatios normally gets", () => {
		const col = buildPeriodColumn(PERIOD, KEY_RATIOS_TEMPLATE, "KeyRatios", false);
		const row = findRow("DEBT_YIELD", KEY_RATIOS_TEMPLATE);
		expect(formatValue(col, row, 0.085)).toBe("8.5%");
	});

	it("still formats a plain KeyRatios row (DSCR) with the 'x' ratio suffix, unaffected by PERCENT_RATE_CODES", () => {
		const col = buildPeriodColumn(PERIOD, KEY_RATIOS_TEMPLATE, "KeyRatios", false);
		const row = findRow("DSCR", KEY_RATIOS_TEMPLATE);
		expect(formatValue(col, row, 1.5)).toBe("1.50x");
	});

	it("formats LBO's MOIC with the 'x' ratio suffix even though its statement type isn't KeyRatios", () => {
		const col = buildPeriodColumn(PERIOD, LBO_RETURNS_WATERFALL_TEMPLATE, "LBO_ReturnsWaterfall", false);
		const row = findRow("MOIC", LBO_RETURNS_WATERFALL_TEMPLATE);
		expect(formatValue(col, row, 22.4)).toBe("22.40x");
	});

	it("formats ABL_NOLV_Waterfall OLV_RAW_PCT as a percent (80.0%)", () => {
		const col = buildPeriodColumn(PERIOD, ABL_NOLV_WATERFALL_TEMPLATE, "ABL_NOLV_Waterfall", false);
		const row = findRow("OLV_RAW_PCT", ABL_NOLV_WATERFALL_TEMPLATE);
		expect(formatValue(col, row, 0.80)).toBe("80.0%");
	});

	it("formats ABL_NOLV_Waterfall NOLV_FG_PCT as a percent (65.0%)", () => {
		const col = buildPeriodColumn(PERIOD, ABL_NOLV_WATERFALL_TEMPLATE, "ABL_NOLV_Waterfall", false);
		const row = findRow("NOLV_FG_PCT", ABL_NOLV_WATERFALL_TEMPLATE);
		expect(formatValue(col, row, 0.65)).toBe("65.0%");
	});

	it("formats ABL_NOLV_Waterfall AUCTIONEER_FEE_PCT as a percent (5.0%)", () => {
		const col = buildPeriodColumn(PERIOD, ABL_NOLV_WATERFALL_TEMPLATE, "ABL_NOLV_Waterfall", false);
		const row = findRow("AUCTIONEER_FEE_PCT", ABL_NOLV_WATERFALL_TEMPLATE);
		expect(formatValue(col, row, 0.05)).toBe("5.0%");
	});

	it("formats CRE_Construction_Drawdown RETAIN_RATE as a percent (10.0%)", () => {
		const col = buildPeriodColumn(PERIOD, CRE_CONSTRUCTION_DRAWDOWN_TEMPLATE, "CRE_Construction_Drawdown", false);
		const row = findRow("RETAIN_RATE", CRE_CONSTRUCTION_DRAWDOWN_TEMPLATE);
		expect(formatValue(col, row, 0.10)).toBe("10.0%");
	});

	it("formats a null OLV_RAW_PCT as '—', not '$0.00'", () => {
		const col = buildPeriodColumn(PERIOD, ABL_NOLV_WATERFALL_TEMPLATE, "ABL_NOLV_Waterfall", false);
		const row = findRow("OLV_RAW_PCT", ABL_NOLV_WATERFALL_TEMPLATE);
		expect(formatValue(col, row, null)).toBe("—");
	});
});

describe("financialGridColumnBuilder: LBO Sponsor IRR via IRR(MOIC)", () => {
	beforeEach(() => {
		useDraftStore.setState({
			records: new Map(),
			fieldMetadata: new Map(),
			drafts: new Map(),
			rowStatus: new Map(),
			undoStack: [],
			redoStack: [],
		});
	});

	it("SPONSOR_IRR computes IRR(MOIC) using the holding period derived from period dates", () => {
		const entryPeriod: Period = { periodId: "p0", spreadId: "s1", label: "Year 0", endDate: "2024-12-31", periodType: "Historical", sequence: 1, scenario: "Base" as const };
		const exitPeriod: Period = { periodId: "p5", spreadId: "s1", label: "Year 5", endDate: "2029-12-31", periodType: "Projected", sequence: 2, scenario: "Base" as const };

		// Bottom-level inputs for the full LBO_ReturnsWaterfall chain: ENTERPRISE_VAL
		// (EXIT_EBITDA * EXIT_MULTIPLE) minus NET_DEBT (LESS_TOTAL_DEBT - PLUS_CASH,
		// where LESS_TOTAL_DEBT cross-references LBO_DebtSchedule.TOTAL_DEBT_ENDING,
		// itself a sum of 4 debt tranches' ending balances) over ENTRY_EQUITY.
		seedCellForPeriod(exitPeriod, "EXIT_EBITDA", 3_600_000);
		seedCellForPeriod(exitPeriod, "EXIT_MULTIPLE", 10);
		seedCellForPeriod(exitPeriod, "PLUS_CASH", 2_000_000);
		seedCellForPeriod(exitPeriod, "ENTRY_EQUITY", 18_000_000);
		seedCellForPeriod(exitPeriod, "REVOLVER_BEG_BAL", 0);
		seedCellForPeriod(exitPeriod, "REVOLVER_DRAW_PAYDOWN", 0);
		seedCellForPeriod(exitPeriod, "TLA_BEG_BAL", 0);
		seedCellForPeriod(exitPeriod, "TLA_MANDATORY_AMORT", 0);
		seedCellForPeriod(exitPeriod, "TLA_SWEEP_PAYDOWN", 0);
		seedCellForPeriod(exitPeriod, "TLB_BEG_BAL", 0);
		seedCellForPeriod(exitPeriod, "TLB_MANDATORY_AMORT", 0);
		seedCellForPeriod(exitPeriod, "TLB_SWEEP_PAYDOWN", 0);
		seedCellForPeriod(exitPeriod, "MEZZ_BEG_BAL", 0);
		seedCellForPeriod(exitPeriod, "MEZZ_PIK_INTEREST", 0);
		seedCellForPeriod(exitPeriod, "MEZZ_CASH_PAYDOWN", 0);
		// ENTERPRISE_VAL = 3,600,000 * 10 = 36,000,000; total debt = 0 (no draws/amort
		// seeded above); NET_DEBT = 0 - 2,000,000 = -2,000,000;
		// ENDING_EQUITY = 36,000,000 - (-2,000,000) = 38,000,000 -> MOIC = 38M / 18M ≈ 2.111
		const result = evaluateRowForPeriod(
			findRow("SPONSOR_IRR", LBO_RETURNS_WATERFALL_TEMPLATE),
			exitPeriod,
			LBO_RETURNS_WATERFALL_TEMPLATE,
			undefined,
			{ LBO_DebtSchedule: LBO_DEBT_SCHEDULE_TEMPLATE },
			[entryPeriod, exitPeriod],
		);
		expect(result).not.toBeNull();
		const moic = 38_000_000 / 18_000_000;
		const expectedIrr = Math.pow(moic, 1 / 5) - 1;
		expect(result as number).toBeCloseTo(expectedIrr, 6);
	});

	it("SPONSOR_IRR resolves to null (not NaN) when only one period exists — no holding period to annualize over", () => {
		const onlyPeriod: Period = { periodId: "p0", spreadId: "s1", label: "Year 0", endDate: "2024-12-31", periodType: "Historical", sequence: 1, scenario: "Base" as const };
		seedCellForPeriod(onlyPeriod, "EXIT_EBITDA", 3_600_000);
		seedCellForPeriod(onlyPeriod, "EXIT_MULTIPLE", 10);
		seedCellForPeriod(onlyPeriod, "PLUS_CASH", 2_000_000);
		seedCellForPeriod(onlyPeriod, "ENTRY_EQUITY", 18_000_000);

		const result = evaluateRowForPeriod(
			findRow("SPONSOR_IRR", LBO_RETURNS_WATERFALL_TEMPLATE),
			onlyPeriod,
			LBO_RETURNS_WATERFALL_TEMPLATE,
			undefined,
			{ LBO_DebtSchedule: LBO_DEBT_SCHEDULE_TEMPLATE },
			[onlyPeriod],
		);
		expect(result).toBeNull();
	});
});

describe("financialGridColumnBuilder: currency scaling formatters", () => {
	it("formatCurrencyThousands formats large values as K with 1 decimal", () => {
		expect(formatCurrencyThousands(500_000)).toBe("$500.0K");
		expect(formatCurrencyThousands(1_234_567)).toBe("$1,234.6K");
		expect(formatCurrencyThousands(12_345)).toBe("$12.3K");
	});

	it("formatCurrencyThousands handles negative values", () => {
		expect(formatCurrencyThousands(-500_000)).toBe("-$500.0K");
		expect(formatCurrencyThousands(-1234)).toBe("-$1.2K");
	});

	it("formatCurrencyThousands returns blank for null/undefined/empty", () => {
		expect(formatCurrencyThousands(null)).toBe("");
		expect(formatCurrencyThousands(undefined)).toBe("");
		expect(formatCurrencyThousands("")).toBe("");
	});

	it("formatCurrencyThousands returns blank for non-numeric values", () => {
		expect(formatCurrencyThousands("not-a-number")).toBe("");
	});

	it("formatCurrencyMillions formats large values as M with 1 decimal", () => {
		expect(formatCurrencyMillions(5_000_000)).toBe("$5.0M");
		expect(formatCurrencyMillions(500_000_000)).toBe("$500.0M");
		expect(formatCurrencyMillions(1_234_567_890)).toBe("$1,234.6M");
	});

	it("formatCurrencyMillions handles negative values", () => {
		expect(formatCurrencyMillions(-5_000_000)).toBe("-$5.0M");
		expect(formatCurrencyMillions(-123_456)).toBe("-$0.1M");
	});

	it("formatCurrencyMillions returns blank for null/undefined/empty", () => {
		expect(formatCurrencyMillions(null)).toBe("");
		expect(formatCurrencyMillions(undefined)).toBe("");
		expect(formatCurrencyMillions("")).toBe("");
	});

	it("formatCurrencyMillions returns blank for non-numeric values", () => {
		expect(formatCurrencyMillions("not-a-number")).toBe("");
	});
});

describe("financialGridColumnBuilder: buildPeriodColumn with valueScale", () => {
	beforeEach(() => {
		useDraftStore.setState({
			records: new Map(),
			fieldMetadata: new Map(),
			drafts: new Map(),
			rowStatus: new Map(),
			undoStack: [],
			redoStack: [],
		});
	});

	it("formats currency as thousands when valueScale='thousands'", () => {
		seedCell("NET_REVENUE", 5_500_000);
		const netRevenueRow = findRow("NET_REVENUE");
		const col = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE, "IncomeStatement", false, false, {}, undefined, [], "thousands");
		const raw = getValue(col, netRevenueRow);
		expect(raw).toBe(5_500_000); // Raw value unchanged
		expect(formatValue(col, netRevenueRow, raw)).toBe("$5,500.0K");
	});

	it("formats currency as millions when valueScale='millions'", () => {
		seedCell("NET_REVENUE", 500_000_000);
		const netRevenueRow = findRow("NET_REVENUE");
		const col = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE, "IncomeStatement", false, false, {}, undefined, [], "millions");
		const raw = getValue(col, netRevenueRow);
		expect(raw).toBe(500_000_000); // Raw value unchanged
		expect(formatValue(col, netRevenueRow, raw)).toBe("$500.0M");
	});

	it("formats currency normally when valueScale='actual' (default)", () => {
		seedCell("NET_REVENUE", 1_250_000);
		const netRevenueRow = findRow("NET_REVENUE");
		const col = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE, "IncomeStatement", false, false, {}, undefined, [], "actual");
		const raw = getValue(col, netRevenueRow);
		expect(raw).toBe(1_250_000);
		expect(formatValue(col, netRevenueRow, raw)).toBe((1_250_000).toLocaleString(undefined, { style: "currency", currency: "USD" }));
	});

	it("does NOT apply valueScale to PERCENT_RATE_CODES cells (advance rate)", () => {
		seedCell("AR_ADV_RATE", 0.85); // 85% advance rate as decimal
		const arRow = findRow("AR_ADV_RATE", BORROWING_BASE_CERTIFICATE_TEMPLATE);
		const col = buildPeriodColumn(PERIOD, BORROWING_BASE_CERTIFICATE_TEMPLATE, "BorrowingBaseCertificate", false, false, {}, undefined, [], "thousands");
		const raw = getValue(col, arRow);
		expect(raw).toBe(0.85);
		// Should format as percentage, not as currency K
		expect(formatValue(col, arRow, raw)).toBe("85.0%");
	});

	it("preserves valueScale when common-size toggle is on — formats as K%, not overriding K", () => {
		// This documents the interaction: both toggles are independent.
		// When isVerticalAnalysis is true, it takes precedence because it comes first in the valueFormatter logic.
		seedCell("NET_REVENUE", 1_250_000);
		seedCell("COGS", 700_000);

		const cogsRow = findRow("COGS");
		const col = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE, "IncomeStatement", true, false, {}, undefined, [], "thousands");
		const raw = getValue(col, cogsRow);
		expect(raw).toBe(700_000);
		// Common-size takes precedence in valueFormatter, so scaling does not apply
		expect(formatValue(col, cogsRow, raw)).toBe("56.0%");
	});
});

describe("financialGridColumnBuilder: evaluateRowForPeriod with isDetailAggregated rows (itemized Rent Roll / HNW detail)", () => {
	beforeEach(() => {
		useDraftStore.setState({
			records: new Map(),
			fieldMetadata: new Map(),
			drafts: new Map(),
			rowStatus: new Map(),
			undoStack: [],
			redoStack: [],
		});
	});

	function makeDetailItem(targetLineItemCode: string, amount: number, periodId = PERIOD.periodId): FinancialDetailItem {
		return { detailItemId: `d-${targetLineItemCode}-${amount}`, periodId, detailType: "Rent_Roll_Tenant", targetLineItemCode, itemName: "Test Tenant", amount, detail1: null, detail2: null, detail3: null };
	}

	it("sums matching detail items by targetLineItemCode for the row's own period", () => {
		const revGprRow = findRow("REV_GPR", CRE_NOI_STATEMENT_TEMPLATE);
		const detailItemsByPeriod = {
			[PERIOD.periodId]: [makeDetailItem("REV_GPR", 960_000), makeDetailItem("REV_GPR", 720_000), makeDetailItem("REV_GPR", 480_000)],
		};
		const result = evaluateRowForPeriod(revGprRow, PERIOD, CRE_NOI_STATEMENT_TEMPLATE, undefined, {}, [], detailItemsByPeriod);
		expect(result).toBe(2_160_000);
	});

	it("returns 0 (not null) when there are no matching detail items for the period — same 'missing means 0' convention as every other calculated row", () => {
		const revGprRow = findRow("REV_GPR", CRE_NOI_STATEMENT_TEMPLATE);
		const result = evaluateRowForPeriod(revGprRow, PERIOD, CRE_NOI_STATEMENT_TEMPLATE, undefined, {}, [], {});
		expect(result).toBe(0);
	});

	it("ignores detail items for a DIFFERENT period or a DIFFERENT targetLineItemCode", () => {
		const revGprRow = findRow("REV_GPR", CRE_NOI_STATEMENT_TEMPLATE);
		const detailItemsByPeriod = {
			[PERIOD.periodId]: [makeDetailItem("REV_GPR", 500_000), makeDetailItem("REV_OTHER", 999_999)],
			[PRIOR_PERIOD.periodId]: [makeDetailItem("REV_GPR", 111_111, PRIOR_PERIOD.periodId)],
		};
		const result = evaluateRowForPeriod(revGprRow, PERIOD, CRE_NOI_STATEMENT_TEMPLATE, undefined, {}, [], detailItemsByPeriod);
		expect(result).toBe(500_000);
	});

	it("flows through the real formula chain — REV_GPR's itemized sum feeds REV_GROSS and then EGI exactly as a plain entered value would", () => {
		seedCell("REV_REIMB", 180_000);
		seedCell("REV_OTHER", 60_000);
		seedCell("VAC_CREDIT", 120_000);
		seedCell("CONCESS", 30_000);
		const detailItemsByPeriod = { [PERIOD.periodId]: [makeDetailItem("REV_GPR", 2_400_000)] };

		const revGross = evaluateRowForPeriod(findRow("REV_GROSS", CRE_NOI_STATEMENT_TEMPLATE), PERIOD, CRE_NOI_STATEMENT_TEMPLATE, undefined, {}, [], detailItemsByPeriod);
		const egi = evaluateRowForPeriod(findRow("EGI", CRE_NOI_STATEMENT_TEMPLATE), PERIOD, CRE_NOI_STATEMENT_TEMPLATE, undefined, {}, [], detailItemsByPeriod);

		// REV_GROSS = 2,400,000 (itemized) + 180,000 + 60,000 = 2,640,000
		expect(revGross).toBe(2_640_000);
		// EGI = 2,640,000 - 120,000 - 30,000 = 2,490,000
		expect(egi).toBe(2_490_000);
	});

	it("defaults detailItemsByPeriod to {} when omitted, so every pre-existing call site that never passes it keeps working (backward compatibility)", () => {
		const revGprRow = findRow("REV_GPR", CRE_NOI_STATEMENT_TEMPLATE);
		const result = evaluateRowForPeriod(revGprRow, PERIOD, CRE_NOI_STATEMENT_TEMPLATE);
		expect(result).toBe(0);
	});

	it("a live (unsaved) draft on a detail item's Amount__c wins over its loaded amount — same draft-over-baseline precedence as every ordinary cell", () => {
		const revGprRow = findRow("REV_GPR", CRE_NOI_STATEMENT_TEMPLATE);
		const tenantA = makeDetailItem("REV_GPR", 960_000);
		const tenantB = makeDetailItem("REV_GPR", 720_000);
		const detailItemsByPeriod = { [PERIOD.periodId]: [tenantA, tenantB] };

		useDraftStore.getState().setCellValue({ objectApiName: DETAIL_ITEM_OBJECT, recordId: tenantA.detailItemId, fieldApiName: "Amount__c" }, 1_100_000);

		const result = evaluateRowForPeriod(revGprRow, PERIOD, CRE_NOI_STATEMENT_TEMPLATE, undefined, {}, [], detailItemsByPeriod);

		// tenantA's live draft (1,100,000) replaces its loaded amount (960,000); tenantB is unaffected.
		expect(result).toBe(1_100_000 + 720_000);
	});

	it("an item with no draft still contributes its loaded amount — regression guard for every already-passing case above", () => {
		const revGprRow = findRow("REV_GPR", CRE_NOI_STATEMENT_TEMPLATE);
		const detailItemsByPeriod = { [PERIOD.periodId]: [makeDetailItem("REV_GPR", 960_000), makeDetailItem("REV_GPR", 720_000)] };

		const result = evaluateRowForPeriod(revGprRow, PERIOD, CRE_NOI_STATEMENT_TEMPLATE, undefined, {}, [], detailItemsByPeriod);

		expect(result).toBe(1_680_000);
	});

	// FS-22 fix (A10): a Vacant unit must contribute its MARKET rent (gross
	// potential income), never its stale/meaningless Amount__c — see
	// docs/financial-spreading/cre-noi-contract.md section 2.
	it("a Vacant unit contributes marketRent, not amount, to REV_GPR", () => {
		const revGprRow = findRow("REV_GPR", CRE_NOI_STATEMENT_TEMPLATE);
		const occupied = makeDetailItem("REV_GPR", 960_000);
		const vacant: FinancialDetailItem = { ...makeDetailItem("REV_GPR", 500_000), occupancyStatus: "Vacant", marketRent: 720_000 };
		const detailItemsByPeriod = { [PERIOD.periodId]: [occupied, vacant] };

		const result = evaluateRowForPeriod(revGprRow, PERIOD, CRE_NOI_STATEMENT_TEMPLATE, undefined, {}, [], detailItemsByPeriod);

		// occupied's amount (960,000) + vacant's marketRent (720,000), NOT vacant's amount (500,000)
		expect(result).toBe(960_000 + 720_000);
	});

	it("a Vacant unit with no marketRent set contributes 0, not its stale amount", () => {
		const revGprRow = findRow("REV_GPR", CRE_NOI_STATEMENT_TEMPLATE);
		const vacant: FinancialDetailItem = { ...makeDetailItem("REV_GPR", 500_000), occupancyStatus: "Vacant", marketRent: null };
		const detailItemsByPeriod = { [PERIOD.periodId]: [vacant] };

		const result = evaluateRowForPeriod(revGprRow, PERIOD, CRE_NOI_STATEMENT_TEMPLATE, undefined, {}, [], detailItemsByPeriod);

		expect(result).toBe(0);
	});

	it("a live draft on a Vacant unit's Market_Rent__c wins over its loaded marketRent — same draft-over-baseline precedence, now field-aware", () => {
		const revGprRow = findRow("REV_GPR", CRE_NOI_STATEMENT_TEMPLATE);
		const vacant: FinancialDetailItem = { ...makeDetailItem("REV_GPR", 500_000), occupancyStatus: "Vacant", marketRent: 720_000 };
		const detailItemsByPeriod = { [PERIOD.periodId]: [vacant] };

		useDraftStore.getState().setCellValue({ objectApiName: DETAIL_ITEM_OBJECT, recordId: vacant.detailItemId, fieldApiName: "Market_Rent__c" }, 800_000);
		// A draft on the WRONG field (Amount__c) for a Vacant row must be ignored — proves the
		// fix reads the live draft keyed by the correct field name, not just "any draft."
		useDraftStore.getState().setCellValue({ objectApiName: DETAIL_ITEM_OBJECT, recordId: vacant.detailItemId, fieldApiName: "Amount__c" }, 999_999);

		const result = evaluateRowForPeriod(revGprRow, PERIOD, CRE_NOI_STATEMENT_TEMPLATE, undefined, {}, [], detailItemsByPeriod);

		expect(result).toBe(800_000);
	});

	// FL-166 fix (A10): normalise every tenant to an annual basis before summing.
	it("annualises Monthly and Quarterly rent before summing into REV_GPR — FL-166 fix", () => {
		const revGprRow = findRow("REV_GPR", CRE_NOI_STATEMENT_TEMPLATE);
		const monthly: FinancialDetailItem = { ...makeDetailItem("REV_GPR", 10_000), rentFrequency: "Monthly" };
		const quarterly: FinancialDetailItem = { ...makeDetailItem("REV_GPR", 30_000), rentFrequency: "Quarterly" };
		const annual: FinancialDetailItem = { ...makeDetailItem("REV_GPR", 100_000), rentFrequency: "Annual" };
		const unspecified = makeDetailItem("REV_GPR", 50_000); // no rentFrequency — defaults to Annual, same as every pre-existing row
		const detailItemsByPeriod = { [PERIOD.periodId]: [monthly, quarterly, annual, unspecified] };

		const result = evaluateRowForPeriod(revGprRow, PERIOD, CRE_NOI_STATEMENT_TEMPLATE, undefined, {}, [], detailItemsByPeriod);

		// (10,000*12) + (30,000*4) + (100,000*1) + (50,000*1) = 120,000 + 120,000 + 100,000 + 50,000 = 390,000
		expect(result).toBe(390_000);
	});
});
