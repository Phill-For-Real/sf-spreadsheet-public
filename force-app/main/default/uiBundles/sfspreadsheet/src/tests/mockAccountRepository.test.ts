import { describe, expect, it } from "vitest";
import { MockAccountRepository } from "../data/repositories/MockAccountRepository";

describe("MockAccountRepository: loadPage", () => {
	it("loads a page of Account records with Owner.Name flattened as a dotted field", async () => {
		const repo = new MockAccountRepository({ accountCount: 20 });
		const page = await repo.loadPage({ fields: ["Name", "Owner.Name"], first: 10 });

		expect(page.records.length).toBe(10);
		expect(page.totalCount).toBe(20);
		for (const record of page.records) {
			expect(record.key.objectApiName).toBe("Account");
			expect(typeof record.fields["Owner.Name"].value).toBe("string");
		}
	});

	it("filters by Industry using the eq operator", async () => {
		const repo = new MockAccountRepository({ accountCount: 60 });
		const page = await repo.loadPage({
			fields: ["Industry"],
			filters: [{ fieldApiName: "Industry", operator: "eq", value: "Technology" }],
			first: 60,
		});

		expect(page.records.length).toBeGreaterThan(0);
		for (const record of page.records) {
			expect(record.fields.Industry.value).toBe("Technology");
		}
	});
});

describe("MockAccountRepository: updateRecords", () => {
	it("reassigns OwnerId and updates the display owner name to match", async () => {
		const repo = new MockAccountRepository({ accountCount: 5 });
		const page = await repo.loadPage({ fields: ["Name"], first: 1 });
		const recordId = page.records[0].key.recordId;

		const result = await repo.updateRecords([{ recordId, fields: { OwnerId: "005MOCK000000003AAA" } }]);

		expect(result.successes).toEqual([{ objectApiName: "Account", recordId }]);
		expect(result.refreshedRecords[0].fields.OwnerId.value).toBe("005MOCK000000003AAA");
		expect(result.refreshedRecords[0].fields["Owner.Name"].value).toBe("Priya Shah");
	});

	it("reports a failure (not a thrown error) for a record ID that doesn't exist", async () => {
		const repo = new MockAccountRepository();
		const result = await repo.updateRecords([{ recordId: "001MOCK_does_not_exist", fields: { Name: "New Name" } }]);

		expect(result.successes).toEqual([]);
		expect(result.failures).toEqual([{ recordId: "001MOCK_does_not_exist", message: "Record not found." }]);
	});
});

describe("MockAccountRepository: getFieldMetadata", () => {
	it("marks Name/Industry/Type/Phone/Website/OwnerId as updateable, and Owner.Name as read-only", async () => {
		const repo = new MockAccountRepository();
		const metadata = await repo.getFieldMetadata();

		const byField = new Map(metadata.map((m) => [m.fieldApiName, m]));
		expect(byField.get("Name")?.updateable).toBe(true);
		expect(byField.get("OwnerId")?.updateable).toBe(true);
		expect(byField.get("Owner.Name")?.updateable).toBe(false);
	});

	it("narrows to just the requested fields when a fields allowlist is given, always keeping dotted relationship fields", async () => {
		const repo = new MockAccountRepository();
		const metadata = await repo.getFieldMetadata(["Name", "Industry"]);

		const fieldNames = metadata.map((m) => m.fieldApiName).sort();
		expect(fieldNames).toEqual(["Industry", "Name", "Owner.Name"]);
	});
});
