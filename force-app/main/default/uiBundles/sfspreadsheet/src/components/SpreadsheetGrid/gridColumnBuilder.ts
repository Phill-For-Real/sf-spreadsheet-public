import type { ColDef } from "ag-grid-community";
import type { FieldMetadata } from "../../types/record";
import { useDraftStore } from "../../editing/draftStore";

export interface SpreadsheetRowData {
	objectApiName: string;
	recordId: string;
}

/** AG Grid value formatter for currency fields, matching Salesforce's default USD display convention. */
function formatCurrency(value: unknown): string {
	if (value === null || value === undefined || value === "") return "";
	const num = Number(value);
	if (Number.isNaN(num)) return String(value);
	return num.toLocaleString(undefined, { style: "currency", currency: "USD" });
}

function formatPercent(value: unknown): string {
	if (value === null || value === undefined || value === "") return "";
	return `${value}%`;
}

function formatDate(value: unknown): string {
	if (!value || typeof value !== "string") return "";
	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime())) return String(value);
	return parsed.toLocaleDateString();
}

function formatDateTime(value: unknown): string {
	if (!value || typeof value !== "string") return "";
	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime())) return String(value);
	return parsed.toLocaleString();
}

/**
 * Builds one AG Grid `ColDef` from this app's `FieldMetadata`. The grid's
 * value getter/setter read and write through the draft store (not raw row
 * data), which is what makes "draft values displayed over original values"
 * and "no API request per cell edit" work: AG Grid thinks it's editing
 * normal row data, but every read/write is actually going through
 * `useDraftStore`, keyed by the row's object + record ID + this field.
 *
 * Read-only cells set `editable: false` so AG Grid's own double-click/Enter
 * edit affordances never activate for them — this is enforced at the grid
 * level, not just in validation, per the requirement that read-only cells
 * must never enter edit mode.
 */
export function buildColumnDef(metadata: FieldMetadata): ColDef<SpreadsheetRowData> {
	const isEditable = metadata.updateable && !metadata.calculated;

	const base: ColDef<SpreadsheetRowData> = {
		colId: metadata.fieldApiName,
		headerName: metadata.label,
		editable: isEditable,
		resizable: true,
		sortable: true,
		filter: false,
		minWidth: 140,
		cellClass: (params) => {
			const classes: string[] = [];
			if (!isEditable) classes.push("spreadsheet-cell--readonly");
			if (params.data) {
				const cell = useDraftStore
					.getState()
					.getCellValue({ objectApiName: params.data.objectApiName, recordId: params.data.recordId, fieldApiName: metadata.fieldApiName });
				if (cell.isDirty) classes.push("spreadsheet-cell--dirty");
				if (cell.errors.length > 0) classes.push("spreadsheet-cell--error");
			}
			return classes;
		},
		valueGetter: (params) => {
			if (!params.data) return null;
			const cell = useDraftStore
				.getState()
				.getCellValue({ objectApiName: params.data.objectApiName, recordId: params.data.recordId, fieldApiName: metadata.fieldApiName });
			return cell.value;
		},
		valueSetter: (params) => {
			if (!params.data || !isEditable) return false;
			const key = { objectApiName: params.data.objectApiName, recordId: params.data.recordId, fieldApiName: metadata.fieldApiName };
			useDraftStore.getState().setCellValue(key, params.newValue);
			return true;
		},
		tooltipValueGetter: (params) => {
			if (!params.data) return undefined;
			const cell = useDraftStore
				.getState()
				.getCellValue({ objectApiName: params.data.objectApiName, recordId: params.data.recordId, fieldApiName: metadata.fieldApiName });
			return cell.errors.length > 0 ? cell.errors.join(" ") : undefined;
		},
	};

	switch (metadata.dataType) {
		case "currency":
			return { ...base, valueFormatter: (p) => formatCurrency(p.value), cellEditor: "agNumberCellEditor", type: "rightAligned" };
		case "percent":
			return { ...base, valueFormatter: (p) => formatPercent(p.value), cellEditor: "agNumberCellEditor", type: "rightAligned" };
		case "number":
			return { ...base, cellEditor: "agNumberCellEditor", type: "rightAligned" };
		case "date":
			return { ...base, valueFormatter: (p) => formatDate(p.value), cellEditor: "agDateCellEditor" };
		case "datetime":
			return { ...base, valueFormatter: (p) => formatDateTime(p.value), editable: false };
		case "boolean":
			return { ...base, cellEditor: "agCheckboxCellEditor", cellRenderer: "agCheckboxCellRenderer" };
		case "picklist": {
			const options = metadata.picklistValues?.filter((o) => o.active).map((o) => o.value) ?? [];
			return {
				...base,
				cellEditor: "agSelectCellEditor",
				cellEditorParams: { values: options },
			};
		}
		case "textarea":
			return { ...base, cellEditor: "agLargeTextCellEditor" };
		default:
			return base;
	}
}

export function buildColumnDefs(metadataList: FieldMetadata[]): ColDef<SpreadsheetRowData>[] {
	return metadataList.map(buildColumnDef);
}
