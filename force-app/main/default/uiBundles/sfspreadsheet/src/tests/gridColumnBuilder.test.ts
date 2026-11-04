import { beforeEach, describe, expect, it } from "vitest";
import type { CellClassParams, EditableCallbackParams, ValueGetterParams, ValueSetterParams } from "ag-grid-community";
import { useDraftStore, buildFieldKey } from "../editing/draftStore";
import { buildColumnDef, buildColumnDefs, type SpreadsheetRowData } from "../components/SpreadsheetGrid/gridColumnBuilder";
import type { FieldMetadata } from "../types/record";

const OPP_NAME_METADATA: FieldMetadata = { objectApiName: "Opportunity", fieldApiName: "Name", label: "Opportunity Name", dataType: "string", updateable: true, calculated: false, required: true };
const OPP_STAGE_METADATA: FieldMetadata = {
	objectApiName: "Opportunity",
	fieldApiName: "StageName",
	label: "Stage",
	dataType: "picklist",
	updateable: true,
	calculated: false,
	required: true,
	picklistValues: [{ value: "Qualification", label: "Qualification", active: true, defaultValue: false }],
};
const ACCOUNT_OWNER_METADATA: FieldMetadata = { objectApiName: "Account", fieldApiName: "Owner.Name", label: "Owner", dataType: "string", updateable: false, calculated: false, required: false };
const CASE_OWNER_ID_METADATA: FieldMetadata = { objectApiName: "Case", fieldApiName: "OwnerId", label: "Owner", dataType: "reference", updateable: true, calculated: false, required: true, referenceToObject: "User" };

function makeParams<T extends object>(data: SpreadsheetRowData | undefined, extra: T = {} as T) {
	return { data, ...extra } as unknown as T & { data: SpreadsheetRowData | undefined };
}

describe("gridColumnBuilder: buildColumnDef", () => {
	beforeEach(() => {
		useDraftStore.setState({ records: new Map(), fieldMetadata: new Map(), drafts: new Map(), rowStatus: new Map(), undoStack: [], redoStack: [] });
	});

	it("reads and writes through the draft store keyed by the row's own objectApiName/recordId", () => {
		const colDef = buildColumnDef(OPP_NAME_METADATA);
		const row: SpreadsheetRowData = { objectApiName: "Opportunity", recordId: "006MOCK1" };

		const valueSetter = colDef.valueSetter as (params: ValueSetterParams<SpreadsheetRowData>) => boolean;
		const valueGetter = colDef.valueGetter as (params: ValueGetterParams<SpreadsheetRowData>) => unknown;

		const setterParams = makeParams(row, { newValue: "Renamed Deal" }) as unknown as ValueSetterParams<SpreadsheetRowData>;
		expect(valueSetter(setterParams)).toBe(true);

		const getterParams = makeParams(row) as unknown as ValueGetterParams<SpreadsheetRowData>;
		expect(valueGetter(getterParams)).toBe("Renamed Deal");

		const cell = useDraftStore.getState().getCellValue(buildFieldKey("Opportunity", "006MOCK1", "Name"));
		expect(cell.isDirty).toBe(true);
	});

	it("renders blank and non-editable for a row from a DIFFERENT object than this column's metadata (heterogeneous-row support)", () => {
		const colDef = buildColumnDef(OPP_NAME_METADATA);
		const taskRow: SpreadsheetRowData = { objectApiName: "Task", recordId: "00TMOCK1" };

		const valueGetter = colDef.valueGetter as (params: ValueGetterParams<SpreadsheetRowData>) => unknown;
		const valueSetter = colDef.valueSetter as (params: ValueSetterParams<SpreadsheetRowData>) => boolean;
		const editableFn = colDef.editable as (params: EditableCallbackParams<SpreadsheetRowData>) => boolean;
		const cellClassFn = colDef.cellClass as (params: CellClassParams<SpreadsheetRowData>) => string[];

		const getterParams = makeParams(taskRow) as unknown as ValueGetterParams<SpreadsheetRowData>;
		expect(valueGetter(getterParams)).toBeNull();

		expect(editableFn(makeParams(taskRow) as unknown as EditableCallbackParams<SpreadsheetRowData>)).toBe(false);

		const setterParams = makeParams(taskRow, { newValue: "should not apply" }) as unknown as ValueSetterParams<SpreadsheetRowData>;
		expect(valueSetter(setterParams)).toBe(false);

		expect(cellClassFn(makeParams(taskRow) as unknown as CellClassParams<SpreadsheetRowData>)).toEqual(["spreadsheet-cell--inapplicable"]);
	});

	it("never allows editing a read-only (updateable: false) field even for a matching row", () => {
		const colDef = buildColumnDef(ACCOUNT_OWNER_METADATA);
		const accountRow: SpreadsheetRowData = { objectApiName: "Account", recordId: "001MOCK1" };

		const editableFn = colDef.editable as (params: EditableCallbackParams<SpreadsheetRowData>) => boolean;
		expect(editableFn(makeParams(accountRow) as unknown as EditableCallbackParams<SpreadsheetRowData>)).toBe(false);
	});

	it("configures a picklist field with agSelectCellEditor and the active picklist values", () => {
		const colDef = buildColumnDef(OPP_STAGE_METADATA);
		expect(colDef.cellEditor).toBe("agSelectCellEditor");
		expect(colDef.cellEditorParams).toEqual({ values: ["Qualification"] });
	});

	it("formats a reference field (e.g. OwnerId) using the cell's own displayValue, not the raw Id — regression guard for Support Queue Load Balancer / Bulk Record Ownership Manager showing a raw User/Group Id", () => {
		useDraftStore.getState().loadRecords([
			{ key: { objectApiName: "Case", recordId: "500MOCK1" }, fields: { OwnerId: { value: "005MOCK000000011AAA", displayValue: "Dana Whitfield" } } },
		]);
		const colDef = buildColumnDef(CASE_OWNER_ID_METADATA);
		const row: SpreadsheetRowData = { objectApiName: "Case", recordId: "500MOCK1" };

		const valueFormatter = colDef.valueFormatter as (params: { data: SpreadsheetRowData | undefined; value: unknown }) => string;
		expect(valueFormatter(makeParams(row, { value: "005MOCK000000011AAA" }))).toBe("Dana Whitfield");
	});

	it("falls back to the raw value for a reference field with no displayValue yet", () => {
		const colDef = buildColumnDef(CASE_OWNER_ID_METADATA);
		const row: SpreadsheetRowData = { objectApiName: "Case", recordId: "500MOCK2" };

		const valueFormatter = colDef.valueFormatter as (params: { data: SpreadsheetRowData | undefined; value: unknown }) => string;
		expect(valueFormatter(makeParams(row, { value: "005MOCK000000099AAA" }))).toBe("005MOCK000000099AAA");
	});
});

describe("gridColumnBuilder: buildColumnDefs", () => {
	beforeEach(() => {
		useDraftStore.setState({ records: new Map(), fieldMetadata: new Map(), drafts: new Map(), rowStatus: new Map(), undoStack: [], redoStack: [] });
	});

	it("prepends extraColumns before the field columns", () => {
		const flagColumn = { colId: "__flags", headerName: "Flags" };
		const colDefs = buildColumnDefs([OPP_NAME_METADATA], { extraColumns: [flagColumn] });
		expect(colDefs[0]).toBe(flagColumn);
		expect(colDefs[1].colId).toBe("Opportunity.Name");
	});

	it("merges overridesByField onto the matching field's generic colDef without a caller needing to fork buildColumnDef", () => {
		const colDefs = buildColumnDefs([OPP_NAME_METADATA], {
			overridesByField: { Name: { cellClass: () => ["custom-highlight"] } },
		});
		const nameCol = colDefs.find((c) => c.colId === "Opportunity.Name")!;
		const cellClassFn = nameCol.cellClass as () => string[];
		expect(cellClassFn()).toEqual(["custom-highlight"]);
	});
});
