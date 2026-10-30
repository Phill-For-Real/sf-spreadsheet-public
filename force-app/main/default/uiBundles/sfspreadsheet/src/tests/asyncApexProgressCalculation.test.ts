import { describe, it, expect } from "vitest";
import { computeProgressPercent } from "../features/asyncApexCommandCenter/progressCalculation";

describe("computeProgressPercent", () => {
	it("computes the correct percentage for valid inputs", () => {
		expect(computeProgressPercent(50, 100)).toBe(50);
		expect(computeProgressPercent(25, 100)).toBe(25);
		expect(computeProgressPercent(1, 10)).toBe(10);
	});

	it("returns 0 when processed is 0", () => {
		expect(computeProgressPercent(0, 100)).toBe(0);
	});

	it("returns 100 when processed equals total", () => {
		expect(computeProgressPercent(100, 100)).toBe(100);
	});

	it("returns null when total is null", () => {
		expect(computeProgressPercent(50, null)).toBeNull();
	});

	it("returns null when total is undefined", () => {
		expect(computeProgressPercent(50, undefined)).toBeNull();
	});

	it("returns null when processed is null", () => {
		expect(computeProgressPercent(null, 100)).toBeNull();
	});

	it("returns null when processed is undefined", () => {
		expect(computeProgressPercent(undefined, 100)).toBeNull();
	});

	it("returns null when total is 0 (division by zero guard)", () => {
		expect(computeProgressPercent(50, 0)).toBeNull();
	});

	it("clamps to 100 if somehow processed exceeds total", () => {
		expect(computeProgressPercent(150, 100)).toBe(100);
	});

	it("handles fractional percentages correctly", () => {
		const result = computeProgressPercent(1, 3);
		expect(result).toBeCloseTo(33.33, 1);
	});
});
