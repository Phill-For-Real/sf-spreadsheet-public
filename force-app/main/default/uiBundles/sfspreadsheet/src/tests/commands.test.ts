import { beforeEach, describe, expect, it } from "vitest";
import { applyBulkEdit, clearCells } from "../editing/commands";
import { useDraftStore, buildFieldKey } from "../editing/draftStore";
import type { FieldMetadata } from "../types/record";

const EDITABLE_METADATA: FieldMetadata = { objectApiName: "Opportunity", fieldApiName: "StageName", label: "Stage", dataType: "picklist", updateable: true, calculated: false, required: true };
const READONLY_METADATA: FieldMetadata = { objectApiName: "Opportunity", fieldApiName: "LastModifiedDate", label: "Last Modified", dataType: "datetime", updateable: false, calculated: true, required: false };

describe("commands: applyBulkEdit", () => {
	beforeEach(() => {
		useDraftStore.setState({ records: new Map(), fieldMetadata: new Map(), drafts: new Map(), rowStatus: new Map(), undoStack: [], redoStack: [] });
	});

	it("applies every edit and undoes all of them as a single step", () => {
		const keys = [buildFieldKey("Opportunity", "006MOCK1", "StageName"), buildFieldKey("Opportunity", "006MOCK2", "StageName")];
		applyBulkEdit(keys.map((key) => ({ key, value: "Closed Won" })), "Bulk stage update");

		for (const key of keys) {
			expect(useDraftStore.getState().getCellValue(key).value).toBe("Closed Won");
		}

		useDraftStore.getState().undo();

		for (const key of keys) {
			expect(useDraftStore.getState().getCellValue(key).isDirty).toBe(false);
		}
	});

	it("does nothing when given an empty edit list", () => {
		applyBulkEdit([], "No-op");
		expect(useDraftStore.getState().draftCount()).toBe(0);
	});
});

describe("commands: clearCells", () => {
	beforeEach(() => {
		useDraftStore.setState({ records: new Map(), fieldMetadata: new Map(), drafts: new Map(), rowStatus: new Map(), undoStack: [], redoStack: [] });
		useDraftStore.getState().setFieldMetadata("Opportunity", [EDITABLE_METADATA, READONLY_METADATA]);
	});

	it("clears an editable cell to null but leaves a read-only/calculated cell untouched", () => {
		const editableKey = buildFieldKey("Opportunity", "006MOCK1", "StageName");
		const readonlyKey = buildFieldKey("Opportunity", "006MOCK1", "LastModifiedDate");

		clearCells([editableKey, readonlyKey]);

		expect(useDraftStore.getState().getCellValue(editableKey).value).toBeNull();
		expect(useDraftStore.getState().getCellValue(readonlyKey).isDirty).toBe(false);
	});
});
