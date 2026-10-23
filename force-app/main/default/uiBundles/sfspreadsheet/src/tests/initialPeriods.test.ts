import { describe, expect, it } from "vitest";
import { buildInitialPeriodInputs } from "../features/financialSpreads/initialPeriods";

describe("buildInitialPeriodInputs", () => {
	it("returns 3 periods: the current calendar year and the 2 prior years, oldest first", () => {
		const periods = buildInitialPeriodInputs(new Date(2026, 5, 15));

		expect(periods).toHaveLength(3);
		expect(periods.map((p) => p.label)).toEqual(["FY2024", "FY2025", "FY2026"]);
		expect(periods.map((p) => p.endDate)).toEqual(["2024-12-31", "2025-12-31", "2026-12-31"]);
		expect(periods.map((p) => p.sequence)).toEqual([1, 2, 3]);
	});

	it("marks every auto-created period as Historical", () => {
		const periods = buildInitialPeriodInputs(new Date(2026, 0, 1));
		expect(periods.every((p) => p.periodType === "Historical")).toBe(true);
	});
});
