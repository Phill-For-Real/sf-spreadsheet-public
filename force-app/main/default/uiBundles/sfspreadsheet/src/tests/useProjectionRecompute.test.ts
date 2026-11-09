import { beforeEach, describe, expect, it } from "vitest";
import { renderHook } from "@testing-library/react";
import { useDraftStore } from "../editing/draftStore";
import { FINANCIAL_LINE_VALUE_OBJECT } from "../editing/financialSaveCoordinator";
import { useProjectionRecompute } from "../hooks/useProjectionRecompute";
import { INCOME_STATEMENT_TEMPLATE } from "../mocks/mockLineItemTemplates";
import type { ProjectionAssumptions, ProjectionAssumptionsByScenario } from "../editing/projectionEngine";
import type { Period } from "../types/financialSpread";

const FY2024: Period = { periodId: "p-2024", spreadId: "spread-1", label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1, scenario: "Base" as const };
const FY2025: Period = { periodId: "p-2025", spreadId: "spread-1", label: "FY2025", endDate: "2025-12-31", periodType: "Projected", sequence: 2, scenario: "Base" as const };
const FY2026: Period = { periodId: "p-2026", spreadId: "spread-1", label: "FY2026", endDate: "2026-12-31", periodType: "Projected", sequence: 3, scenario: "Base" as const };

function getCell(periodId: string, code: string) {
	return useDraftStore.getState().getCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: periodId, fieldApiName: code });
}

/** Every fixture period in this file is scenario "Base" — this wraps a plain ProjectionAssumptions under that one key, matching the real A12/NF-038 scenario-scoped call shape without changing any existing fixture/expectation below. */
function forBase(assumptions: ProjectionAssumptions): ProjectionAssumptionsByScenario {
	return { Base: assumptions };
}

/**
 * Seeds one period's actual baseline values in a single `loadRecords` call —
 * `loadRecords` replaces a record wholesale by key (see draftStore.ts), so
 * seeding the same period's fields across multiple separate calls would
 * silently drop everything but the last call's fields.
 */
function seedActuals(periodId: string, values: Record<string, number>) {
	useDraftStore.getState().loadRecords([
		{
			key: { objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: periodId },
			fields: Object.fromEntries(Object.entries(values).map(([code, value]) => [code, { value, displayValue: String(value) }])),
		},
	]);
}

describe("useProjectionRecompute", () => {
	beforeEach(() => {
		useDraftStore.setState({ records: new Map(), fieldMetadata: new Map(), drafts: new Map(), rowStatus: new Map(), undoStack: [], redoStack: [] });
		seedActuals(FY2024.periodId, { NET_REVENUE: 1_480_000, OPEX: 365_000 });
	});

	it("populates Revenue/COGS/OpEx for a Projected period as ordinary drafts, written via setCellValue (the same path a manual edit uses)", () => {
		const assumptions: ProjectionAssumptions = { revenueGrowthPercent: 10, cogsPercentOfRevenue: 60, opexGrowthPercent: 5 };

		renderHook(() => useProjectionRecompute([FY2024, FY2025], INCOME_STATEMENT_TEMPLATE, forBase(assumptions)));

		const revenueCell = getCell(FY2025.periodId, "NET_REVENUE");
		expect(revenueCell.value).toBeCloseTo(1_480_000 * 1.1, 2);
		expect(revenueCell.isDirty).toBe(true);

		const cogsCell = getCell(FY2025.periodId, "COGS");
		expect(cogsCell.value).toBeCloseTo(1_480_000 * 1.1 * 0.6, 2);

		const opexCell = getCell(FY2025.periodId, "OPEX");
		expect(opexCell.value).toBeCloseTo(365_000 * 1.05, 2);
	});

	it("recomputes live when the assumption changes — changing 5% to 7% updates the projected cell without any other state change", () => {
		const assumptionsAt5: ProjectionAssumptions = { revenueGrowthPercent: 5, cogsPercentOfRevenue: 60, opexGrowthPercent: 5 };
		const { rerender } = renderHook(
			({ assumptions }) => useProjectionRecompute([FY2024, FY2025], INCOME_STATEMENT_TEMPLATE, forBase(assumptions)),
			{ initialProps: { assumptions: assumptionsAt5 } },
		);

		expect(getCell(FY2025.periodId, "NET_REVENUE").value).toBeCloseTo(1_480_000 * 1.05, 2);

		const assumptionsAt7: ProjectionAssumptions = { ...assumptionsAt5, revenueGrowthPercent: 7 };
		rerender({ assumptions: assumptionsAt7 });

		expect(getCell(FY2025.periodId, "NET_REVENUE").value).toBeCloseTo(1_480_000 * 1.07, 2);
	});

	it("chains correctly across two consecutive Projected periods", () => {
		const assumptions: ProjectionAssumptions = { revenueGrowthPercent: 10, cogsPercentOfRevenue: 60, opexGrowthPercent: 5 };
		renderHook(() => useProjectionRecompute([FY2024, FY2025, FY2026], INCOME_STATEMENT_TEMPLATE, forBase(assumptions)));

		const fy2025Revenue = getCell(FY2025.periodId, "NET_REVENUE").value as number;
		const fy2026Revenue = getCell(FY2026.periodId, "NET_REVENUE").value as number;

		expect(fy2026Revenue).toBeCloseTo(fy2025Revenue * 1.1, 2);
		// Regression guard against skipping back to the last historical period.
		expect(fy2026Revenue).not.toBeCloseTo(1_480_000 * 1.1, 2);
	});

	it("does nothing when no period is Projected — no drafts are created", () => {
		const assumptions: ProjectionAssumptions = { revenueGrowthPercent: 10, cogsPercentOfRevenue: 60, opexGrowthPercent: 5 };
		renderHook(() => useProjectionRecompute([FY2024], INCOME_STATEMENT_TEMPLATE, forBase(assumptions)));

		expect(useDraftStore.getState().draftCount()).toBe(0);
	});

	it("leaves a Balance Sheet template's rows untouched — no NET_REVENUE/COGS/OPEX codes present, so nothing is computed", () => {
		const assumptions: ProjectionAssumptions = { revenueGrowthPercent: 10, cogsPercentOfRevenue: 60, opexGrowthPercent: 5 };
		const balanceSheetTemplate = [{ statementType: "BalanceSheet", code: "CASH", label: "Cash", sortOrder: 10, indentLevel: 1, rowType: "LineItem" as const, isCalculated: false, isEditable: true, formula: null }];

		renderHook(() => useProjectionRecompute([FY2024, FY2025], balanceSheetTemplate, forBase(assumptions)));

		expect(useDraftStore.getState().draftCount()).toBe(0);
	});
});
