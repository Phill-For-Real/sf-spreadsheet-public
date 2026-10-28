import { describe, expect, it } from "vitest";
import { MockTaskRepository } from "../data/repositories/MockTaskRepository";

const PARENTS = [
	{ id: "001MOCK000000001AAA", name: "Acme Corp 1" },
	{ id: "001MOCK000000002AAA", name: "Acme Corp 2" },
];

describe("MockTaskRepository: loadPage", () => {
	it("every generated Task's WhatId is one of the parent IDs supplied to the constructor", async () => {
		const repo = new MockTaskRepository(PARENTS, { taskCount: 30 });
		const page = await repo.loadPage({ fields: ["WhatId"], first: 30 });

		const parentIds = new Set(PARENTS.map((p) => p.id));
		for (const record of page.records) {
			expect(parentIds.has(String(record.fields.WhatId.value))).toBe(true);
		}
	});

	it("filters by Status using the eq operator", async () => {
		const repo = new MockTaskRepository(PARENTS, { taskCount: 60 });
		const page = await repo.loadPage({
			fields: ["Status"],
			filters: [{ fieldApiName: "Status", operator: "eq", value: "Completed" }],
			first: 60,
		});

		for (const record of page.records) {
			expect(record.fields.Status.value).toBe("Completed");
		}
	});
});

describe("MockTaskRepository: updateRecords", () => {
	it("updates Status and OwnerId, refreshing the owner display name", async () => {
		const repo = new MockTaskRepository(PARENTS, { taskCount: 5 });
		const page = await repo.loadPage({ fields: ["Subject"], first: 1 });
		const recordId = page.records[0].key.recordId;

		const result = await repo.updateRecords([{ recordId, fields: { Status: "Completed", OwnerId: "005MOCK000000002AAA" } }]);

		expect(result.successes).toEqual([{ objectApiName: "Task", recordId }]);
		expect(result.refreshedRecords[0].fields.Status.value).toBe("Completed");
		expect(result.refreshedRecords[0].fields["Owner.Name"].value).toBe("Jordan Lee");
	});
});

describe("MockTaskRepository: getFieldMetadata", () => {
	it("narrows to just the requested fields when a fields allowlist is given, always keeping dotted relationship fields", async () => {
		const repo = new MockTaskRepository(PARENTS);
		const metadata = await repo.getFieldMetadata(["Subject", "Status"]);

		const fieldNames = metadata.map((m) => m.fieldApiName).sort();
		expect(fieldNames).toEqual(["Owner.Name", "Status", "Subject", "What.Name"]);
	});
});
