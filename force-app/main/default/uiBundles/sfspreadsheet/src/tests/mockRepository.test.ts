import { describe, expect, it } from "vitest";
import { MockRecordRepository } from "../data/repositories/MockRecordRepository";

describe("MockRecordRepository: pagination, filtering, sorting", () => {
	it("loads records in pages without ever returning more than the requested page size", async () => {
		const repo = new MockRecordRepository({ accountCount: 25, opportunityCount: 0 });
		const page = await repo.loadPage({ objectApiName: "Account", fields: [], first: 10 });

		expect(page.records).toHaveLength(10);
		expect(page.pageInfo.hasNextPage).toBe(true);
		expect(page.totalCount).toBe(25);
	});

	it("supports cursor-based incremental loading via endCursor/after", async () => {
		const repo = new MockRecordRepository({ accountCount: 25, opportunityCount: 0 });
		const page1 = await repo.loadPage({ objectApiName: "Account", fields: [], first: 10 });
		const page2 = await repo.loadPage({ objectApiName: "Account", fields: [], first: 10, after: page1.pageInfo.endCursor });

		const page1Ids = new Set(page1.records.map((r) => r.key.recordId));
		for (const record of page2.records) {
			expect(page1Ids.has(record.key.recordId)).toBe(false);
		}
	});

	it("reaches hasNextPage: false on the final page", async () => {
		const repo = new MockRecordRepository({ accountCount: 15, opportunityCount: 0 });
		const page1 = await repo.loadPage({ objectApiName: "Account", fields: [], first: 10 });
		const page2 = await repo.loadPage({ objectApiName: "Account", fields: [], first: 10, after: page1.pageInfo.endCursor });

		expect(page2.records).toHaveLength(5);
		expect(page2.pageInfo.hasNextPage).toBe(false);
	});

	it("applies an equality filter server-side", async () => {
		const repo = new MockRecordRepository({ accountCount: 50, opportunityCount: 0 });
		const allPage = await repo.loadPage({ objectApiName: "Account", fields: [], first: 50 });
		const targetIndustry = allPage.records[0].fields.Industry.value as string;

		const filtered = await repo.loadPage({
			objectApiName: "Account",
			fields: [],
			first: 50,
			filters: [{ fieldApiName: "Industry", operator: "eq", value: targetIndustry }],
		});

		expect(filtered.records.length).toBeGreaterThan(0);
		for (const record of filtered.records) {
			expect(record.fields.Industry.value).toBe(targetIndustry);
		}
	});

	it("applies sort ordering server-side", async () => {
		const repo = new MockRecordRepository({ accountCount: 30, opportunityCount: 0 });
		const page = await repo.loadPage({
			objectApiName: "Account",
			fields: [],
			first: 30,
			sort: [{ fieldApiName: "Name", direction: "ASC" }],
		});

		const names = page.records.map((r) => r.fields.Name.value as string);
		const sorted = [...names].sort((a, b) => a.localeCompare(b));
		expect(names).toEqual(sorted);
	});

	it("returns metadata matching the mock field definitions for Opportunity and Account", async () => {
		const repo = new MockRecordRepository();
		const oppFields = await repo.getFieldMetadata("Opportunity");
		const accountFields = await repo.getFieldMetadata("Account");

		expect(oppFields.find((f) => f.fieldApiName === "Name")?.updateable).toBe(true);
		expect(oppFields.find((f) => f.fieldApiName === "Owner.Name")?.updateable).toBe(false);
		expect(accountFields.find((f) => f.fieldApiName === "Name")?.required).toBe(true);
	});
});
