import { beforeEach, describe, expect, it } from "vitest";
import { useDraftStore } from "../editing/draftStore";
import { applyBulkEdit, clearCells } from "../editing/commands";
import type { FieldMetadata, LoadedRecord } from "../types/record";

const METADATA: FieldMetadata[] = [
	{ objectApiName: "Opportunity", fieldApiName: "Name", label: "Opportunity Name", dataType: "string", updateable: true, calculated: false, required: true },
	{ objectApiName: "Opportunity", fieldApiName: "Amount", label: "Amount", dataType: "currency", updateable: true, calculated: false, required: false },
];

const RECORDS: LoadedRecord[] = [
	{
		key: { objectApiName: "Opportunity", recordId: "006001" },
		fields: { Name: { value: "Deal A", displayValue: "Deal A" }, Amount: { value: 100, displayValue: "$100" } },
	},
	{
		key: { objectApiName: "Opportunity", recordId: "006002" },
		fields: { Name: { value: "Deal B", displayValue: "Deal B" }, Amount: { value: 200, displayValue: "$200" } },
	},
];

function resetStore() {
	useDraftStore.setState({
		records: new Map(),
		fieldMetadata: new Map(),
		drafts: new Map(),
		rowStatus: new Map(),
		undoStack: [],
		redoStack: [],
	});
	useDraftStore.getState().loadRecords(RECORDS);
	useDraftStore.getState().setFieldMetadata("Opportunity", METADATA);
}

describe("commands: multi-cell paste as one undo-able action", () => {
	beforeEach(resetStore);

	it("applies a multi-cell edit as a single undo step", () => {
		applyBulkEdit(
			[
				{ key: { objectApiName: "Opportunity", recordId: "006001", fieldApiName: "Name" }, value: "Renamed A" },
				{ key: { objectApiName: "Opportunity", recordId: "006002", fieldApiName: "Name" }, value: "Renamed B" },
			],
			"Paste 2 cells",
		);

		expect(useDraftStore.getState().draftCount()).toBe(2);
		expect(useDraftStore.getState().undoStack).toHaveLength(1);

		useDraftStore.getState().undo();

		expect(useDraftStore.getState().draftCount()).toBe(0);
		expect(
			useDraftStore.getState().getCellValue({ objectApiName: "Opportunity", recordId: "006001", fieldApiName: "Name" }).value,
		).toBe("Deal A");
		expect(
			useDraftStore.getState().getCellValue({ objectApiName: "Opportunity", recordId: "006002", fieldApiName: "Name" }).value,
		).toBe("Deal B");
	});

	it("redo re-applies every cell from the paste in one step", () => {
		applyBulkEdit(
			[{ key: { objectApiName: "Opportunity", recordId: "006001", fieldApiName: "Amount" }, value: 999 }],
			"Paste 1 cell",
		);
		useDraftStore.getState().undo();
		useDraftStore.getState().redo();

		expect(
			useDraftStore.getState().getCellValue({ objectApiName: "Opportunity", recordId: "006001", fieldApiName: "Amount" }).value,
		).toBe(999);
	});
});

describe("commands: clearCells", () => {
	beforeEach(resetStore);

	it("clears only editable cells, leaving non-editable ones untouched", () => {
		const readonlyMetadata: FieldMetadata = {
			objectApiName: "Opportunity",
			fieldApiName: "LastModifiedDate",
			label: "Last Modified Date",
			dataType: "datetime",
			updateable: false,
			calculated: false,
			required: false,
		};
		useDraftStore.getState().setFieldMetadata("Opportunity", [...METADATA, readonlyMetadata]);

		clearCells([
			{ objectApiName: "Opportunity", recordId: "006001", fieldApiName: "Name" },
			{ objectApiName: "Opportunity", recordId: "006001", fieldApiName: "LastModifiedDate" },
		]);

		expect(useDraftStore.getState().getCellValue({ objectApiName: "Opportunity", recordId: "006001", fieldApiName: "Name" }).value).toBeNull();
		expect(useDraftStore.getState().draftCount()).toBe(1);
	});
});
