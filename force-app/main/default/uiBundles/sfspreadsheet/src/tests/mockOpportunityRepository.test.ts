import { describe, expect, it } from "vitest";
import { MockOpportunityRepository } from "../data/repositories/MockOpportunityRepository";

describe("MockOpportunityRepository: loadPage", () => {
	it("loads a page of Opportunities with Account.Name flattened as a dotted field", async () => {
		const repo = new MockOpportunityRepository({ accountCount: 5, opportunityCount: 20 });
		const page = await repo.loadPage({ fields: ["Name", "Account.Name", "StageName"], first: 10 });

		expect(page.records.length).toBe(10);
		expect(page.totalCount).toBe(20);
		expect(page.pageInfo.hasNextPage).toBe(true);
		for (const record of page.records) {
			expect(record.key.objectApiName).toBe("Opportunity");
			expect(typeof record.fields["Account.Name"].value).toBe("string");
		}
	});

	it("filters by StageName using the eq operator", async () => {
		const repo = new MockOpportunityRepository({ accountCount: 5, opportunityCount: 50 });
		const page = await repo.loadPage({
			fields: ["StageName"],
			filters: [{ fieldApiName: "StageName", operator: "eq", value: "Closed Won" }],
			first: 50,
		});

		expect(page.records.length).toBeGreaterThan(0);
		for (const record of page.records) {
			expect(record.fields.StageName.value).toBe("Closed Won");
		}
	});

	it("paginates via cursor (after) without skipping or repeating records", async () => {
		const repo = new MockOpportunityRepository({ accountCount: 5, opportunityCount: 30 });
		const firstPage = await repo.loadPage({ fields: ["Name"], first: 10 });
		const secondPage = await repo.loadPage({ fields: ["Name"], first: 10, after: firstPage.pageInfo.endCursor });

		const firstIds = new Set(firstPage.records.map((r) => r.key.recordId));
		for (const record of secondPage.records) {
			expect(firstIds.has(record.key.recordId)).toBe(false);
		}
	});
});

describe("MockOpportunityRepository: updateRecords", () => {
	it("applies field changes and returns a success for each updated record", async () => {
		const repo = new MockOpportunityRepository({ accountCount: 5, opportunityCount: 10 });
		const page = await repo.loadPage({ fields: ["Name"], first: 1 });
		const recordId = page.records[0].key.recordId;

		const result = await repo.updateRecords([{ recordId, fields: { StageName: "Closed Won", Probability: 100 } }]);

		expect(result.successes).toEqual([{ objectApiName: "Opportunity", recordId }]);
		expect(result.failures).toEqual([]);
		expect(result.refreshedRecords[0].fields.StageName.value).toBe("Closed Won");
		expect(result.refreshedRecords[0].fields.Probability.value).toBe(100);
	});

	it("reports a failure (not a thrown error) for a record ID that doesn't exist", async () => {
		const repo = new MockOpportunityRepository();
		const result = await repo.updateRecords([{ recordId: "006MOCK_does_not_exist", fields: { StageName: "Closed Won" } }]);

		expect(result.successes).toEqual([]);
		expect(result.failures).toEqual([{ recordId: "006MOCK_does_not_exist", message: "Record not found." }]);
	});
});

describe("MockOpportunityRepository: getFieldMetadata", () => {
	it("marks StageName, Amount, CloseDate, Probability, and NextStep as updateable, and Account.Name/Owner.Name as read-only", async () => {
		const repo = new MockOpportunityRepository();
		const metadata = await repo.getFieldMetadata();

		const byField = new Map(metadata.map((m) => [m.fieldApiName, m]));
		expect(byField.get("StageName")?.updateable).toBe(true);
		expect(byField.get("Amount")?.updateable).toBe(true);
		expect(byField.get("CloseDate")?.updateable).toBe(true);
		expect(byField.get("Probability")?.updateable).toBe(true);
		expect(byField.get("NextStep")?.updateable).toBe(true);
		expect(byField.get("Account.Name")?.updateable).toBe(false);
		expect(byField.get("Owner.Name")?.updateable).toBe(false);
	});

	it("narrows to just the requested fields when a fields allowlist is given, always keeping dotted relationship fields", async () => {
		const repo = new MockOpportunityRepository();
		const metadata = await repo.getFieldMetadata(["StageName", "Amount"]);

		const fieldNames = metadata.map((m) => m.fieldApiName).sort();
		expect(fieldNames).toEqual(["Account.Name", "Amount", "Owner.Name", "StageName"]);
	});
});
