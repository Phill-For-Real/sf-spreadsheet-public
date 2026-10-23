import { describe, expect, it } from "vitest";
import { generateMockAccounts } from "../mocks/mockDataGenerator";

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
});
