import { describe, it, expect } from "vitest";

/**
 * Computes a distribution of records by owner ID.
 * Pure function suitable for unit testing.
 */
export function computeOwnerDistribution(rows: { ownerId: string }[]): Map<string, number> {
	const distribution = new Map<string, number>();
	for (const row of rows) {
		const ownerId = row.ownerId || "Unassigned";
		distribution.set(ownerId, (distribution.get(ownerId) || 0) + 1);
	}
	return distribution;
}

describe("computeOwnerDistribution", () => {
	it("should return an empty map for empty input", () => {
		const result = computeOwnerDistribution([]);
		expect(result.size).toBe(0);
	});

	it("should count records correctly for a single owner", () => {
		const rows = [{ ownerId: "user1" }, { ownerId: "user1" }, { ownerId: "user1" }];
		const result = computeOwnerDistribution(rows);
		expect(result.size).toBe(1);
		expect(result.get("user1")).toBe(3);
	});

	it("should count records correctly across multiple owners", () => {
		const rows = [
			{ ownerId: "user1" },
			{ ownerId: "user2" },
			{ ownerId: "user1" },
			{ ownerId: "user3" },
			{ ownerId: "user2" },
		];
		const result = computeOwnerDistribution(rows);
		expect(result.size).toBe(3);
		expect(result.get("user1")).toBe(2);
		expect(result.get("user2")).toBe(2);
		expect(result.get("user3")).toBe(1);
	});

	it("should treat empty string as Unassigned", () => {
		const rows = [{ ownerId: "" }, { ownerId: "" }, { ownerId: "user1" }];
		const result = computeOwnerDistribution(rows);
		expect(result.size).toBe(2);
		expect(result.get("Unassigned")).toBe(2);
		expect(result.get("user1")).toBe(1);
	});

	it("should count one record per owner correctly", () => {
		const rows = [{ ownerId: "alice" }, { ownerId: "bob" }, { ownerId: "charlie" }];
		const result = computeOwnerDistribution(rows);
		expect(result.size).toBe(3);
		expect(result.get("alice")).toBe(1);
		expect(result.get("bob")).toBe(1);
		expect(result.get("charlie")).toBe(1);
	});
});
