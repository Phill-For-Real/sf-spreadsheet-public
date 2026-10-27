import { describe, it, expect } from "vitest";
import { computeWorkloadByOwner } from "../features/supportQueueLoadBalancer/SupportQueueLoadBalancerPage";

describe("computeWorkloadByOwner", () => {
	it("groups cases correctly by owner with different priorities", () => {
		const assigneeMap = new Map([
			["owner1", "Dana Whitfield"],
			["owner2", "Chris Nakamura"],
		]);

		const cases = [
			{ recordId: "case1", ownerId: "owner1", priority: "Critical" },
			{ recordId: "case2", ownerId: "owner1", priority: "High" },
			{ recordId: "case3", ownerId: "owner1", priority: "High" },
			{ recordId: "case4", ownerId: "owner2", priority: "Medium" },
			{ recordId: "case5", ownerId: "owner2", priority: "Low" },
			{ recordId: "case6", ownerId: "owner2", priority: "Critical" },
		];

		const result = computeWorkloadByOwner(cases, assigneeMap);

		expect(result).toHaveLength(2);

		const owner1Row = result.find((r) => r.ownerId === "owner1");
		expect(owner1Row).toEqual({
			ownerId: "owner1",
			ownerName: "Dana Whitfield",
			total: 3,
			critical: 1,
			high: 2,
			medium: 0,
			low: 0,
		});

		const owner2Row = result.find((r) => r.ownerId === "owner2");
		expect(owner2Row).toEqual({
			ownerId: "owner2",
			ownerName: "Chris Nakamura",
			total: 3,
			critical: 1,
			high: 0,
			medium: 1,
			low: 1,
		});
	});

	it("excludes owners with no cases", () => {
		const assigneeMap = new Map([
			["owner1", "Dana Whitfield"],
			["owner2", "Chris Nakamura"],
			["owner3", "Riley Thompson"],
		]);

		const cases = [{ recordId: "case1", ownerId: "owner1", priority: "High" }];

		const result = computeWorkloadByOwner(cases, assigneeMap);

		expect(result).toHaveLength(1);
		expect(result[0].ownerId).toBe("owner1");
	});

	it("handles empty case list", () => {
		const assigneeMap = new Map([["owner1", "Dana Whitfield"]]);
		const cases: { recordId: string; ownerId: string; priority: string }[] = [];

		const result = computeWorkloadByOwner(cases, assigneeMap);

		expect(result).toHaveLength(0);
	});

	it("handles cases with empty ownerId", () => {
		const assigneeMap = new Map([["owner1", "Dana Whitfield"]]);

		const cases = [
			{ recordId: "case1", ownerId: "", priority: "High" },
			{ recordId: "case2", ownerId: "owner1", priority: "Critical" },
		];

		const result = computeWorkloadByOwner(cases, assigneeMap);

		expect(result).toHaveLength(1);
		expect(result[0].ownerId).toBe("owner1");
		expect(result[0].total).toBe(1);
	});

	it("counts all priority levels correctly", () => {
		const assigneeMap = new Map([["owner1", "Dana Whitfield"]]);

		const cases = [
			{ recordId: "c1", ownerId: "owner1", priority: "Critical" },
			{ recordId: "c2", ownerId: "owner1", priority: "High" },
			{ recordId: "c3", ownerId: "owner1", priority: "Medium" },
			{ recordId: "c4", ownerId: "owner1", priority: "Low" },
		];

		const result = computeWorkloadByOwner(cases, assigneeMap);

		expect(result).toHaveLength(1);
		const row = result[0];
		expect(row.total).toBe(4);
		expect(row.critical).toBe(1);
		expect(row.high).toBe(1);
		expect(row.medium).toBe(1);
		expect(row.low).toBe(1);
	});

	it("ignores case sensitivity in priority values", () => {
		const assigneeMap = new Map([["owner1", "Dana Whitfield"]]);

		const cases = [
			{ recordId: "c1", ownerId: "owner1", priority: "CRITICAL" },
			{ recordId: "c2", ownerId: "owner1", priority: "critical" },
			{ recordId: "c3", ownerId: "owner1", priority: "Critical" },
		];

		const result = computeWorkloadByOwner(cases, assigneeMap);

		expect(result[0].critical).toBe(3);
	});

	it("sorts results by owner name", () => {
		const assigneeMap = new Map([
			["owner1", "Zena Smith"],
			["owner2", "Alice Johnson"],
			["owner3", "Bob Williams"],
		]);

		const cases = [
			{ recordId: "c1", ownerId: "owner1", priority: "High" },
			{ recordId: "c2", ownerId: "owner2", priority: "High" },
			{ recordId: "c3", ownerId: "owner3", priority: "High" },
		];

		const result = computeWorkloadByOwner(cases, assigneeMap);

		expect(result.map((r) => r.ownerName)).toEqual(["Alice Johnson", "Bob Williams", "Zena Smith"]);
	});
});
