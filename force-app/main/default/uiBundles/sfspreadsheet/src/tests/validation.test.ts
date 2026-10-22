import { describe, expect, it } from "vitest";
import { validateFieldValue, coerceValueForField } from "../editing/validation";
import type { FieldMetadata } from "../types/record";

describe("validation engine", () => {
	it("flags a required field with an empty value", () => {
		const field: FieldMetadata = {
			objectApiName: "Opportunity",
			fieldApiName: "Name",
			label: "Opportunity Name",
			dataType: "string",
			updateable: true,
			calculated: false,
			required: true,
		};
		expect(validateFieldValue(field, "")).toHaveLength(1);
		expect(validateFieldValue(field, "Acme Deal")).toHaveLength(0);
	});

	it("flags text exceeding the field's max length", () => {
		const field: FieldMetadata = {
			objectApiName: "Opportunity",
			fieldApiName: "Name",
			label: "Opportunity Name",
			dataType: "string",
			updateable: true,
			calculated: false,
			required: false,
			length: 5,
		};
		expect(validateFieldValue(field, "too long value")).toHaveLength(1);
		expect(validateFieldValue(field, "ok")).toHaveLength(0);
	});

	it("flags a non-numeric value for a currency field", () => {
		const field: FieldMetadata = {
			objectApiName: "Opportunity",
			fieldApiName: "Amount",
			label: "Amount",
			dataType: "currency",
			updateable: true,
			calculated: false,
			required: false,
		};
		expect(validateFieldValue(field, "not a number")).toHaveLength(1);
		expect(validateFieldValue(field, 500)).toHaveLength(0);
	});

	it("flags a negative currency value", () => {
		const field: FieldMetadata = {
			objectApiName: "Opportunity",
			fieldApiName: "Amount",
			label: "Amount",
			dataType: "currency",
			updateable: true,
			calculated: false,
			required: false,
		};
		expect(validateFieldValue(field, -5)).toHaveLength(1);
	});

	it("flags a percent value outside 0-100", () => {
		const field: FieldMetadata = {
			objectApiName: "Opportunity",
			fieldApiName: "Probability",
			label: "Probability",
			dataType: "percent",
			updateable: true,
			calculated: false,
			required: false,
		};
		expect(validateFieldValue(field, 150)).toHaveLength(1);
		expect(validateFieldValue(field, 50)).toHaveLength(0);
	});

	it("flags an invalid date string", () => {
		const field: FieldMetadata = {
			objectApiName: "Opportunity",
			fieldApiName: "CloseDate",
			label: "Close Date",
			dataType: "date",
			updateable: true,
			calculated: false,
			required: false,
		};
		expect(validateFieldValue(field, "not-a-date")).toHaveLength(1);
		expect(validateFieldValue(field, "2026-03-15")).toHaveLength(0);
	});

	it("flags a picklist value that isn't one of the available options", () => {
		const field: FieldMetadata = {
			objectApiName: "Opportunity",
			fieldApiName: "StageName",
			label: "Stage",
			dataType: "picklist",
			updateable: true,
			calculated: false,
			required: false,
			picklistValues: [{ value: "Prospecting", label: "Prospecting", active: true, defaultValue: true }],
		};
		expect(validateFieldValue(field, "Not A Stage")).toHaveLength(1);
		expect(validateFieldValue(field, "Prospecting")).toHaveLength(0);
	});

	it("flags an inactive picklist value even if it's technically a known option", () => {
		const field: FieldMetadata = {
			objectApiName: "Opportunity",
			fieldApiName: "StageName",
			label: "Stage",
			dataType: "picklist",
			updateable: true,
			calculated: false,
			required: false,
			picklistValues: [{ value: "Retired Stage", label: "Retired Stage", active: false, defaultValue: false }],
		};
		expect(validateFieldValue(field, "Retired Stage")).toHaveLength(1);
	});

	it("rejects edits to a read-only or calculated field regardless of value", () => {
		const readonly: FieldMetadata = {
			objectApiName: "Opportunity",
			fieldApiName: "Owner.Name",
			label: "Opportunity Owner",
			dataType: "string",
			updateable: false,
			calculated: false,
			required: false,
		};
		expect(validateFieldValue(readonly, "Someone Else")).toHaveLength(1);

		const calculated: FieldMetadata = { ...readonly, updateable: true, calculated: true };
		expect(validateFieldValue(calculated, "value")).toHaveLength(1);
	});

	it("rejects unsupported field types", () => {
		const field: FieldMetadata = {
			objectApiName: "Opportunity",
			fieldApiName: "SomeMultiPicklist",
			label: "Some Field",
			dataType: "unsupported",
			updateable: true,
			calculated: false,
			required: false,
		};
		expect(validateFieldValue(field, "anything")).toHaveLength(1);
	});

	it("allows an empty, non-required field without error", () => {
		const field: FieldMetadata = {
			objectApiName: "Opportunity",
			fieldApiName: "NextStep",
			label: "Next Step",
			dataType: "string",
			updateable: true,
			calculated: false,
			required: false,
		};
		expect(validateFieldValue(field, "")).toHaveLength(0);
	});
});

describe("coerceValueForField", () => {
	const amountField: FieldMetadata = {
		objectApiName: "Opportunity",
		fieldApiName: "Amount",
		label: "Amount",
		dataType: "currency",
		updateable: true,
		calculated: false,
		required: false,
	};

	it("strips currency symbols and thousands separators", () => {
		const result = coerceValueForField(amountField, "$1,234.56");
		expect(result).toEqual({ ok: true, value: 1234.56 });
	});

	it("fails for non-numeric input", () => {
		const result = coerceValueForField(amountField, "abc");
		expect(result.ok).toBe(false);
	});

	it("maps a picklist label back to its underlying value", () => {
		const field: FieldMetadata = {
			objectApiName: "Opportunity",
			fieldApiName: "StageName",
			label: "Stage",
			dataType: "picklist",
			updateable: true,
			calculated: false,
			required: false,
			picklistValues: [{ value: "Closed Won", label: "Closed Won", active: true, defaultValue: false }],
		};
		expect(coerceValueForField(field, "Closed Won")).toEqual({ ok: true, value: "Closed Won" });
	});
});
