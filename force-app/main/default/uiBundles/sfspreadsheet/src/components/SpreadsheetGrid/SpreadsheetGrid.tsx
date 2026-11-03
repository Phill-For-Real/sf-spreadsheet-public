import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AgGridReact } from "ag-grid-react";
import type { ColDef, GridApi, GridReadyEvent, RowSelectedEvent, SelectionChangedEvent } from "ag-grid-community";
import type { FieldMetadata } from "../../types/record";
import type { BuildColumnDefsOptions, SpreadsheetRowData } from "./gridColumnBuilder";
import { buildColumnDefs } from "./gridColumnBuilder";
import { ensureGridModulesRegistered } from "./gridSetup";
import { spreadsheetGridTheme } from "./gridTheme";
import { useDraftStore } from "../../editing/draftStore";

ensureGridModulesRegistered();

export interface SpreadsheetGridProps {
	rowData: SpreadsheetRowData[];
	fieldMetadata: FieldMetadata[];
	loading: boolean;
	columnOptions?: BuildColumnDefsOptions;
	onSelectionChanged?: (selectedRows: SpreadsheetRowData[]) => void;
	onGridReady?: (api: GridApi<SpreadsheetRowData>) => void;
	/** Set false to hide the row-selection checkbox column for a use case with no bulk action to gate on it. Defaults to true. */
	rowSelectionEnabled?: boolean;
}

/**
 * The generic flat-record spreadsheet grid: rows=records, columns=fields,
 * every cell routed through the draft store (see gridColumnBuilder.tsx).
 * This component has no Salesforce- or object-specific logic — it receives
 * plain row identities (`{objectApiName, recordId}`) and field metadata, so
 * it's shared unchanged across every use case built on this foundation.
 *
 * Uses AG Grid Community's native multi-row checkbox selection for every
 * "select rows, apply one bulk action" signature feature — pass
 * `rowSelectionEnabled={false}` for a use case with no such action (e.g.
 * Forecast Adjustment Studio, whose bulk editing already happens by typing
 * into cells directly, not by selecting rows first). Cell-range
 * selection and clipboard paste (Enterprise-only features the deleted flat
 * grid once hand-rolled) are intentionally not reintroduced here — no
 * current use case needs pasting a block of cells, and adding that
 * complexity back with zero demand isn't worth it; a future use case that
 * genuinely needs it is a scoped follow-up, not foundation work.
 */
export function SpreadsheetGrid({
	rowData,
	fieldMetadata,
	loading,
	columnOptions,
	onSelectionChanged,
	onGridReady,
	rowSelectionEnabled = true,
}: SpreadsheetGridProps) {
	const gridApiRef = useRef<GridApi<SpreadsheetRowData> | null>(null);
	const [gridApi, setGridApi] = useState<GridApi<SpreadsheetRowData> | null>(null);

	const columnDefs: ColDef<SpreadsheetRowData>[] = useMemo(() => buildColumnDefs(fieldMetadata, columnOptions), [fieldMetadata, columnOptions]);

	const handleGridReady = useCallback(
		(event: GridReadyEvent<SpreadsheetRowData>) => {
			gridApiRef.current = event.api;
			setGridApi(event.api);
			onGridReady?.(event.api);
		},
		[onGridReady],
	);

	const handleSelectionChanged = useCallback(
		(event: SelectionChangedEvent<SpreadsheetRowData> | RowSelectedEvent<SpreadsheetRowData>) => {
			if (!onSelectionChanged) return;
			const selected = event.api.getSelectedRows();
			onSelectionChanged(selected);
		},
		[onSelectionChanged],
	);

	const drafts = useDraftStore((s) => s.drafts);

	// AG Grid's own change detection doesn't know that a Zustand store update
	// (not a rowData/columnDefs change) means cell values changed — every
	// column's valueGetter reads straight from `useDraftStore` (see
	// gridColumnBuilder.tsx). So on every draft mutation we force AG Grid to
	// re-pull values and re-evaluate cellClass for the dirty/error highlight.
	useEffect(() => {
		gridApi?.refreshCells({ force: true });
	}, [gridApi, drafts]);

	// AG Grid diffs incoming columnDefs by colId and does not know that an
	// unchanged colId's valueGetter/cellClass closure now reads different
	// external data (e.g. buildRuleFlagsColumn's getViolations closing over a
	// violations map that was still empty on an earlier render — the common
	// case for a use case whose rule set depends on something other than
	// draftStore, like an async duplicate-detection rule computed from the
	// full loaded dataset). Re-run that fresh closure once columnDefs itself
	// changes, the same way the drafts effect above does for field columns.
	useEffect(() => {
		gridApi?.refreshCells({ force: true });
	}, [gridApi, columnDefs]);

	return (
		<div className="h-full w-full" role="grid" aria-label="Spreadsheet data grid">
			<AgGridReact<SpreadsheetRowData>
				theme={spreadsheetGridTheme}
				rowData={rowData}
				columnDefs={columnDefs}
				getRowId={(params) => `${params.data.objectApiName}:${params.data.recordId}`}
				rowSelection={rowSelectionEnabled ? { mode: "multiRow", checkboxes: true, headerCheckbox: true } : undefined}
				onGridReady={handleGridReady}
				onSelectionChanged={handleSelectionChanged}
				loading={loading}
				animateRows={false}
				tabToNextCell={(params) => params.nextCellPosition ?? false}
				stopEditingWhenCellsLoseFocus
				singleClickEdit={false}
				enableCellTextSelection={false}
				headerHeight={36}
				rowHeight={32}
			/>
		</div>
	);
}

export type { SpreadsheetRowData };
