import type { ColDef } from "ag-grid-community";
import type { FieldMetadata } from "../../types/record";
import { useDraftStore } from "../../editing/draftStore";
import { mostSevere, type RuleViolation } from "../../editing/rowRules";

/**
 * Generic flat-record row identity. Deliberately carries no field data of
 * its own — every cell's value getter/setter reads/writes through
 * `useDraftStore` by `{objectApiName, recordId, fieldApiName}` (see
 * buildColumnDef below), the same lazy-grid pattern `FinancialStatementGrid`
 * uses for its own (transposed) rows. Rows from DIFFERENT objects can
 * coexist in one grid (e.g. Account rows interleaved with their child Task
 * rows) — each column checks `objectApiName` before reading/writing, so an
 * Account-only column renders blank on a Task row rather than erroring.
 */
export interface SpreadsheetRowData {
	objectApiName: string;
	recordId: string;
}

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

/**
 * Converts a draft-store date value (always a plain `YYYY-MM-DD` ISO
 * string, per `coerceValueForField`'s "date" case in validation.ts) into a
 * `Date` object for AG Grid's native `agDateCellEditor`, which requires
 * `value instanceof Date` to pre-seed its native date input — handed a
 * string, it silently treats the cell as having no current value and opens
 * blank (ag-grid-community's `DateCellEditorInput.getStartValue`).
 */
function toDateEditorValue(value: unknown): Date | null {
	if (!value || typeof value !== "string") return null;
	const parsed = new Date(value);
	return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Converts the `Date` object AG Grid's native date editor commits back
 * (`DateCellEditorInput.getDate()`) into the plain `YYYY-MM-DD` ISO string
 * every other part of this app expects a date field's value to be
 * (`validateFieldValue`, `buildMutation.ts`'s GraphQL serialization) —
 * without this, the draft store would hold a raw `Date` instance that the
 * rest of the app has no handling for.
 */
function fromDateEditorValue(value: unknown): string | null {
	if (value instanceof Date) {
		return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
	}
	return value == null || value === "" ? null : String(value);
}

function formatDateTime(value: unknown): string {
	if (!value || typeof value !== "string") return "";
	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime())) return String(value);
	return parsed.toLocaleString();
}

/**
 * Builds one AG Grid `ColDef` from this app's `FieldMetadata`. Every
 * read/write goes through the draft store keyed by the row's own
 * `objectApiName`/`recordId` plus this column's `fieldApiName` — AG Grid
 * thinks it's editing normal row data, but the actual state lives in
 * `useDraftStore`, which is what makes "draft values displayed over
 * original values" and "no API request per cell edit" work.
 *
 * A row whose `objectApiName` doesn't match this column's own
 * `metadata.objectApiName` renders blank and non-editable for this column —
 * the mechanism that lets heterogeneous rows (e.g. Account + Task) share
 * one grid without every column needing per-row type checks of its own.
 *
 * Read-only cells set `editable: false` so AG Grid's own double-click/Enter
 * edit affordances never activate for them — enforced at the grid level,
 * not just in validation.
 */
export function buildColumnDef(metadata: FieldMetadata): ColDef<SpreadsheetRowData> {
	const isEditable = metadata.updateable && !metadata.calculated;

	const matchesRow = (data: SpreadsheetRowData | undefined): data is SpreadsheetRowData => data?.objectApiName === metadata.objectApiName;

	const base: ColDef<SpreadsheetRowData> = {
		colId: `${metadata.objectApiName}.${metadata.fieldApiName}`,
		headerName: metadata.label,
		editable: (params) => isEditable && matchesRow(params.data),
		resizable: true,
		sortable: true,
		filter: false,
		minWidth: 140,
		cellClass: (params) => {
			if (!matchesRow(params.data)) return ["spreadsheet-cell--inapplicable"];
			const classes: string[] = [];
			if (!isEditable) classes.push("spreadsheet-cell--readonly");
			const cell = useDraftStore.getState().getCellValue({ objectApiName: params.data.objectApiName, recordId: params.data.recordId, fieldApiName: metadata.fieldApiName });
			if (cell.isDirty) classes.push("spreadsheet-cell--dirty");
			if (cell.errors.length > 0) classes.push("spreadsheet-cell--error");
			return classes;
		},
		valueGetter: (params) => {
			if (!matchesRow(params.data)) return null;
			const cell = useDraftStore.getState().getCellValue({ objectApiName: params.data.objectApiName, recordId: params.data.recordId, fieldApiName: metadata.fieldApiName });
			return cell.value;
		},
		valueSetter: (params) => {
			if (!matchesRow(params.data) || !isEditable) return false;
			const key = { objectApiName: params.data.objectApiName, recordId: params.data.recordId, fieldApiName: metadata.fieldApiName };
			useDraftStore.getState().setCellValue(key, params.newValue);
			return true;
		},
		tooltipValueGetter: (params) => {
			if (!matchesRow(params.data)) return undefined;
			const cell = useDraftStore.getState().getCellValue({ objectApiName: params.data.objectApiName, recordId: params.data.recordId, fieldApiName: metadata.fieldApiName });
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
		case "date": {
			// The draft store always holds dates as a plain ISO string, but
			// AG Grid's native agDateCellEditor requires a `Date` instance to
			// pre-seed itself and always commits a `Date` instance back — see
			// toDateEditorValue/fromDateEditorValue above. This column's own
			// valueGetter/valueSetter bridge that mismatch; every other
			// column's base valueGetter/valueSetter deals in plain values
			// (string/number/boolean) with no such bridging needed.
			const dateValueGetter: ColDef<SpreadsheetRowData>["valueGetter"] = (params) => {
				if (!matchesRow(params.data)) return null;
				const cell = useDraftStore.getState().getCellValue({ objectApiName: params.data.objectApiName, recordId: params.data.recordId, fieldApiName: metadata.fieldApiName });
				return toDateEditorValue(cell.value);
			};
			const dateValueSetter: ColDef<SpreadsheetRowData>["valueSetter"] = (params) => {
				if (!matchesRow(params.data) || !isEditable) return false;
				const key = { objectApiName: params.data.objectApiName, recordId: params.data.recordId, fieldApiName: metadata.fieldApiName };
				useDraftStore.getState().setCellValue(key, fromDateEditorValue(params.newValue));
				return true;
			};
			return {
				...base,
				valueGetter: dateValueGetter,
				valueSetter: dateValueSetter,
				valueFormatter: (p) => (p.value instanceof Date ? p.value.toLocaleDateString() : ""),
				cellEditor: "agDateCellEditor",
			};
		}
		case "datetime":
			return { ...base, valueFormatter: (p) => formatDateTime(p.value), editable: false };
		case "boolean":
			return { ...base, cellEditor: "agCheckboxCellEditor", cellRenderer: "agCheckboxCellRenderer" };
		case "picklist": {
			// `o.active !== false` (not `o.active`): the UI API's
			// picklist-values-by-record-type endpoint returns `active: null`
			// for every value on some record types (confirmed live against
			// this org's Master record type, for both Opportunity.StageName
			// and Case.Status) — treating a missing/null flag as "inactive"
			// silently dropped every option, leaving the picklist editor with
			// no values to show at all. A value genuinely marked inactive
			// (`active: false`) is still excluded.
			const options = metadata.picklistValues?.filter((o) => o.active !== false).map((o) => o.value) ?? [];
			return { ...base, cellEditor: "agSelectCellEditor", cellEditorParams: { values: options } };
		}
		case "textarea":
			return { ...base, cellEditor: "agLargeTextCellEditor" };
		case "reference": {
			// The stored value is a related record's Id (e.g. Case.OwnerId
			// pointing at a User or Group) — meaningless shown raw. Salesforce's
			// UI API already resolves a reference field's own displayValue to
			// the related record's name, polymorphic-safe (works for OwnerId's
			// User|Group union with no relationship traversal needed) — read it
			// from the cell directly rather than through AG Grid's
			// valueFormatter `params.value`, which only ever receives whatever
			// valueGetter returned (the raw Id, kept as-is so editing/dirty-
			// tracking still compares real Ids, not display names).
			return {
				...base,
				valueFormatter: (p) => {
					if (!matchesRow(p.data)) return "";
					const cell = useDraftStore.getState().getCellValue({ objectApiName: p.data.objectApiName, recordId: p.data.recordId, fieldApiName: metadata.fieldApiName });
					return cell.displayValue ?? (p.value == null ? "" : String(p.value));
				},
			};
		}
		default:
			return base;
	}
}

export interface BuildColumnDefsOptions {
	/** Extra, non-field columns (e.g. a rule-violation flags column, a drag handle) prepended before the field columns. */
	extraColumns?: ColDef<SpreadsheetRowData>[];
	/** Per-field overrides merged onto that field's generic colDef — the hook signature features use for conditional formatting, variance indicators, etc. Never fork buildColumnDef itself to add a feature; configure it here. */
	overridesByField?: Record<string, Partial<ColDef<SpreadsheetRowData>>>;
}

/** Builds the full column list for a grid: optional extra columns, then one column per field, with any configured per-field overrides merged in. */
export function buildColumnDefs(metadataList: FieldMetadata[], options: BuildColumnDefsOptions = {}): ColDef<SpreadsheetRowData>[] {
	const fieldColumns = metadataList.map((metadata) => {
		const overrides = options.overridesByField?.[metadata.fieldApiName];
		const colDef = buildColumnDef(metadata);
		return overrides ? { ...colDef, ...overrides } : colDef;
	});
	return [...(options.extraColumns ?? []), ...fieldColumns];
}

/**
 * A ready-made "rule violations" indicator column — the shared visual every
 * rule-based use case (Pipeline Hygiene Inspector, Lead Qualification
 * Review, Customer Health Risk Register, Duplicate Record Resolution
 * Workbench) plugs into `buildColumnDefs`'s `extraColumns` rather than each
 * inventing its own flag-cell rendering. `getViolations` maps a grid row
 * back to that use case's own evaluated violations (from
 * `editing/rowRules.ts`'s `evaluateRules`) — the row type it evaluated
 * against doesn't have to be `SpreadsheetRowData` itself, just something
 * `getViolations` can resolve from the row's identity.
 */
export function buildRuleFlagsColumn(getViolations: (row: SpreadsheetRowData) => RuleViolation[]): ColDef<SpreadsheetRowData> {
	return {
		colId: "__ruleFlags",
		headerName: "Flags",
		editable: false,
		sortable: false,
		filter: false,
		resizable: false,
		pinned: "left",
		width: 90,
		cellClass: (params) => {
			if (!params.data) return [];
			const severity = mostSevere(getViolations(params.data));
			return severity ? [`spreadsheet-cell--flag-${severity}`] : [];
		},
		valueGetter: (params) => {
			if (!params.data) return "";
			const violations = getViolations(params.data);
			if (violations.length === 0) return "";
			const severity = mostSevere(violations);
			return severity === "error" ? "⛔" : severity === "warning" ? "⚠️" : "ℹ️";
		},
		tooltipValueGetter: (params) => {
			if (!params.data) return undefined;
			const violations = getViolations(params.data);
			return violations.length > 0 ? violations.map((v) => v.message).join(" ") : undefined;
		},
	};
}
