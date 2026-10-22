import { describe, expect, it } from "vitest";
import { generateMockAccounts, generateMockOpportunities } from "../mocks/mockDataGenerator";

describe("mock data generator: determinism and scale", () => {
	it("produces identical output for the same seed and timestamp, so tests are repeatable", () => {
		const fixedNow = Date.UTC(2026, 0, 1);
		const first = generateMockAccounts(100, 7, fixedNow);
		const second = generateMockAccounts(100, 7, fixedNow);
		expect(first).toEqual(second);
	});

	it("produces different output for different seeds", () => {
		const a = generateMockAccounts(50, 1);
		const b = generateMockAccounts(50, 2);
		expect(a).not.toEqual(b);
	});

	it("generates unique record IDs across a 10,000-record dataset", () => {
		const accounts = generateMockAccounts(10_000, 99);
		const ids = new Set(accounts.map((a) => a.id));
		expect(ids.size).toBe(10_000);
	});

	it("links every generated opportunity to a real account in the provided set", () => {
		const accounts = generateMockAccounts(200, 3);
		const opportunities = generateMockOpportunities(1_000, accounts, 4);
		const accountIds = new Set(accounts.map((a) => a.id));
		for (const opp of opportunities) {
			expect(accountIds.has(opp.accountId)).toBe(true);
		}
	});

	it("generates a 10,000-record dataset within a reasonable time budget for local dev", () => {
		const start = performance.now();
		const accounts = generateMockAccounts(10_000, 11);
		generateMockOpportunities(10_000, accounts, 12);
		const elapsed = performance.now() - start;

		// Documented target (see README performance section): mock generation
		// for a 10k/10k dataset should stay well under a second in a test
		// environment with no DOM/rendering involved.
		expect(elapsed).toBeLessThan(2000);
	});
});
