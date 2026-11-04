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

	describe("discardRecordHistory", () => {
		const OTHER_RECORD_KEY = { objectApiName: "Opportunity", recordId: "006000000000002" };

		it("drops only the given record's own undo/redo entries, leaving an unrelated record's history intact", () => {
			const key = { objectApiName: "Opportunity", recordId: RECORD.key.recordId, fieldApiName: "Amount" };
			const otherKey = { ...OTHER_RECORD_KEY, fieldApiName: "Amount" };

			useDraftStore.getState().setCellValue(key, 5000);
			useDraftStore.getState().setCellValue(otherKey, 9000);
			expect(useDraftStore.getState().canUndo()).toBe(true);

			useDraftStore.getState().discardRecordHistory(RECORD.key);

			// The target record's command is gone — undoing now reaches past it
			// straight to the unrelated record's command instead of restoring
			// the target record's prior value.
			useDraftStore.getState().undo();
			expect(useDraftStore.getState().getCellValue(otherKey).isDirty).toBe(false);
			expect(useDraftStore.getState().getCellValue(key).value).toBe(5000);
			expect(useDraftStore.getState().canUndo()).toBe(false);
		});

		it("strips only the matching entries from a command that touched two different records, leaving the other entry undoable", () => {
			const key = { objectApiName: "Opportunity", recordId: RECORD.key.recordId, fieldApiName: "Amount" };
			const otherKey = { ...OTHER_RECORD_KEY, fieldApiName: "Amount" };

			// Simulate one multi-cell command touching both records at once —
			// setCellValue only ever makes single-field commands, so build the
			// mixed command directly via applyCommand, mirroring how a paste
			// across multiple rows would produce one command with many entries.
			useDraftStore.getState().applyCommand({
				id: "mixed-command",
				label: "Paste",
				before: [
					{ key, value: 1000 },
					{ key: otherKey, value: null },
				],
				after: [
					{ key, value: 5000 },
					{ key: otherKey, value: 9000 },
				],
			});

			useDraftStore.getState().discardRecordHistory(RECORD.key);

			// The command survives (the other record's entry is still on it),
			// but undoing it now only restores the other record — the target
			// record's draft is untouched by the undo.
			useDraftStore.getState().undo();
			expect(useDraftStore.getState().getCellValue(otherKey).isDirty).toBe(false);
			expect(useDraftStore.getState().getCellValue(key).value).toBe(5000);
			expect(useDraftStore.getState().canUndo()).toBe(false);
		});

		it("clears a redo entry for the given record too, not just the undo stack", () => {
			const key = { objectApiName: "Opportunity", recordId: RECORD.key.recordId, fieldApiName: "Amount" };
			useDraftStore.getState().setCellValue(key, 5000);
			useDraftStore.getState().undo();
			expect(useDraftStore.getState().canRedo()).toBe(true);

			useDraftStore.getState().discardRecordHistory(RECORD.key);

			expect(useDraftStore.getState().canRedo()).toBe(false);
		});
	});
});
