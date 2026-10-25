import { describe, expect, it } from "vitest";
import { buildInitialPeriodInputs } from "../features/financialSpreads/initialPeriods";

describe("buildInitialPeriodInputs", () => {
	it("returns 3 periods: the current calendar year and the 2 prior years, oldest first, when yearCount is 3", () => {
		const periods = buildInitialPeriodInputs(3, new Date(2026, 5, 15));

		expect(periods).toHaveLength(3);
		expect(periods.map((p) => p.label)).toEqual(["FY2024", "FY2025", "FY2026"]);
		expect(periods.map((p) => p.endDate)).toEqual(["2024-12-31", "2025-12-31", "2026-12-31"]);
		expect(periods.map((p) => p.sequence)).toEqual([1, 2, 3]);
	});

	it("marks every auto-created period as Historical", () => {
		const periods = buildInitialPeriodInputs(3, new Date(2026, 0, 1));
		expect(periods.every((p) => p.periodType === "Historical")).toBe(true);
	});

	it("returns a single period ending at the current year when yearCount is 1", () => {
		const periods = buildInitialPeriodInputs(1, new Date(2026, 5, 15));
		expect(periods).toHaveLength(1);
		expect(periods.map((p) => p.label)).toEqual(["FY2026"]);
		expect(periods.map((p) => p.sequence)).toEqual([1]);
	});

	it("returns 5 consecutive years ending at the current year when yearCount is 5", () => {
		const periods = buildInitialPeriodInputs(5, new Date(2026, 5, 15));
		expect(periods.map((p) => p.label)).toEqual(["FY2022", "FY2023", "FY2024", "FY2025", "FY2026"]);
		expect(periods.map((p) => p.sequence)).toEqual([1, 2, 3, 4, 5]);
	});
});
