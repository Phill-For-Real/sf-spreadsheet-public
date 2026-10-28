import { describe, expect, it } from "vitest";
import { MockCaseRepository } from "../data/repositories/MockCaseRepository";

const ACCOUNTS = [
	{ id: "001MOCK000000001AAA", name: "Acme Corp 1" },
	{ id: "001MOCK000000002AAA", name: "Acme Corp 2" },
];

describe("MockCaseRepository: loadPage", () => {
	it("every generated Case's Account.Name is one of the parent accounts supplied to the constructor", async () => {
		const repo = new MockCaseRepository(ACCOUNTS, { caseCount: 30 });
		const page = await repo.loadPage({ fields: ["Account.Name"], first: 30 });

		const accountNames = new Set(ACCOUNTS.map((a) => a.name));
		for (const record of page.records) {
			expect(accountNames.has(String(record.fields["Account.Name"].value))).toBe(true);
		}
	});

	it("filters by Priority using the eq operator", async () => {
		const repo = new MockCaseRepository(ACCOUNTS, { caseCount: 60 });
		const page = await repo.loadPage({
			fields: ["Priority"],
			filters: [{ fieldApiName: "Priority", operator: "eq", value: "Critical" }],
			first: 60,
		});

		for (const record of page.records) {
			expect(record.fields.Priority.value).toBe("Critical");
		}
	});
});

describe("MockCaseRepository: updateRecords", () => {
	it("reassigns OwnerId to a queue (Group) and refreshes the display name", async () => {
		const repo = new MockCaseRepository(ACCOUNTS, { caseCount: 5 });
		const page = await repo.loadPage({ fields: ["Subject"], first: 1 });
		const recordId = page.records[0].key.recordId;

		const result = await repo.updateRecords([{ recordId, fields: { OwnerId: "00GMOCK000000001AAA" } }]);

		expect(result.successes).toEqual([{ objectApiName: "Case", recordId }]);
		expect(result.refreshedRecords[0].fields.OwnerId.value).toBe("00GMOCK000000001AAA");
	});
});

describe("MockCaseRepository: getFieldMetadata", () => {
	it("narrows to just the requested fields when a fields allowlist is given, always keeping dotted relationship fields", async () => {
		const repo = new MockCaseRepository(ACCOUNTS);
		const metadata = await repo.getFieldMetadata(["CaseNumber", "Subject", "Status"]);

		const fieldNames = metadata.map((m) => m.fieldApiName).sort();
		expect(fieldNames).toEqual(["Account.Name", "CaseNumber", "Status", "Subject"]);
	});

	it("returns every field when no allowlist is given", async () => {
		const repo = new MockCaseRepository(ACCOUNTS);
		const metadata = await repo.getFieldMetadata();

		expect(metadata.map((m) => m.fieldApiName)).toContain("Priority");
	});
});
