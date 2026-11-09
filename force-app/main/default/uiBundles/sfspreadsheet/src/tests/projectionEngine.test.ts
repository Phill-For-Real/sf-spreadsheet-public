import { describe, expect, it } from "vitest";
import {
	computeAllProjectedValues,
	computeProjectedCogs,
	computeProjectedOpex,
	computeProjectedRevenue,
	getProjectionDriver,
	isProjectionDriven,
	roundCurrency,
	type ProjectionAssumptions,
	type ProjectionAssumptionsByScenario,
} from "../editing/projectionEngine";
import type { Period } from "../types/financialSpread";

const FY2023: Period = { periodId: "p-2023", spreadId: "spread-1", label: "FY2023", endDate: "2023-12-31", periodType: "Historical", sequence: 1, scenario: "Base" as const };
const FY2024: Period = { periodId: "p-2024", spreadId: "spread-1", label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 2, scenario: "Base" as const };
const FY2025: Period = { periodId: "p-2025", spreadId: "spread-1", label: "FY2025", endDate: "2025-12-31", periodType: "Projected", sequence: 3, scenario: "Base" as const };
const FY2026: Period = { periodId: "p-2026", spreadId: "spread-1", label: "FY2026", endDate: "2026-12-31", periodType: "Projected", sequence: 4, scenario: "Base" as const };
const FY2027: Period = { periodId: "p-2027", spreadId: "spread-1", label: "FY2027", endDate: "2027-12-31", periodType: "Projected", sequence: 5, scenario: "Base" as const };

const ALL_PERIODS = [FY2023, FY2024, FY2025, FY2026, FY2027];

const ACTUALS: Record<string, Record<string, number>> = {
	[FY2023.periodId]: { NET_REVENUE: 1_000_000, COGS: 600_000, OPEX: 200_000 },
	[FY2024.periodId]: { NET_REVENUE: 1_480_000, COGS: 810_000, OPEX: 365_000 },
};

function actualLookup(code: string) {
	return (periodId: string): number | null => ACTUALS[periodId]?.[code] ?? null;
}

const ASSUMPTIONS: ProjectionAssumptions = {
	revenueGrowthPercent: 10,
	cogsPercentOfRevenue: 60,
	opexGrowthPercent: 5,
};

// All fixture periods above are scenario "Base" — wrapping ASSUMPTIONS under
// that one key exercises the real call shape (A12/NF-038's scenario-scoped
// map) while keeping every existing fixture/expectation unchanged, since
// each `computeProjected*` call below resolves "Base" from this map and
// gets exactly the same ASSUMPTIONS object it always did.
const BASE_ASSUMPTIONS: ProjectionAssumptionsByScenario = { Base: ASSUMPTIONS };

function assumptionsFor(overrides: Partial<ProjectionAssumptions>): ProjectionAssumptionsByScenario {
	return { Base: { ...ASSUMPTIONS, ...overrides } };
}

describe("projectionEngine: getProjectionDriver / isProjectionDriven", () => {
	it("recognizes the three driven codes and nothing else", () => {
		expect(getProjectionDriver("NET_REVENUE")).toBe("revenue");
		expect(getProjectionDriver("COGS")).toBe("cogs");
		expect(getProjectionDriver("OPEX")).toBe("opex");
		expect(getProjectionDriver("DandA")).toBeUndefined();

		expect(isProjectionDriven("NET_REVENUE")).toBe(true);
		expect(isProjectionDriven("CASH")).toBe(false);
	});
});

describe("projectionEngine: computeProjectedRevenue", () => {
	it("returns the actual value unchanged for a non-Projected period", () => {
		const result = computeProjectedRevenue(FY2024, ALL_PERIODS, BASE_ASSUMPTIONS, actualLookup("NET_REVENUE"));
		expect(result).toBe(1_480_000);
	});

	it("Revenue(Projected) = Revenue(previous period) * (1 + growth%) for the first projected period", () => {
		const result = computeProjectedRevenue(FY2025, ALL_PERIODS, BASE_ASSUMPTIONS, actualLookup("NET_REVENUE"));
		expect(result).toBeCloseTo(1_480_000 * 1.1, 5);
	});

	it("chains across multiple consecutive projected periods — period 3 builds on period 2's PROJECTED value, not the last historical period", () => {
		const fy2025 = computeProjectedRevenue(FY2025, ALL_PERIODS, BASE_ASSUMPTIONS, actualLookup("NET_REVENUE"));
		const fy2026 = computeProjectedRevenue(FY2026, ALL_PERIODS, BASE_ASSUMPTIONS, actualLookup("NET_REVENUE"));
		const fy2027 = computeProjectedRevenue(FY2027, ALL_PERIODS, BASE_ASSUMPTIONS, actualLookup("NET_REVENUE"));

		expect(fy2025).not.toBeNull();
		expect(fy2026).toBeCloseTo((fy2025 as number) * 1.1, 5);
		expect(fy2027).toBeCloseTo((fy2026 as number) * 1.1, 5);

		// Regression guard: fy2027 must NOT equal a naive "skip back to FY2024" computation.
		const wrongSkipBack = 1_480_000 * 1.1;
		expect(fy2027).not.toBeCloseTo(wrongSkipBack, 5);
	});

	it("returns null when the revenue growth assumption is not set", () => {
		const result = computeProjectedRevenue(FY2025, ALL_PERIODS, assumptionsFor({ revenueGrowthPercent: null }), actualLookup("NET_REVENUE"));
		expect(result).toBeNull();
	});

	it("returns null for the first period in the list even if marked Projected (no previous period to chain from)", () => {
		const firstProjected: Period = { ...FY2023, periodType: "Projected" };
		const result = computeProjectedRevenue(firstProjected, [firstProjected, FY2024], BASE_ASSUMPTIONS, actualLookup("NET_REVENUE"));
		expect(result).toBeNull();
	});
});

describe("projectionEngine: computeProjectedOpex", () => {
	it("OpEx(Projected) = OpEx(previous period) * (1 + growth%), chained independently of Revenue", () => {
		const fy2025 = computeProjectedOpex(FY2025, ALL_PERIODS, BASE_ASSUMPTIONS, actualLookup("OPEX"));
		const fy2026 = computeProjectedOpex(FY2026, ALL_PERIODS, BASE_ASSUMPTIONS, actualLookup("OPEX"));

		expect(fy2025).toBeCloseTo(365_000 * 1.05, 5);
		expect(fy2026).toBeCloseTo((fy2025 as number) * 1.05, 5);
	});

	it("returns null when the OpEx growth assumption is not set", () => {
		const result = computeProjectedOpex(FY2025, ALL_PERIODS, assumptionsFor({ opexGrowthPercent: null }), actualLookup("OPEX"));
		expect(result).toBeNull();
	});
});

describe("projectionEngine: computeProjectedCogs", () => {
	it("COGS(Projected) = Revenue(SAME period) * cogsPct, not chained off the previous period's COGS", () => {
		const projectedRevenueFy2025 = computeProjectedRevenue(FY2025, ALL_PERIODS, BASE_ASSUMPTIONS, actualLookup("NET_REVENUE")) as number;
		const cogsFy2025 = computeProjectedCogs(FY2025, ALL_PERIODS, BASE_ASSUMPTIONS, actualLookup("NET_REVENUE"));

		expect(cogsFy2025).toBeCloseTo(projectedRevenueFy2025 * 0.6, 5);
	});

	it("returns null for a non-Projected period — COGS is only ever derived for Projected periods", () => {
		const result = computeProjectedCogs(FY2024, ALL_PERIODS, BASE_ASSUMPTIONS, actualLookup("NET_REVENUE"));
		expect(result).toBeNull();
	});

	it("returns null when the COGS % assumption is not set", () => {
		const result = computeProjectedCogs(FY2025, ALL_PERIODS, assumptionsFor({ cogsPercentOfRevenue: null }), actualLookup("NET_REVENUE"));
		expect(result).toBeNull();
	});
});

describe("projectionEngine: roundCurrency", () => {
	it("rounds to currency precision (2 decimal places)", () => {
		expect(roundCurrency(1234.5678)).toBe(1234.57);
		expect(roundCurrency(1234.001)).toBe(1234);
	});
});

describe("projectionEngine: computeAllProjectedValues", () => {
	function getActualValue(periodId: string, code: string): number | null {
		return ACTUALS[periodId]?.[code] ?? null;
	}

	it("computes Revenue/COGS/OpEx for every Projected period when all three driver codes are present in the template", () => {
		const driverCodes = new Set(["NET_REVENUE", "COGS", "OPEX", "DandA"]);
		const results = computeAllProjectedValues(ALL_PERIODS, driverCodes, BASE_ASSUMPTIONS, getActualValue);

		const byPeriodAndCode = new Map(results.map((r) => [`${r.periodId}:${r.lineItemCode}`, r.value]));

		expect(byPeriodAndCode.get(`${FY2025.periodId}:NET_REVENUE`)).toBeCloseTo(1_480_000 * 1.1, 2);
		expect(byPeriodAndCode.get(`${FY2025.periodId}:OPEX`)).toBeCloseTo(365_000 * 1.05, 2);
		expect(byPeriodAndCode.get(`${FY2025.periodId}:COGS`)).toBeCloseTo((1_480_000 * 1.1) * 0.6, 2);

		// Only Projected periods get entries — Historical periods are never touched.
		expect(results.some((r) => r.periodId === FY2023.periodId)).toBe(false);
		expect(results.some((r) => r.periodId === FY2024.periodId)).toBe(false);
	});

	it("skips a driver code entirely when it isn't present in the statement template (e.g. a Balance Sheet grid with no NET_REVENUE/COGS/OPEX rows)", () => {
		const balanceSheetCodes = new Set(["CASH", "AR", "AP"]);
		const results = computeAllProjectedValues(ALL_PERIODS, balanceSheetCodes, BASE_ASSUMPTIONS, getActualValue);
		expect(results).toEqual([]);
	});

	it("is independent of iteration/call order — recomputing from scratch always yields the same chained result", () => {
		const driverCodes = new Set(["NET_REVENUE", "COGS", "OPEX"]);
		const firstPass = computeAllProjectedValues(ALL_PERIODS, driverCodes, BASE_ASSUMPTIONS, getActualValue);
		const reversed = [...ALL_PERIODS].reverse();
		const secondPass = computeAllProjectedValues(reversed, driverCodes, BASE_ASSUMPTIONS, getActualValue);

		expect(secondPass).toEqual(firstPass);
	});

	it("documents that the caller MUST pre-filter periods to one scenario — mixing scenarios in the input corrupts the sequence-order 'previous period' chain (regression: FinancialStatementWorkbench.tsx originally passed the full unfiltered, multi-scenario `periods` into useProjectionRecompute instead of the scenario-filtered list)", () => {
		const baseHistorical: Period = { periodId: "base-h", spreadId: "s1", label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1, scenario: "Base" };
		const baseProjected: Period = { periodId: "base-p", spreadId: "s1", label: "FY2025", endDate: "2025-12-31", periodType: "Projected", sequence: 2, scenario: "Base" };
		// A cloned Downside scenario carries the SAME sequence numbers as Base (cloneScenario copies
		// Sequence__c verbatim), by design — each scenario's own periods are 1..N independently.
		const downHistorical: Period = { periodId: "down-h", spreadId: "s1", label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1, scenario: "Downside" };
		const downProjected: Period = { periodId: "down-p", spreadId: "s1", label: "FY2025", endDate: "2025-12-31", periodType: "Projected", sequence: 2, scenario: "Downside" };

		const actuals: Record<string, number> = { "base-h": 1_000_000, "down-h": 850_000 };
		const getActual = (periodId: string) => actuals[periodId] ?? null;
		// Same growth % for both scenarios here deliberately — this test is about
		// the PERIOD-sequence cross-contamination bug, not about per-scenario
		// assumption differences (that is ASSUMPTIONS_DIFFER_BY_SCENARIO below).
		const sameAssumptionsBothScenarios: ProjectionAssumptionsByScenario = {
			Base: { revenueGrowthPercent: 10, cogsPercentOfRevenue: null, opexGrowthPercent: null },
			Downside: { revenueGrowthPercent: 10, cogsPercentOfRevenue: null, opexGrowthPercent: null },
		};
		const driverCodes = new Set(["NET_REVENUE"]);

		// Each scenario's own periods, evaluated independently, chain correctly:
		const baseOnly = computeAllProjectedValues([baseHistorical, baseProjected], driverCodes, sameAssumptionsBothScenarios, getActual);
		const downOnly = computeAllProjectedValues([downHistorical, downProjected], driverCodes, sameAssumptionsBothScenarios, getActual);
		expect(baseOnly.find((r) => r.periodId === "base-p")?.value).toBe(1_100_000); // 1,000,000 * 1.10
		expect(downOnly.find((r) => r.periodId === "down-p")?.value).toBe(935_000); // 850,000 * 1.10

		// The SAME periods, passed in together unfiltered, cross-contaminate: "previous period" is
		// found by array index after sorting by sequence alone, so a Base and a Downside period
		// sharing a sequence number end up adjacent, and each one's projection chains off whichever
		// period landed immediately before it in that mixed array — not its own scenario's actual.
		const mixed = computeAllProjectedValues([baseHistorical, baseProjected, downHistorical, downProjected], driverCodes, sameAssumptionsBothScenarios, getActual);
		const basePInMixed = mixed.find((r) => r.periodId === "base-p")?.value;
		const downPInMixed = mixed.find((r) => r.periodId === "down-p")?.value;
		expect(basePInMixed).not.toBe(1_100_000);
		expect(downPInMixed).not.toBe(935_000);
	});

	it("A12/NF-038: Base and Stress resolve DIFFERENT assumption sets from the SAME assumptionsByScenario map — the ScenarioAssumptionSet fix (each scenario's own periods still pre-filtered per the established caller contract above, not re-litigating that separate concern)", () => {
		const baseHistorical: Period = { periodId: "base-h2", spreadId: "s2", label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1, scenario: "Base" };
		const baseProjected: Period = { periodId: "base-p2", spreadId: "s2", label: "FY2025", endDate: "2025-12-31", periodType: "Projected", sequence: 2, scenario: "Base" };
		const stressHistorical: Period = { periodId: "stress-h2", spreadId: "s2", label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1, scenario: "Stress" };
		const stressProjected: Period = { periodId: "stress-p2", spreadId: "s2", label: "FY2025", endDate: "2025-12-31", periodType: "Projected", sequence: 2, scenario: "Stress" };

		const actuals: Record<string, number> = { "base-h2": 1_000_000, "stress-h2": 1_000_000 };
		const getActual = (periodId: string) => actuals[periodId] ?? null;
		const driverCodes = new Set(["NET_REVENUE"]);

		// Different growth assumptions PER SCENARIO on the same spread — the real gap this fix closes.
		// Passed as ONE map to both calls below, proving a single assumptionsByScenario value correctly
		// yields different results depending on which scenario's periods it's evaluated against.
		const assumptionsDifferByScenario: ProjectionAssumptionsByScenario = {
			Base: { revenueGrowthPercent: 10, cogsPercentOfRevenue: null, opexGrowthPercent: null },
			Stress: { revenueGrowthPercent: -15, cogsPercentOfRevenue: null, opexGrowthPercent: null },
		};

		// Each scenario's own periods only — same pre-filter-by-scenario contract the test above already
		// establishes (period-sequence cross-contamination is a separate, already-documented concern).
		const baseResults = computeAllProjectedValues([baseHistorical, baseProjected], driverCodes, assumptionsDifferByScenario, getActual);
		const stressResults = computeAllProjectedValues([stressHistorical, stressProjected], driverCodes, assumptionsDifferByScenario, getActual);

		expect(baseResults.find((r) => r.periodId === "base-p2")?.value).toBe(1_100_000); // 1,000,000 * 1.10
		expect(stressResults.find((r) => r.periodId === "stress-p2")?.value).toBe(850_000); // 1,000,000 * 0.85 — NOT 1,100,000, proving Stress did not borrow Base's growth rate

		// A scenario with NO assumptions entry at all resolves to null (incomplete), never silently
		// borrowing another scenario's numbers (e.g. falling back to Base).
		const upsideProjected: Period = { periodId: "upside-p2", spreadId: "s2", label: "FY2025", endDate: "2025-12-31", periodType: "Projected", sequence: 2, scenario: "Upside" };
		const upsideHistorical: Period = { periodId: "upside-h2", spreadId: "s2", label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1, scenario: "Upside" };
		const resultsWithMissingUpside = computeAllProjectedValues(
			[upsideHistorical, upsideProjected],
			driverCodes,
			assumptionsDifferByScenario, // has no "Upside" key at all
			getActual,
		);
		expect(resultsWithMissingUpside.find((r) => r.periodId === "upside-p2")?.value).toBeNull();
	});
});
