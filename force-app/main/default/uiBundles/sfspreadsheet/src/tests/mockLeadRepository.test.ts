import { describe, expect, it } from "vitest";
import { MockLeadRepository } from "../data/repositories/MockLeadRepository";

describe("MockLeadRepository: loadPage", () => {
	it("loads a page of Leads with the correct count and pagination info", async () => {
		const repo = new MockLeadRepository({ leadCount: 50 });
		const page = await repo.loadPage({ fields: ["FirstName", "LastName", "Company", "Email"], first: 10 });

		expect(page.records.length).toBe(10);
		expect(page.totalCount).toBe(50);
		expect(page.pageInfo.hasNextPage).toBe(true);

		for (const record of page.records) {
			expect(record.key.objectApiName).toBe("Lead");
			expect(typeof record.fields.FirstName.value).toBe("string");
			expect(typeof record.fields.LastName.value).toBe("string");
		}
	});

	it("filters by Status using the eq operator", async () => {
		const repo = new MockLeadRepository({ leadCount: 100 });
		const page = await repo.loadPage({
			fields: ["Status"],
			filters: [{ fieldApiName: "Status", operator: "eq", value: "Qualified" }],
			first: 100,
		});

		expect(page.records.length).toBeGreaterThan(0);
		for (const record of page.records) {
			expect(record.fields.Status.value).toBe("Qualified");
		}
	});

	it("paginates via cursor (after) without skipping or repeating records", async () => {
		const repo = new MockLeadRepository({ leadCount: 50 });
		const firstPage = await repo.loadPage({ fields: ["FirstName"], first: 10 });
		const secondPage = await repo.loadPage({ fields: ["FirstName"], first: 10, after: firstPage.pageInfo.endCursor });

		const firstIds = new Set(firstPage.records.map((r) => r.key.recordId));
		for (const record of secondPage.records) {
			expect(firstIds.has(record.key.recordId)).toBe(false);
		}
	});

	it("marks hasNextPage false on the last page", async () => {
		const repo = new MockLeadRepository({ leadCount: 15 });
		const firstPage = await repo.loadPage({ fields: ["FirstName"], first: 10 });
		expect(firstPage.pageInfo.hasNextPage).toBe(true);

		const lastPage = await repo.loadPage({ fields: ["FirstName"], first: 10, after: firstPage.pageInfo.endCursor });
		expect(lastPage.pageInfo.hasNextPage).toBe(false);
	});
});

describe("MockLeadRepository: updateRecords", () => {
	it("applies field changes and returns a success for each updated record", async () => {
		const repo = new MockLeadRepository({ leadCount: 20 });
		const page = await repo.loadPage({ fields: ["FirstName", "Email"], first: 1 });
		const recordId = page.records[0].key.recordId;

		const result = await repo.updateRecords([{ recordId, fields: { Email: "newemail@example.com", Status: "Qualified" } }]);

		expect(result.successes).toEqual([{ objectApiName: "Lead", recordId }]);
		expect(result.failures).toEqual([]);
		expect(result.refreshedRecords[0].fields.Email.value).toBe("newemail@example.com");
		expect(result.refreshedRecords[0].fields.Status.value).toBe("Qualified");
	});

	it("reports a failure (not a thrown error) for a record ID that doesn't exist", async () => {
		const repo = new MockLeadRepository();
		const result = await repo.updateRecords([{ recordId: "00QMOCK_does_not_exist", fields: { Email: "test@example.com" } }]);

		expect(result.successes).toEqual([]);
		expect(result.failures).toEqual([{ recordId: "00QMOCK_does_not_exist", message: "Record not found." }]);
	});

	it("handles multiple records in a single batch", async () => {
		const repo = new MockLeadRepository({ leadCount: 50 });
		const page = await repo.loadPage({ fields: ["FirstName"], first: 5 });
		const recordIds = page.records.map((r) => r.key.recordId);

		const result = await repo.updateRecords(
			recordIds.map((recordId) => ({
				recordId,
				fields: { Status: "Qualified" },
			})),
		);

		expect(result.successes.length).toBe(5);
		expect(result.failures.length).toBe(0);
		for (const refreshed of result.refreshedRecords) {
			expect(refreshed.fields.Status.value).toBe("Qualified");
		}
	});

	it("sets Rating to null when provided as null", async () => {
		const repo = new MockLeadRepository({ leadCount: 20 });
		const page = await repo.loadPage({ fields: ["Rating"], first: 1 });
		const recordId = page.records[0].key.recordId;

		const result = await repo.updateRecords([{ recordId, fields: { Rating: null } }]);

		expect(result.successes.length).toBe(1);
		expect(result.refreshedRecords[0].fields.Rating.value).toBe(null);
	});
});

describe("MockLeadRepository: getFieldMetadata", () => {
	it("returns Lead field metadata", async () => {
		const repo = new MockLeadRepository();
		const metadata = await repo.getFieldMetadata();

		expect(metadata.length).toBeGreaterThan(0);
		for (const field of metadata) {
			expect(field.objectApiName).toBe("Lead");
		}
	});

	it("marks editable fields correctly", async () => {
		const repo = new MockLeadRepository();
		const metadata = await repo.getFieldMetadata();

		const byField = new Map(metadata.map((m) => [m.fieldApiName, m]));
		expect(byField.get("Email")?.updateable).toBe(true);
		expect(byField.get("Phone")?.updateable).toBe(true);
		expect(byField.get("Status")?.updateable).toBe(true);
		expect(byField.get("Rating")?.updateable).toBe(true);
		expect(byField.get("OwnerId")?.updateable).toBe(true);
		expect(byField.get("LastModifiedDate")?.updateable).toBe(false);
	});

	it("marks required fields correctly", async () => {
		const repo = new MockLeadRepository();
		const metadata = await repo.getFieldMetadata();

		const byField = new Map(metadata.map((m) => [m.fieldApiName, m]));
		expect(byField.get("Company")?.required).toBe(true);
		expect(byField.get("Status")?.required).toBe(true);
		expect(byField.get("LastName")?.required).toBe(true);
		expect(byField.get("OwnerId")?.required).toBe(true);
		expect(byField.get("Email")?.required).toBe(false);
		expect(byField.get("Phone")?.required).toBe(false);
		expect(byField.get("Rating")?.required).toBe(false);
	});

	it("provides picklist values for Rating", async () => {
		const repo = new MockLeadRepository();
		const metadata = await repo.getFieldMetadata();

		const ratingField = metadata.find((m) => m.fieldApiName === "Rating");
		expect(ratingField?.dataType).toBe("picklist");
		expect(ratingField?.picklistValues?.map((pv) => pv.value)).toContain("Hot");
		expect(ratingField?.picklistValues?.map((pv) => pv.value)).toContain("Warm");
		expect(ratingField?.picklistValues?.map((pv) => pv.value)).toContain("Cool");
	});

	it("narrows to just the requested fields when a fields allowlist is given", async () => {
		const repo = new MockLeadRepository();
		const metadata = await repo.getFieldMetadata(["Company", "Email"]);

		expect(metadata.map((m) => m.fieldApiName).sort()).toEqual(["Company", "Email"]);
	});
});
