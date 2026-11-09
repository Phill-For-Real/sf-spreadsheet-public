import { beforeEach, describe, expect, it } from "vitest";
import { useDraftStore } from "../editing/draftStore";
import { computeScenarioMetrics } from "../components/financialSpreads/ScenarioComparison";
import { FINANCIAL_LINE_VALUE_OBJECT } from "../editing/financialSaveCoordinator";
import { BALANCE_SHEET_TEMPLATE, INCOME_STATEMENT_TEMPLATE, KEY_RATIOS_TEMPLATE } from "../mocks/mockLineItemTemplates";
import type { Period } from "../types/financialSpread";
import type { TemplatesByStatementType } from "../components/FinancialStatementGrid/financialGridColumnBuilder";

const BASE_PERIOD: Period = {
	periodId: "base-period-1",
	spreadId: "spread-1",
	label: "FY2024",
	endDate: "2024-12-31",
	periodType: "Historical",
	sequence: 1,
	scenario: "Base",
};

const DOWNSIDE_PERIOD: Period = {
	periodId: "downside-period-1",
	spreadId: "spread-1",
	label: "FY2024",
	endDate: "2024-12-31",
	periodType: "Historical",
	sequence: 1,
	scenario: "Downside",
};

function seedCellForPeriod(period: Period, code: string, value: number) {
	useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: period.periodId, fieldApiName: code }, value);
}

describe("ScenarioComparison: Scenario-specific ratio computation", () => {
	const templatesByStatementType: TemplatesByStatementType = {
		IncomeStatement: INCOME_STATEMENT_TEMPLATE,
		BalanceSheet: BALANCE_SHEET_TEMPLATE,
		KeyRatios: KEY_RATIOS_TEMPLATE,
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

	it("computes DSCR and Current Ratio independently for Base and Downside scenarios with different values", () => {
		// DSCR = (IS.NET_INCOME + IS.DandA) / BS.DEBT_SERVICE (FS-01 fix: a real period
		// debt-service figure, not a debt balance)
		// NET_INCOME = GROSS_PROFIT - OPEX - DandA
		// GROSS_PROFIT = NET_REVENUE - COGS
		// Current Ratio = BS.CURRENT_ASSETS / BS.CURRENT_LIABILITIES (FS-02 fix: complete
		// current-asset/current-liability subtotals, not an AP-only proxy)

		// Seed Base scenario Income Statement
		seedCellForPeriod(BASE_PERIOD, "NET_REVENUE", 2_000_000);
		seedCellForPeriod(BASE_PERIOD, "COGS", 800_000); // GROSS_PROFIT = 1,200,000
		seedCellForPeriod(BASE_PERIOD, "OPEX", 400_000);
		seedCellForPeriod(BASE_PERIOD, "DandA", 200_000); // NET_INCOME = 1,200,000 - 400,000 - 200,000 = 600,000
		// DSCR = (600,000 + 200,000) / 1,000,000 = 0.8x

		// Seed Base scenario Balance Sheet
		seedCellForPeriod(BASE_PERIOD, "CASH_INTEREST", 700_000);
		seedCellForPeriod(BASE_PERIOD, "SCHEDULED_PRINCIPAL", 300_000); // DEBT_SERVICE = 1,000,000
		seedCellForPeriod(BASE_PERIOD, "CASH", 300_000);
		seedCellForPeriod(BASE_PERIOD, "AR", 250_000);
		seedCellForPeriod(BASE_PERIOD, "INVENTORY", 200_000);
		seedCellForPeriod(BASE_PERIOD, "AP", 300_000); // CURRENT_LIABILITIES = 300,000 (only AP seeded; other components default to 0)
		// Current Ratio = (300,000 + 250,000 + 200,000) / 300,000 = 2.5x

		// Seed Downside scenario Income Statement with DIFFERENT values
		seedCellForPeriod(DOWNSIDE_PERIOD, "NET_REVENUE", 1_500_000);
		seedCellForPeriod(DOWNSIDE_PERIOD, "COGS", 750_000); // GROSS_PROFIT = 750,000
		seedCellForPeriod(DOWNSIDE_PERIOD, "OPEX", 400_000);
		seedCellForPeriod(DOWNSIDE_PERIOD, "DandA", 200_000); // NET_INCOME = 750,000 - 400,000 - 200,000 = 150,000
		// DSCR = (150,000 + 200,000) / 1,000,000 = 0.35x

		// Seed Downside scenario Balance Sheet with DIFFERENT values
		seedCellForPeriod(DOWNSIDE_PERIOD, "CASH_INTEREST", 700_000);
		seedCellForPeriod(DOWNSIDE_PERIOD, "SCHEDULED_PRINCIPAL", 300_000); // DEBT_SERVICE = 1,000,000
		seedCellForPeriod(DOWNSIDE_PERIOD, "CASH", 100_000);
		seedCellForPeriod(DOWNSIDE_PERIOD, "AR", 150_000);
		seedCellForPeriod(DOWNSIDE_PERIOD, "INVENTORY", 100_000);
		seedCellForPeriod(DOWNSIDE_PERIOD, "AP", 300_000);
		// Current Ratio = (100,000 + 150,000 + 100,000) / 300,000 = 1.17x

		// Compute metrics for each scenario
		const baseMetrics = computeScenarioMetrics(BASE_PERIOD, [BASE_PERIOD], templatesByStatementType);
		const downsideMetrics = computeScenarioMetrics(DOWNSIDE_PERIOD, [DOWNSIDE_PERIOD], templatesByStatementType);

		// Base: DSCR = 0.8x, Current Ratio = 2.5x
		expect(baseMetrics.dscr).toBeCloseTo(0.8, 1);
		expect(baseMetrics.currentRatio).toBeCloseTo(2.5, 1);

		// Downside: DSCR = 0.35x, Current Ratio = 1.17x
		expect(downsideMetrics.dscr).toBeCloseTo(0.35, 1);
		expect(downsideMetrics.currentRatio).toBeCloseTo(1.17, 1);

		// Confirm they're different (not identical copies)
		expect(baseMetrics.dscr).not.toBe(downsideMetrics.dscr);
		expect(baseMetrics.currentRatio).not.toBe(downsideMetrics.currentRatio);
	});

	it("returns null for missing balance sheet values when computing Current Ratio", () => {
		// Seed Income Statement for DSCR computation
		seedCellForPeriod(BASE_PERIOD, "NET_REVENUE", 2_000_000);
		seedCellForPeriod(BASE_PERIOD, "COGS", 800_000);
		seedCellForPeriod(BASE_PERIOD, "OPEX", 400_000);
		seedCellForPeriod(BASE_PERIOD, "DandA", 200_000);

		// Seed only period debt service for DSCR
		seedCellForPeriod(BASE_PERIOD, "CASH_INTEREST", 700_000);
		seedCellForPeriod(BASE_PERIOD, "SCHEDULED_PRINCIPAL", 300_000); // DEBT_SERVICE = 1,000,000

		// Intentionally NOT seeding CASH, AR, INVENTORY, or any CURRENT_LIABILITIES
		// component for Current Ratio — every contributing code defaults to 0,
		// so the denominator (CURRENT_LIABILITIES) is exactly 0.

		const metrics = computeScenarioMetrics(BASE_PERIOD, [BASE_PERIOD], templatesByStatementType);

		// DSCR should compute fine: (600,000 + 200,000) / 1,000,000 = 0.8x
		expect(metrics.dscr).toBeCloseTo(0.8, 1);
		// Current Ratio should be null (zero denominator, safe division)
		expect(metrics.currentRatio).toBeNull();
	});

	it("handles safe-division-by-zero gracefully (e.g., zero debt service)", () => {
		// Seed Income Statement for DSCR computation
		seedCellForPeriod(BASE_PERIOD, "NET_REVENUE", 2_000_000);
		seedCellForPeriod(BASE_PERIOD, "COGS", 800_000);
		seedCellForPeriod(BASE_PERIOD, "OPEX", 400_000);
		seedCellForPeriod(BASE_PERIOD, "DandA", 200_000);

		// Seed zero period debt service to trigger division-by-zero guard in DSCR
		seedCellForPeriod(BASE_PERIOD, "CASH_INTEREST", 0);
		seedCellForPeriod(BASE_PERIOD, "SCHEDULED_PRINCIPAL", 0);

		// Seed Balance Sheet for Current Ratio
		seedCellForPeriod(BASE_PERIOD, "CASH", 300_000);
		seedCellForPeriod(BASE_PERIOD, "AR", 250_000);
		seedCellForPeriod(BASE_PERIOD, "INVENTORY", 200_000);
		seedCellForPeriod(BASE_PERIOD, "AP", 300_000);

		const metrics = computeScenarioMetrics(BASE_PERIOD, [BASE_PERIOD], templatesByStatementType);

		// DSCR formula evaluator should return null for division by zero
		expect(metrics.dscr).toBeNull();
		// Current Ratio should compute fine: (300,000 + 250,000 + 200,000) / 300,000 = 2.5x
		expect(metrics.currentRatio).toBeCloseTo(2.5, 1);
	});

	it("returns null dscr/currentRatio when Key Ratios isn't part of this spread's loaded templates", () => {
		const templatesWithoutKeyRatios: TemplatesByStatementType = {
			IncomeStatement: INCOME_STATEMENT_TEMPLATE,
			BalanceSheet: BALANCE_SHEET_TEMPLATE,
		};

		const metrics = computeScenarioMetrics(BASE_PERIOD, [BASE_PERIOD], templatesWithoutKeyRatios);

		expect(metrics.dscr).toBeNull();
		expect(metrics.currentRatio).toBeNull();
	});
});
