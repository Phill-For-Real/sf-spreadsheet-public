import { describe, expect, it } from "vitest";
import { groupProposedOwnersByObject } from "../features/bulkRecordOwnershipManager/BulkRecordOwnershipManagerPage";

describe("BulkRecordOwnershipManagerPage: groupProposedOwnersByObject", () => {
	it("splits a flat proposedOwners map into one RecordChange[] per object type", () => {
		const proposedOwners = new Map([
			["Account:001AAA", "005XXX"],
			["Opportunity:006BBB", "005YYY"],
			["Case:500CCC", "005XXX"],
			["Account:001DDD", "005YYY"],
		]);

		const result = groupProposedOwnersByObject(proposedOwners);

		expect(result.Account).toEqual([
			{ recordId: "001AAA", fields: { OwnerId: "005XXX" } },
			{ recordId: "001DDD", fields: { OwnerId: "005YYY" } },
		]);
		expect(result.Opportunity).toEqual([{ recordId: "006BBB", fields: { OwnerId: "005YYY" } }]);
		expect(result.Case).toEqual([{ recordId: "500CCC", fields: { OwnerId: "005XXX" } }]);
	});

	it("returns an empty array for every object type when nothing is staged", () => {
		const result = groupProposedOwnersByObject(new Map());

		expect(result.Account).toEqual([]);
		expect(result.Opportunity).toEqual([]);
		expect(result.Case).toEqual([]);
	});
});
