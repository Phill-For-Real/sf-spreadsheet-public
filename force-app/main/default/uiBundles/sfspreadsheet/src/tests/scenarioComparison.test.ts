import { beforeEach, describe, expect, it } from "vitest";
import { useDraftStore } from "../editing/draftStore";
import { FINANCIAL_LINE_VALUE_OBJECT } from "../editing/financialSaveCoordinator";
import { computeScenarioRatios } from "../components/financialSpreads/ScenarioComparison";
import { BALANCE_SHEET_TEMPLATE, INCOME_STATEMENT_TEMPLATE } from "../mocks/mockLineItemTemplates";
import type { Period } from "../types/financialSpread";
import type { TemplatesByStatementType } from "../components/FinancialStatementGrid/financialGridColumnBuilder";

const TEMPLATES: TemplatesByStatementType = {
	IncomeStatement: INCOME_STATEMENT_TEMPLATE,
	BalanceSheet: BALANCE_SHEET_TEMPLATE,
};

function seedCellForPeriod(period: Period, code: string, value: number) {
	useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: period.periodId, fieldApiName: code }, value);
}

describe("ScenarioComparison: computeScenarioRatios", () => {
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

	it("computes DSCR/Current Ratio independently for Base vs. a Downside scenario sharing the same period label — each resolves from its OWN period's values, never the other scenario's", () => {
		const basePeriod: Period = { periodId: "base-p1", spreadId: "s1", label: "FY2025", endDate: "2025-12-31", periodType: "Historical", sequence: 1, scenario: "Base" };
		const downsidePeriod: Period = { periodId: "down-p1", spreadId: "s1", label: "FY2025", endDate: "2025-12-31", periodType: "Historical", sequence: 1, scenario: "Downside" };

		// Base: healthy figures
		seedCellForPeriod(basePeriod, "NET_REVENUE", 1_100_000);
		seedCellForPeriod(basePeriod, "COGS", 650_000);
		seedCellForPeriod(basePeriod, "OPEX", 210_000);
		seedCellForPeriod(basePeriod, "DandA", 50_000);
		seedCellForPeriod(basePeriod, "LT_DEBT", 950_000);
		seedCellForPeriod(basePeriod, "CASH", 575_000);
		seedCellForPeriod(basePeriod, "AR", 250_000);
		seedCellForPeriod(basePeriod, "INVENTORY", 180_000);
		seedCellForPeriod(basePeriod, "AP", 180_000);

		// Downside: a 15% revenue decline, same balance sheet otherwise
		seedCellForPeriod(downsidePeriod, "NET_REVENUE", 935_000);
		seedCellForPeriod(downsidePeriod, "COGS", 650_000);
		seedCellForPeriod(downsidePeriod, "OPEX", 210_000);
		seedCellForPeriod(downsidePeriod, "DandA", 50_000);
		seedCellForPeriod(downsidePeriod, "LT_DEBT", 950_000);
		seedCellForPeriod(downsidePeriod, "CASH", 575_000);
		seedCellForPeriod(downsidePeriod, "AR", 250_000);
		seedCellForPeriod(downsidePeriod, "INVENTORY", 180_000);
		seedCellForPeriod(downsidePeriod, "AP", 180_000);

		const baseResult = computeScenarioRatios(basePeriod, [basePeriod], TEMPLATES);
		const downsideResult = computeScenarioRatios(downsidePeriod, [downsidePeriod], TEMPLATES);

		// Base: Net Income = (1,100,000-650,000) - 210,000 - 50,000 = 190,000; DSCR = (190,000+50,000)/950,000 ≈ 0.2526
		expect(baseResult.dscr).toBeCloseTo(0.2526, 3);
		// Downside: Net Income = (935,000-650,000) - 210,000 - 50,000 = 25,000; DSCR = (25,000+50,000)/950,000 ≈ 0.0789
		expect(downsideResult.dscr).toBeCloseTo(0.0789, 3);

		// Current Ratio is identical for both (same Balance Sheet inputs): (575,000+250,000+180,000)/180,000 = 5.5833
		expect(baseResult.currentRatio).toBeCloseTo(5.5833, 3);
		expect(downsideResult.currentRatio).toBeCloseTo(5.5833, 3);

		// Critically: the two scenarios' DSCR must differ, proving each was computed from its OWN period's
		// Net Income, not accidentally cross-contaminated with the other scenario's figures.
		expect(baseResult.dscr).not.toBeCloseTo(downsideResult.dscr!, 2);
	});

	it("returns null (not 0 or NaN) for a ratio that can't resolve — e.g. Current Ratio with no Balance Sheet values entered", () => {
		const period: Period = { periodId: "p1", spreadId: "s1", label: "FY2025", endDate: "2025-12-31", periodType: "Historical", sequence: 1, scenario: "Base" };
		seedCellForPeriod(period, "NET_REVENUE", 1_000_000);
		seedCellForPeriod(period, "COGS", 600_000);
		seedCellForPeriod(period, "OPEX", 200_000);
		seedCellForPeriod(period, "DandA", 50_000);
		seedCellForPeriod(period, "LT_DEBT", 1_000_000);
		// No AP entered at all -> Current Ratio's denominator (BS.AP) resolves to 0 -> safe-division returns null.

		const result = computeScenarioRatios(period, [period], TEMPLATES);
		expect(result.currentRatio).toBeNull();
	});
});
