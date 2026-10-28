import { describe, expect, it } from "vitest";
import { filterFieldMetadata } from "../data/metadata/fieldMetadataMapper";
import type { FieldMetadata } from "../types/record";

function field(fieldApiName: string): FieldMetadata {
	return { objectApiName: "Account", fieldApiName, label: fieldApiName, dataType: "string", updateable: true, calculated: false, required: false };
}

describe("fieldMetadataMapper: filterFieldMetadata", () => {
	it("returns only the fields named in the allowlist", () => {
		const metadata = [field("Name"), field("Industry"), field("Phone")];
		const result = filterFieldMetadata(metadata, ["Name", "Phone"]);

		expect(result.map((m) => m.fieldApiName).sort()).toEqual(["Name", "Phone"]);
	});

	it("always keeps dotted relationship fields regardless of the allowlist", () => {
		const metadata = [field("Name"), field("Owner.Name"), field("Account.Name")];
		const result = filterFieldMetadata(metadata, ["Name"]);

		expect(result.map((m) => m.fieldApiName).sort()).toEqual(["Account.Name", "Name", "Owner.Name"]);
	});

	it("returns the metadata unchanged when no allowlist is given", () => {
		const metadata = [field("Name"), field("Industry")];
		expect(filterFieldMetadata(metadata)).toBe(metadata);
	});
});
