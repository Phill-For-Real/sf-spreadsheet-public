import { describe, it, expect } from "vitest";
import { computeHealthScore, RISK_LEVELS, deriveRiskLevelFromScore } from "../editing/mockHealthScore";

describe("computeHealthScore", () => {
	it("returns the same score for the same recordId (deterministic)", () => {
		const recordId = "001MOCK000000001AAA";
		const score1 = computeHealthScore(recordId);
		const score2 = computeHealthScore(recordId);
		expect(score1).toBe(score2);
	});

	it("returns different scores for different recordIds", () => {
		const score1 = computeHealthScore("001MOCK000000001AAA");
		const score2 = computeHealthScore("001MOCK000000002AAA");
		const score3 = computeHealthScore("001MOCK000000003AAA");
		// Very unlikely that all three would be identical by chance.
		expect(new Set([score1, score2, score3]).size).toBeGreaterThan(1);
	});

	it("always returns a score within [0, 100]", () => {
		const recordIds = [
			"001MOCK000000001AAA",
			"001MOCK000000002AAA",
			"001MOCK000000003AAA",
			"001MOCK000000004AAA",
			"001MOCK000000005AAA",
		];
		for (const id of recordIds) {
			const score = computeHealthScore(id);
			expect(score).toBeGreaterThanOrEqual(0);
			expect(score).toBeLessThanOrEqual(100);
		}
	});
});

describe("RISK_LEVELS", () => {
	it("exports the expected risk level values", () => {
		expect(RISK_LEVELS).toContain("Low");
		expect(RISK_LEVELS).toContain("Medium");
		expect(RISK_LEVELS).toContain("High");
		expect(RISK_LEVELS).toContain("Critical");
		expect(RISK_LEVELS.length).toBe(4);
	});
});

describe("deriveRiskLevelFromScore", () => {
	it("returns Critical for scores < 40", () => {
		expect(deriveRiskLevelFromScore(0)).toBe("Critical");
		expect(deriveRiskLevelFromScore(39)).toBe("Critical");
	});

	it("returns High for scores 40-59", () => {
		expect(deriveRiskLevelFromScore(40)).toBe("High");
		expect(deriveRiskLevelFromScore(50)).toBe("High");
		expect(deriveRiskLevelFromScore(59)).toBe("High");
	});

	it("returns Medium for scores 60-79", () => {
		expect(deriveRiskLevelFromScore(60)).toBe("Medium");
		expect(deriveRiskLevelFromScore(70)).toBe("Medium");
		expect(deriveRiskLevelFromScore(79)).toBe("Medium");
	});

	it("returns Low for scores >= 80", () => {
		expect(deriveRiskLevelFromScore(80)).toBe("Low");
		expect(deriveRiskLevelFromScore(90)).toBe("Low");
		expect(deriveRiskLevelFromScore(100)).toBe("Low");
	});
});
