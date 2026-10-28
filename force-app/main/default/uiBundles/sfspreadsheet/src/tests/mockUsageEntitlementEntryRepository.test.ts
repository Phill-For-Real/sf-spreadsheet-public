import { describe, expect, it } from "vitest";
import { MockUsageEntitlementEntryRepository } from "../data/repositories/MockUsageEntitlementEntryRepository";

describe("MockUsageEntitlementEntryRepository: loadPage", () => {
	it("loads a page of UsageEntitlementEntry records", async () => {
		const repo = new MockUsageEntitlementEntryRepository({ entryCount: 20 });
		const page = await repo.loadPage({
			fields: [
				"TransactionDate",
				"EntitlementBucketId",
				"OpeningBalance",
				"TransactionQuantity",
				"ClosingBalance",
			],
			first: 10,
		});

		expect(page.records.length).toBe(10);
		expect(page.totalCount).toBe(20);
		expect(page.pageInfo.hasNextPage).toBe(true);
		for (const record of page.records) {
			expect(record.key.objectApiName).toBe("UsageEntitlementEntry");
			expect(typeof record.fields.TransactionDate.value).toBe("string");
			expect(typeof record.fields.EntitlementBucketId.value).toBe("string");
			expect(typeof record.fields.OpeningBalance.value).toBe("number");
			expect(typeof record.fields.TransactionQuantity.value).toBe("number");
			expect(typeof record.fields.ClosingBalance.value).toBe("number");
		}
	});

	it("filters by TransactionType using the eq operator", async () => {
		const repo = new MockUsageEntitlementEntryRepository({ entryCount: 50 });
		const page = await repo.loadPage({
			fields: ["TransactionType"],
			filters: [{ fieldApiName: "TransactionType", operator: "eq", value: "Purchase" }],
			first: 50,
		});

		expect(page.records.length).toBeGreaterThan(0);
		for (const record of page.records) {
			expect(record.fields.TransactionType.value).toBe("Purchase");
		}
	});

	it("paginates via cursor (after) without skipping or repeating records", async () => {
		const repo = new MockUsageEntitlementEntryRepository({ entryCount: 30 });
		const firstPage = await repo.loadPage({ fields: ["TransactionDate"], first: 10 });
		const secondPage = await repo.loadPage({
			fields: ["TransactionDate"],
			first: 10,
			after: firstPage.pageInfo.endCursor,
		});

		const firstIds = new Set(firstPage.records.map((r) => r.key.recordId));
		for (const record of secondPage.records) {
			expect(firstIds.has(record.key.recordId)).toBe(false);
		}
	});
});

describe("MockUsageEntitlementEntryRepository: updateRecords", () => {
	it("applies field changes and returns a success for each updated record", async () => {
		const repo = new MockUsageEntitlementEntryRepository({ entryCount: 10 });
		const page = await repo.loadPage({ fields: ["ClosingBalance"], first: 1 });
		const recordId = page.records[0].key.recordId;

		const result = await repo.updateRecords([
			{
				recordId,
				fields: { ClosingBalance: 999, TransactionType: "Refund" },
			},
		]);

		expect(result.successes).toEqual([{ objectApiName: "UsageEntitlementEntry", recordId }]);
		expect(result.failures).toEqual([]);
		expect(result.refreshedRecords[0].fields.ClosingBalance.value).toBe(999);
		expect(result.refreshedRecords[0].fields.TransactionType.value).toBe("Refund");
	});

	it("reports a failure (not a thrown error) for a record ID that does not exist", async () => {
		const repo = new MockUsageEntitlementEntryRepository();
		const result = await repo.updateRecords([
			{ recordId: "a1xMOCK_does_not_exist", fields: { ClosingBalance: 999 } },
		]);

		expect(result.successes).toEqual([]);
		expect(result.failures).toEqual([
			{ recordId: "a1xMOCK_does_not_exist", message: "Record not found." },
		]);
	});
});

describe("MockUsageEntitlementEntryRepository: getFieldMetadata", () => {
	it("marks ClosingBalance, TransactionQuantity, OpeningBalance, TransactionType as updateable", async () => {
		const repo = new MockUsageEntitlementEntryRepository();
		const metadata = await repo.getFieldMetadata();

		const byField = new Map(metadata.map((m) => [m.fieldApiName, m]));
		expect(byField.get("ClosingBalance")?.updateable).toBe(true);
		expect(byField.get("TransactionQuantity")?.updateable).toBe(true);
		expect(byField.get("OpeningBalance")?.updateable).toBe(true);
		expect(byField.get("TransactionType")?.updateable).toBe(true);
	});

	it("marks LastModifiedDate as read-only", async () => {
		const repo = new MockUsageEntitlementEntryRepository();
		const metadata = await repo.getFieldMetadata();

		const byField = new Map(metadata.map((m) => [m.fieldApiName, m]));
		expect(byField.get("LastModifiedDate")?.updateable).toBe(false);
	});

	it("narrows to just the requested fields when a fields allowlist is given", async () => {
		const repo = new MockUsageEntitlementEntryRepository();
		const metadata = await repo.getFieldMetadata(["OpeningBalance", "ClosingBalance"]);

		expect(metadata.map((m) => m.fieldApiName).sort()).toEqual(["ClosingBalance", "OpeningBalance"]);
	});
});
