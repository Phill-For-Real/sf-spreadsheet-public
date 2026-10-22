import { beforeEach, describe, expect, it } from "vitest";
import { useDraftStore } from "../editing/draftStore";
import { buildPeriodColumn, evaluateRowForPeriod, type FinancialGridRowData } from "../components/FinancialStatementGrid/financialGridColumnBuilder";
import { FINANCIAL_LINE_VALUE_OBJECT } from "../editing/financialSaveCoordinator";
import { INCOME_STATEMENT_TEMPLATE, PERSONAL_FINANCIAL_STATEMENT_TEMPLATE } from "../mocks/mockLineItemTemplates";
import type { Period } from "../types/financialSpread";

const PERIOD: Period = { periodId: "period-1", spreadId: "spread-1", label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1 };

function seedCell(code: string, value: number) {
	useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: PERIOD.periodId, fieldApiName: code }, value);
}

function findRow(code: string, template: FinancialGridRowData[] = INCOME_STATEMENT_TEMPLATE): FinancialGridRowData {
	const row = template.find((r) => r.code === code);
	if (!row) throw new Error(`No template row for ${code}`);
	return row;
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
		seedCell("PFS_REAL_ESTATE", 450_000);
		seedCell("PFS_INVESTMENTS", 120_000);
		seedCell("PFS_MORTGAGES", 280_000);
		seedCell("PFS_OTHER_LIAB", 15_000);

		const totalAssets = evaluateRowForPeriod(findRow("PFS_TOTAL_ASSETS", PERSONAL_FINANCIAL_STATEMENT_TEMPLATE), PERIOD, PERSONAL_FINANCIAL_STATEMENT_TEMPLATE);
		const totalLiabilities = evaluateRowForPeriod(findRow("PFS_TOTAL_LIAB", PERSONAL_FINANCIAL_STATEMENT_TEMPLATE), PERIOD, PERSONAL_FINANCIAL_STATEMENT_TEMPLATE);
		const netWorth = evaluateRowForPeriod(findRow("PFS_NET_WORTH", PERSONAL_FINANCIAL_STATEMENT_TEMPLATE), PERIOD, PERSONAL_FINANCIAL_STATEMENT_TEMPLATE);

		expect(totalAssets).toBe(655_000);
		expect(totalLiabilities).toBe(295_000);
		expect(netWorth).toBe(360_000);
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
		const column = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE, false);
		const row = findRow("NET_REVENUE");
		const editable = column.editable;
		expect(typeof editable).toBe("function");
		expect((editable as (p: unknown) => boolean)(paramsFor(row))).toBe(true);
	});

	it("a readOnly (consolidated parent) spread's plain line item column is never editable, even though the row itself is editable", () => {
		const column = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE, true);
		const row = findRow("NET_REVENUE");
		const editable = column.editable;
		expect((editable as (p: unknown) => boolean)(paramsFor(row))).toBe(false);
	});

	it("a readOnly column's valueSetter refuses to write to the draft store, regardless of the row", () => {
		const column = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE, true);
		const row = findRow("NET_REVENUE");
		const valueSetter = column.valueSetter as (p: unknown) => boolean;

		const result = valueSetter({ data: row, newValue: 999_999 });

		expect(result).toBe(false);
		const cell = useDraftStore.getState().getCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: PERIOD.periodId, fieldApiName: "NET_REVENUE" });
		expect(cell.isDirty).toBe(false);
	});

	it("a readOnly column's cellClass always marks the cell spreadsheet-cell--readonly, even for an otherwise-editable row", () => {
		const column = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE, true);
		const row = findRow("NET_REVENUE");
		const cellClass = column.cellClass as (p: unknown) => string[];

		expect(cellClass(paramsFor(row))).toContain("spreadsheet-cell--readonly");
	});
});
