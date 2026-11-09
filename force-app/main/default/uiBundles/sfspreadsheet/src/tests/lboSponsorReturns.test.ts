import { describe, expect, it } from "vitest";
import {
	applyDistributionWaterfall,
	calculateDatedIrr,
	calculateMoic,
	calculateSponsorProceeds,
	calculateTwoPointAnnualizedReturn,
} from "../editing/lboSponsorReturns";

describe("calculateSponsorProceeds — FS-23's literal acceptance gate", () => {
	it("a 60%-owned sponsor does NOT receive 100% of residual equity", () => {
		const proceeds = calculateSponsorProceeds(1000, 0, 0.6);
		expect(proceeds).toBe(600);
		expect(proceeds).not.toBe(1000);
	});

	it("deducts exit transaction costs before splitting by ownership", () => {
		const proceeds = calculateSponsorProceeds(1000, 100, 0.6);
		expect(proceeds).toBe(540); // (1000-100)*0.6
	});

	it("100% ownership (today's implicit old default) still works as a special case, not broken by the fix", () => {
		expect(calculateSponsorProceeds(1000, 0, 1.0)).toBe(1000);
	});
});

describe("calculateMoic — FL-104's acceptance gate", () => {
	it("computes entry/exit MOIC with exactly two flows", () => {
		const moic = calculateMoic([
			{ date: "2020-01-01", amount: -100 },
			{ date: "2025-01-01", amount: 200 },
		]);
		expect(moic).toBe(2);
	});

	it("an interim distribution changes total-return MOIC and is not omitted", () => {
		const withoutInterim = calculateMoic([
			{ date: "2020-01-01", amount: -100 },
			{ date: "2025-01-01", amount: 150 },
		]);
		const withInterim = calculateMoic([
			{ date: "2020-01-01", amount: -100 },
			{ date: "2022-01-01", amount: 50 }, // interim distribution
			{ date: "2025-01-01", amount: 150 },
		]);
		expect(withoutInterim).toBe(1.5);
		expect(withInterim).toBe(2.0); // (50+150)/100, not just exit/entry
		expect(withInterim).not.toBe(withoutInterim);
	});

	it("multiple contributions sum correctly as total paid-in capital", () => {
		const moic = calculateMoic([
			{ date: "2020-01-01", amount: -100 },
			{ date: "2021-01-01", amount: -50 }, // a later capital call
			{ date: "2025-01-01", amount: 300 },
		]);
		expect(moic).toBe(2); // 300 / 150
	});

	it("returns null (not a fabricated number) when there is no paid-in capital", () => {
		expect(calculateMoic([{ date: "2020-01-01", amount: 100 }])).toBeNull();
	});
});

describe("calculateDatedIrr — FS-09's dated-cash-flow mode", () => {
	it("matches the documented AT-020 fixture: 2.0x over one year is 100%", () => {
		const irr = calculateDatedIrr([
			{ date: "2020-01-01", amount: -100 },
			{ date: "2021-01-01", amount: 200 },
		]);
		expect(irr).not.toBeNull();
		expect(irr!).toBeCloseTo(1.0, 2); // 100%
	});

	it("matches the documented AT-020 fixture: 2.0x over five years is approximately 14.87%", () => {
		const irr = calculateDatedIrr([
			{ date: "2020-01-01", amount: -100 },
			{ date: "2025-01-01", amount: 200 },
		]);
		expect(irr).not.toBeNull();
		expect(irr!).toBeCloseTo(0.1487, 3);
	});

	it("handles an interim distribution correctly (three dated flows, not just two)", () => {
		const irr = calculateDatedIrr([
			{ date: "2020-01-01", amount: -100 },
			{ date: "2022-01-01", amount: 20 },
			{ date: "2025-01-01", amount: 150 },
		]);
		expect(irr).not.toBeNull();
		expect(irr!).toBeGreaterThan(0);
	});

	it("returns null for fewer than 2 cash flows", () => {
		expect(calculateDatedIrr([{ date: "2020-01-01", amount: -100 }])).toBeNull();
	});

	it("returns null (no unique solution) when every flow has the same sign", () => {
		expect(
			calculateDatedIrr([
				{ date: "2020-01-01", amount: -100 },
				{ date: "2021-01-01", amount: -50 },
			]),
		).toBeNull();
	});

	it("does not depend on array input order — sorts internally by date", () => {
		const irrSorted = calculateDatedIrr([
			{ date: "2020-01-01", amount: -100 },
			{ date: "2021-01-01", amount: 200 },
		]);
		const irrUnsorted = calculateDatedIrr([
			{ date: "2021-01-01", amount: 200 },
			{ date: "2020-01-01", amount: -100 },
		]);
		expect(irrSorted).toBeCloseTo(irrUnsorted!, 6);
	});
});

describe("calculateTwoPointAnnualizedReturn — the existing mode, preserved exactly, not removed", () => {
	it("matches AT-020: 2.0x over one year is 100%", () => {
		expect(calculateTwoPointAnnualizedReturn(2.0, 1)).toBeCloseTo(1.0, 6);
	});

	it("matches AT-020: 2.0x over five years is approximately 14.87%", () => {
		expect(calculateTwoPointAnnualizedReturn(2.0, 5)).toBeCloseTo(0.1487, 3);
	});

	it("returns null for a non-positive holding period", () => {
		expect(calculateTwoPointAnnualizedReturn(2.0, 0)).toBeNull();
		expect(calculateTwoPointAnnualizedReturn(2.0, -1)).toBeNull();
	});

	it("returns null for a negative multiple", () => {
		expect(calculateTwoPointAnnualizedReturn(-1, 5)).toBeNull();
	});
});

describe("applyDistributionWaterfall", () => {
	it("pays the preferred return to 'other' holders before any sponsor catch-up or residual split", () => {
		const { sponsorProceeds, otherProceeds } = applyDistributionWaterfall(1000, 500, [
			{ tierType: "PreferredReturn", rate: 0.08 }, // 8% of 500 = 40
			{ tierType: "Residual", rate: 0.2 }, // sponsor gets 20% of what's left
		]);
		expect(otherProceeds).toBeCloseTo(40 + 960 * 0.8, 6);
		expect(sponsorProceeds).toBeCloseTo(960 * 0.2, 6);
	});

	it("a catch-up tier gives the sponsor a share before the residual split", () => {
		const { sponsorProceeds } = applyDistributionWaterfall(1000, 500, [
			{ tierType: "PreferredReturn", rate: 0.08 },
			{ tierType: "Catchup", rate: 0.5 },
			{ tierType: "Residual", rate: 0.2 },
		]);
		expect(sponsorProceeds).toBeGreaterThan(0);
	});

	it("never silently drops proceeds — with no Residual tier, leftover falls to other, not nowhere", () => {
		const { sponsorProceeds, otherProceeds } = applyDistributionWaterfall(1000, 100, [{ tierType: "PreferredReturn", rate: 0.08 }]);
		expect(sponsorProceeds + otherProceeds).toBe(1000);
	});

	it("stops early once proceeds are exhausted, without erroring on later tiers", () => {
		const { sponsorProceeds, otherProceeds } = applyDistributionWaterfall(10, 1000, [
			{ tierType: "PreferredReturn", rate: 0.5 }, // would want 500, but only 10 available
			{ tierType: "Residual", rate: 0.2 },
		]);
		expect(otherProceeds).toBe(10);
		expect(sponsorProceeds).toBe(0);
	});
});
