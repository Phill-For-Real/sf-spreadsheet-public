import { beforeEach, describe, expect, it } from "vitest";
import { useDraftStore } from "../editing/draftStore";
import { buildPeriodColumn, evaluateRowForPeriod, isProjectedAndDriven, type FinancialGridRowData } from "../components/FinancialStatementGrid/financialGridColumnBuilder";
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

describe("financialGridColumnBuilder: isProjectedAndDriven / buildPeriodColumn read-only behavior for Projected periods", () => {
	const PROJECTED_PERIOD: Period = { periodId: "period-2", spreadId: "spread-1", label: "FY2025", endDate: "2025-12-31", periodType: "Projected", sequence: 2 };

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
		const column = buildPeriodColumn(PROJECTED_PERIOD, INCOME_STATEMENT_TEMPLATE);
		const editable = column.editable as (params: { data: FinancialGridRowData }) => boolean;

		expect(editable({ data: findRow("NET_REVENUE") })).toBe(false);
		expect(editable({ data: findRow("DandA") })).toBe(true);
	});

	it("buildPeriodColumn's editable callback allows editing NET_REVENUE on a Historical period (same row, non-Projected period)", () => {
		const column = buildPeriodColumn(PERIOD, INCOME_STATEMENT_TEMPLATE);
		const editable = column.editable as (params: { data: FinancialGridRowData }) => boolean;

		expect(editable({ data: findRow("NET_REVENUE") })).toBe(true);
	});

	it("buildPeriodColumn's valueSetter rejects a direct write to a driven cell on a Projected period, leaving the draft store untouched", () => {
		const column = buildPeriodColumn(PROJECTED_PERIOD, INCOME_STATEMENT_TEMPLATE);
		const valueSetter = column.valueSetter as (params: { data: FinancialGridRowData; newValue: unknown }) => boolean;

		const accepted = valueSetter({ data: findRow("NET_REVENUE"), newValue: 999_999 });

		expect(accepted).toBe(false);
		expect(useDraftStore.getState().draftCount()).toBe(0);
	});

	it("buildPeriodColumn's cellClass marks a driven cell on a Projected period read-only", () => {
		const column = buildPeriodColumn(PROJECTED_PERIOD, INCOME_STATEMENT_TEMPLATE);
		const cellClass = column.cellClass as (params: { data: FinancialGridRowData }) => string[];

		const classes = cellClass({ data: findRow("NET_REVENUE") });
		expect(classes).toContain("spreadsheet-cell--readonly");
		expect(classes).toContain("financial-grid-cell--projected");
	});
});
