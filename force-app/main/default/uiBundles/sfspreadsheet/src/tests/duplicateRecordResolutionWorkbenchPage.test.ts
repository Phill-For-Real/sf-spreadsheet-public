import { describe, expect, it } from "vitest";
import { resolvePreferredValues } from "../features/duplicateRecordResolutionWorkbench/DuplicateRecordResolutionWorkbenchPage";
import type { LoadedRecord } from "../types/record";

function account(recordId: string, fields: Record<string, unknown>): LoadedRecord {
	const loadedFields: LoadedRecord["fields"] = {};
	for (const [key, value] of Object.entries(fields)) {
		loadedFields[key] = { value, displayValue: String(value) };
	}
	return { key: { objectApiName: "Account", recordId }, fields: loadedFields };
}

describe("DuplicateRecordResolutionWorkbenchPage: resolvePreferredValues", () => {
	it("resolves each preference's chosen recordId to that record's actual field value — not the recordId itself", () => {
		const recordsByKey = new Map([
			["Account:001AAA", account("001AAA", { Name: "Acme Corporation", Phone: "+1-555-0100" })],
			["Account:001BBB", account("001BBB", { Name: "Acme Corp", Phone: "+1-555-0101" })],
		]);
		const preferences = { Name: "001BBB", Phone: "001AAA" };

		const result = resolvePreferredValues(preferences, recordsByKey);

		// Regression: this must never equal the chosen recordId ("001BBB"/"001AAA") —
		// that was a real bug caught during live verification, where the recordId
		// itself got written into the field instead of that record's value.
		expect(result).toEqual({ Name: "Acme Corp", Phone: "+1-555-0100" });
	});

	it("resolves to null when the chosen record isn't in recordsByKey", () => {
		const result = resolvePreferredValues({ Name: "001ZZZ" }, new Map());
		expect(result).toEqual({ Name: null });
	});
});
