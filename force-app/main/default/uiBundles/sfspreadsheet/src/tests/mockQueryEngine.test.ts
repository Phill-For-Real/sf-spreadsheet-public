import { describe, expect, it } from "vitest";
import { filterAndPaginate } from "../data/repositories/mockQueryEngine";
import type { LoadedRecord } from "../types/record";

function record(recordId: string, name: string): LoadedRecord {
	return {
		key: { objectApiName: "Account", recordId },
		fields: { Name: { value: name, displayValue: name } },
	};
}

describe("mockQueryEngine: filterAndPaginate", () => {
	it("filters by Id using the 'in' operator even though LoadedRecord.fields never has an Id entry — Id always comes from key.recordId, matching the real UI API GraphQL where Id is always filterable", () => {
		const records = [record("001A", "Acme"), record("001B", "Beta"), record("001C", "Gamma")];
		const result = filterAndPaginate(records, {
			fields: ["Name"],
			filters: [{ fieldApiName: "Id", operator: "in", value: ["001A", "001C"] }],
			first: 10,
		});

		expect(result.records.map((r) => r.key.recordId)).toEqual(["001A", "001C"]);
	});

	it("filters by Id using the 'eq' operator", () => {
		const records = [record("001A", "Acme"), record("001B", "Beta")];
		const result = filterAndPaginate(records, {
			fields: ["Name"],
			filters: [{ fieldApiName: "Id", operator: "eq", value: "001B" }],
			first: 10,
		});

		expect(result.records.map((r) => r.key.recordId)).toEqual(["001B"]);
	});

	it("still filters normally by a real field (unaffected by the Id special-case)", () => {
		const records = [record("001A", "Acme"), record("001B", "Beta")];
		const result = filterAndPaginate(records, {
			fields: ["Name"],
			filters: [{ fieldApiName: "Name", operator: "eq", value: "Beta" }],
			first: 10,
		});

		expect(result.records.map((r) => r.key.recordId)).toEqual(["001B"]);
	});

	it("paginates and reports totalCount across the whole filtered set, not just the returned page", () => {
		const records = [record("001A", "A"), record("001B", "B"), record("001C", "C")];
		const result = filterAndPaginate(records, { fields: ["Name"], first: 2 });

		expect(result.records).toHaveLength(2);
		expect(result.totalCount).toBe(3);
		expect(result.pageInfo.hasNextPage).toBe(true);
	});
});
