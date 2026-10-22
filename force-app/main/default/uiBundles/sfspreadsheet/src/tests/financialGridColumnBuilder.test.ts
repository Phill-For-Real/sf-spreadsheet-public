import { beforeEach, describe, expect, it } from "vitest";
import { useDraftStore } from "../editing/draftStore";
import {
	buildFinancialColumnDefs,
	computeVariance,
	evaluateRowForPeriod,
	type FinancialGridRowData,
} from "../components/FinancialStatementGrid/financialGridColumnBuilder";
import { FINANCIAL_LINE_VALUE_OBJECT } from "../editing/financialSaveCoordinator";
import { INCOME_STATEMENT_TEMPLATE, PERSONAL_FINANCIAL_STATEMENT_TEMPLATE } from "../mocks/mockLineItemTemplates";
import type { Period } from "../types/financialSpread";

const PERIOD: Period = { periodId: "period-1", spreadId: "spread-1", label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1 };
const PRIOR_PERIOD: Period = { periodId: "period-0", spreadId: "spread-1", label: "FY2023", endDate: "2023-12-31", periodType: "Historical", sequence: 0 };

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
	const THIRD_PERIOD: Period = { periodId: "period-2", spreadId: "spread-1", label: "FY2025", endDate: "2025-12-31", periodType: "Projected", sequence: 2 };

	it("inserts exactly one variance column between each pair of sequence-adjacent periods, and none before the first period", () => {
		const columnDefs = buildFinancialColumnDefs([PERIOD, PRIOR_PERIOD, THIRD_PERIOD], INCOME_STATEMENT_TEMPLATE);

		// Expect: label, PRIOR_PERIOD, variance(PRIOR->PERIOD), PERIOD, variance(PERIOD->THIRD), THIRD_PERIOD
		const colIds = columnDefs.map((c) => c.colId);
		expect(colIds).toEqual(["__lineItemLabel", PRIOR_PERIOD.periodId, expect.stringContaining("__variance_"), PERIOD.periodId, expect.stringContaining("__variance_"), THIRD_PERIOD.periodId]);
	});

	it("builds variance columns that are non-editable and carry no valueSetter, so AG Grid can never create a draft from them", () => {
		const columnDefs = buildFinancialColumnDefs([PRIOR_PERIOD, PERIOD], INCOME_STATEMENT_TEMPLATE);
		const varianceCol = columnDefs.find((c) => typeof c.colId === "string" && c.colId.startsWith("__variance_"));

		expect(varianceCol).toBeDefined();
		expect(varianceCol?.editable).toBe(false);
		expect(varianceCol?.valueSetter).toBeUndefined();
	});
});
