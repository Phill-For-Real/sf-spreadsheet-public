import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { buildColumnDef } from "../components/SpreadsheetGrid/gridColumnBuilder";
import { validateFieldValue } from "../editing/validation";
import type { FieldMetadata } from "../types/record";

describe("security: inaccessible/read-only fields are never editable", () => {
	it("a field the user cannot update (field-level security) renders as non-editable in the grid", () => {
		const readonlyField: FieldMetadata = {
			objectApiName: "Opportunity",
			fieldApiName: "Owner.Name",
			label: "Opportunity Owner",
			dataType: "string",
			updateable: false,
			calculated: false,
			required: false,
		};
		const colDef = buildColumnDef(readonlyField);
		expect(colDef.editable).toBe(false);
	});

	it("a calculated/formula field is never editable even if updateable happens to be true", () => {
		const calculatedField: FieldMetadata = {
			objectApiName: "Opportunity",
			fieldApiName: "SomeFormula",
			label: "Some Formula",
			dataType: "currency",
			updateable: true,
			calculated: true,
			required: false,
		};
		expect(buildColumnDef(calculatedField).editable).toBe(false);
		expect(validateFieldValue(calculatedField, 100)).toHaveLength(1);
	});

	it("an editable field with full access renders as editable", () => {
		const editableField: FieldMetadata = {
			objectApiName: "Opportunity",
			fieldApiName: "Amount",
			label: "Amount",
			dataType: "currency",
			updateable: true,
			calculated: false,
			required: false,
		};
		expect(buildColumnDef(editableField).editable).toBe(true);
	});
});

describe("security: mock mode never activates in a production build", () => {
	beforeEach(() => {
		vi.resetModules();
	});

	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it("isMockModeActive returns false when PROD is true, regardless of the mock flag", async () => {
		vi.stubEnv("VITE_SPREADSHEET_MOCK_MODE", "1");
		vi.stubEnv("PROD", true);

		const { isMockModeActive } = await import("../data/repositories/createRepository");
		expect(isMockModeActive()).toBe(false);
	});

	it("isMockModeActive returns true in a non-production build when the env flag is set", async () => {
		vi.stubEnv("VITE_SPREADSHEET_MOCK_MODE", "1");
		vi.stubEnv("PROD", false);

		const { isMockModeActive } = await import("../data/repositories/createRepository");
		expect(isMockModeActive()).toBe(true);
	});

	it("isMockModeActive returns false in a non-production build when no flag is set", async () => {
		vi.stubEnv("VITE_SPREADSHEET_MOCK_MODE", "0");
		vi.stubEnv("PROD", false);

		const { isMockModeActive } = await import("../data/repositories/createRepository");
		expect(isMockModeActive()).toBe(false);
	});
});
