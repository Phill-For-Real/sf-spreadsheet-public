import { beforeEach, describe, expect, it } from "vitest";
import { useDraftStore } from "../editing/draftStore";
import type { LoadedRecord, FieldMetadata } from "../types/record";

const OPP_METADATA: FieldMetadata[] = [
	{ objectApiName: "Opportunity", fieldApiName: "Name", label: "Opportunity Name", dataType: "string", updateable: true, calculated: false, required: true, length: 120 },
	{ objectApiName: "Opportunity", fieldApiName: "Amount", label: "Amount", dataType: "currency", updateable: true, calculated: false, required: false },
	{ objectApiName: "Opportunity", fieldApiName: "LastModifiedDate", label: "Last Modified Date", dataType: "datetime", updateable: false, calculated: false, required: false },
];

const RECORD: LoadedRecord = {
	key: { objectApiName: "Opportunity", recordId: "006000000000001" },
	lastModifiedDate: "2026-01-01T00:00:00.000Z",
	fields: {
		Name: { value: "Acme Deal", displayValue: "Acme Deal" },
		Amount: { value: 1000, displayValue: "$1,000.00" },
		LastModifiedDate: { value: "2026-01-01T00:00:00.000Z", displayValue: "1/1/2026" },
	},
};

function resetStore() {
	useDraftStore.setState({
		records: new Map(),
		fieldMetadata: new Map(),
		drafts: new Map(),
		rowStatus: new Map(),
		undoStack: [],
		redoStack: [],
	});
	useDraftStore.getState().loadRecords([RECORD]);
	useDraftStore.getState().setFieldMetadata("Opportunity", OPP_METADATA);
}

describe("draftStore", () => {
	beforeEach(resetStore);

	it("editing one cell creates exactly one draft change", () => {
		const key = { objectApiName: "Opportunity", recordId: RECORD.key.recordId, fieldApiName: "Amount" };
		useDraftStore.getState().setCellValue(key, 2000);

		expect(useDraftStore.getState().draftCount()).toBe(1);
		expect(useDraftStore.getState().getCellValue(key).value).toBe(2000);
		expect(useDraftStore.getState().getCellValue(key).isDirty).toBe(true);
	});

	it("editing a cell back to its original value removes the pending change", () => {
		const key = { objectApiName: "Opportunity", recordId: RECORD.key.recordId, fieldApiName: "Amount" };
		useDraftStore.getState().setCellValue(key, 2000);
		expect(useDraftStore.getState().draftCount()).toBe(1);

		useDraftStore.getState().setCellValue(key, 1000);
		expect(useDraftStore.getState().draftCount()).toBe(0);
		expect(useDraftStore.getState().getCellValue(key).isDirty).toBe(false);
	});

	it("rejects edits to a read-only field with a validation error instead of silently accepting them", () => {
		const key = { objectApiName: "Opportunity", recordId: RECORD.key.recordId, fieldApiName: "LastModifiedDate" };
		useDraftStore.getState().setCellValue(key, "2026-05-01T00:00:00.000Z");

		const cell = useDraftStore.getState().getCellValue(key);
		expect(cell.errors.length).toBeGreaterThan(0);
		expect(useDraftStore.getState().errorCount()).toBe(1);
	});

	it("undo restores the prior value and redo re-applies the edit", () => {
		const key = { objectApiName: "Opportunity", recordId: RECORD.key.recordId, fieldApiName: "Amount" };
		useDraftStore.getState().setCellValue(key, 2000);
		expect(useDraftStore.getState().getCellValue(key).value).toBe(2000);

		useDraftStore.getState().undo();
		expect(useDraftStore.getState().getCellValue(key).value).toBe(1000);
		expect(useDraftStore.getState().draftCount()).toBe(0);

		useDraftStore.getState().redo();
		expect(useDraftStore.getState().getCellValue(key).value).toBe(2000);
	});

	it("required field left empty produces a validation error and blocks save eligibility", () => {
		const key = { objectApiName: "Opportunity", recordId: RECORD.key.recordId, fieldApiName: "Name" };
		useDraftStore.getState().setCellValue(key, "");

		const cell = useDraftStore.getState().getCellValue(key);
		expect(cell.errors.length).toBeGreaterThan(0);
	});

	it("markSaved clears only the drafts for successful records and advances their baseline", () => {
		const key1 = { objectApiName: "Opportunity", recordId: RECORD.key.recordId, fieldApiName: "Amount" };
		useDraftStore.getState().setCellValue(key1, 5000);

		const refreshed: LoadedRecord = {
			...RECORD,
			fields: { ...RECORD.fields, Amount: { value: 5000, displayValue: "$5,000.00" } },
		};

		useDraftStore.getState().markSaved([RECORD.key], [refreshed]);

		expect(useDraftStore.getState().draftCount()).toBe(0);
		expect(useDraftStore.getState().getCellValue(key1).value).toBe(5000);
		expect(useDraftStore.getState().getCellValue(key1).isDirty).toBe(false);
	});

	it("markSaved with no successes preserves drafts for a failed record", () => {
		const key = { objectApiName: "Opportunity", recordId: RECORD.key.recordId, fieldApiName: "Amount" };
		useDraftStore.getState().setCellValue(key, 5000);

		useDraftStore.getState().markSaved([], []);

		expect(useDraftStore.getState().draftCount()).toBe(1);
		expect(useDraftStore.getState().getCellValue(key).value).toBe(5000);
	});

	it("markSaved with zero successes preserves undo/redo history — regression test for autosave: a save attempt where every record fails commits nothing, so it must not cross the 'committed write' history boundary and wipe undo state", () => {
		const key = { objectApiName: "Opportunity", recordId: RECORD.key.recordId, fieldApiName: "Amount" };
		useDraftStore.getState().setCellValue(key, 5000);
		expect(useDraftStore.getState().canUndo()).toBe(true);

		useDraftStore.getState().markSaved([], []);

		expect(useDraftStore.getState().canUndo()).toBe(true);
		useDraftStore.getState().undo();
		expect(useDraftStore.getState().getCellValue(key).value).toBe(1000);
	});

	it("markSaved with at least one success still clears undo/redo history, same as before", () => {
		const key = { objectApiName: "Opportunity", recordId: RECORD.key.recordId, fieldApiName: "Amount" };
		useDraftStore.getState().setCellValue(key, 5000);
		expect(useDraftStore.getState().canUndo()).toBe(true);

		const refreshed: LoadedRecord = {
			...RECORD,
			fields: { ...RECORD.fields, Amount: { value: 5000, displayValue: "$5,000.00" } },
		};
		useDraftStore.getState().markSaved([RECORD.key], [refreshed]);

		expect(useDraftStore.getState().canUndo()).toBe(false);
	});
});
