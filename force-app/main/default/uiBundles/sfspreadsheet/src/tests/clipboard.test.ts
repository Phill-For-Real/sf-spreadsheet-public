import { describe, expect, it } from "vitest";
import { parseTsv, toTsv, planPaste, sanitizeForSpreadsheetExport, csvEscapeField } from "../editing/clipboard";
import type { FieldMetadata } from "../types/record";

const NAME_FIELD: FieldMetadata = {
	objectApiName: "Opportunity",
	fieldApiName: "Name",
	label: "Opportunity Name",
	dataType: "string",
	updateable: true,
	calculated: false,
	required: true,
};

const AMOUNT_FIELD: FieldMetadata = {
	objectApiName: "Opportunity",
	fieldApiName: "Amount",
	label: "Amount",
	dataType: "currency",
	updateable: true,
	calculated: false,
	required: false,
};

const CLOSE_DATE_FIELD: FieldMetadata = {
	objectApiName: "Opportunity",
	fieldApiName: "CloseDate",
	label: "Close Date",
	dataType: "date",
	updateable: true,
	calculated: false,
	required: true,
};

const READONLY_OWNER_FIELD: FieldMetadata = {
	objectApiName: "Opportunity",
	fieldApiName: "Owner.Name",
	label: "Opportunity Owner",
	dataType: "string",
	updateable: false,
	calculated: false,
	required: false,
};

function metadataLookup(fields: FieldMetadata[]) {
	return (objectApiName: string, fieldApiName: string) =>
		fields.find((f) => f.objectApiName === objectApiName && f.fieldApiName === fieldApiName);
}

describe("clipboard: parseTsv / toTsv", () => {
	it("parses tab-separated text copied from a spreadsheet into a 2D grid", () => {
		const text = "Acme\t1000\nGlobex\t2000";
		expect(parseTsv(text)).toEqual([
			["Acme", "1000"],
			["Globex", "2000"],
		]);
	});

	it("drops a trailing empty row produced by a trailing newline on copy", () => {
		const text = "Acme\t1000\n";
		expect(parseTsv(text)).toEqual([["Acme", "1000"]]);
	});

	it("round-trips through toTsv", () => {
		const rows = [["a", "b"], ["c", "d"]];
		expect(parseTsv(toTsv(rows))).toEqual(rows);
	});
});

describe("clipboard: planPaste", () => {
	it("maps pasted rows and columns onto the destination starting at the active cell", () => {
		const tsv = [
			["Renewal Deal", "5000"],
			["Expansion Deal", "7500"],
		];
		const destRows = [
			{ objectApiName: "Opportunity", recordId: "006001" },
			{ objectApiName: "Opportunity", recordId: "006002" },
		];
		const destColumns = [{ fieldApiName: "Name" }, { fieldApiName: "Amount" }];

		const plan = planPaste(tsv, destRows, destColumns, metadataLookup([NAME_FIELD, AMOUNT_FIELD]));

		expect(plan.rejected).toHaveLength(0);
		expect(plan.accepted).toHaveLength(4);
		expect(plan.accepted[0]).toEqual({
			key: { objectApiName: "Opportunity", recordId: "006001", fieldApiName: "Name" },
			value: "Renewal Deal",
		});
		expect(plan.accepted[1]).toEqual({
			key: { objectApiName: "Opportunity", recordId: "006001", fieldApiName: "Amount" },
			value: 5000,
		});
	});

	it("converts numeric and date values to the field's Salesforce type", () => {
		const tsv = [["1,234.50", "2026-03-15"]];
		const destRows = [{ objectApiName: "Opportunity", recordId: "006001" }];
		const destColumns = [{ fieldApiName: "Amount" }, { fieldApiName: "CloseDate" }];

		const plan = planPaste(tsv, destRows, destColumns, metadataLookup([AMOUNT_FIELD, CLOSE_DATE_FIELD]));

		expect(plan.rejected).toHaveLength(0);
		expect(plan.accepted[0].value).toBe(1234.5);
		expect(plan.accepted[1].value).toBe("2026-03-15");
	});

	it("skips read-only fields and reports them as rejected rather than writing them", () => {
		const tsv = [["Jordan Lee"]];
		const destRows = [{ objectApiName: "Opportunity", recordId: "006001" }];
		const destColumns = [{ fieldApiName: "Owner.Name" }];

		const plan = planPaste(tsv, destRows, destColumns, metadataLookup([READONLY_OWNER_FIELD]));

		expect(plan.accepted).toHaveLength(0);
		expect(plan.rejected).toHaveLength(1);
		expect(plan.rejected[0].reason).toContain("read-only");
	});

	it("rejects an invalid pasted value as a validation error without accepting it", () => {
		const tsv = [["not-a-number"]];
		const destRows = [{ objectApiName: "Opportunity", recordId: "006001" }];
		const destColumns = [{ fieldApiName: "Amount" }];

		const plan = planPaste(tsv, destRows, destColumns, metadataLookup([AMOUNT_FIELD]));

		expect(plan.accepted).toHaveLength(0);
		expect(plan.rejected).toHaveLength(1);
		expect(plan.rejected[0].reason).toContain("not a valid");
	});

	it("clamps to available destination rows/columns when the pasted block is larger", () => {
		const tsv = [
			["a", "b", "c"],
			["d", "e", "f"],
		];
		const destRows = [{ objectApiName: "Opportunity", recordId: "006001" }];
		const destColumns = [{ fieldApiName: "Name" }];

		const plan = planPaste(tsv, destRows, destColumns, metadataLookup([NAME_FIELD]));

		expect(plan.accepted).toHaveLength(1);
		expect(plan.accepted[0].value).toBe("a");
	});
});

describe("spreadsheet-formula-injection protection", () => {
	it("prefixes values starting with =, +, -, @ with a single quote", () => {
		expect(sanitizeForSpreadsheetExport("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
		expect(sanitizeForSpreadsheetExport("+1234")).toBe("'+1234");
		expect(sanitizeForSpreadsheetExport("-1234")).toBe("'-1234");
		expect(sanitizeForSpreadsheetExport("@mention")).toBe("'@mention");
	});

	it("leaves ordinary text untouched", () => {
		expect(sanitizeForSpreadsheetExport("Acme Corp")).toBe("Acme Corp");
	});

	it("CSV-escapes fields containing commas or quotes after sanitizing", () => {
		expect(csvEscapeField("Acme, Inc.")).toBe('"Acme, Inc."');
		expect(csvEscapeField('Say "hi"')).toBe('"Say ""hi"""');
		expect(csvEscapeField("=cmd")).toBe("'=cmd");
	});
});
