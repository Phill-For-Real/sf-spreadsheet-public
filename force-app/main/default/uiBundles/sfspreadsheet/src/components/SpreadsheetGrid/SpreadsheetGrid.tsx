import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AgGridReact } from "ag-grid-react";
import type { CellFocusedEvent, ColDef, GridApi, GridReadyEvent } from "ag-grid-community";
import type { FieldMetadata } from "../../types/record";
import type { SpreadsheetRowData } from "./gridColumnBuilder";
import { buildColumnDefs } from "./gridColumnBuilder";
import { ensureGridModulesRegistered } from "./gridSetup";
import { spreadsheetGridTheme } from "./gridTheme";
import { useCellRangeSelection } from "../../hooks/spreadsheet/useCellRangeSelection";
import { useGridClipboard, type ClipboardFeedback } from "../../hooks/spreadsheet/useGridClipboard";
import { useDraftStore } from "../../editing/draftStore";

ensureGridModulesRegistered();

export interface SpreadsheetGridProps {
	rowData: SpreadsheetRowData[];
	fieldMetadata: FieldMetadata[];
	loading: boolean;
	onSelectionStats: (stats: { selectedCellCount: number }) => void;
	onClipboardFeedback: (feedback: ClipboardFeedback) => void;
	onGridReady?: (api: GridApi<SpreadsheetRowData>) => void;
}

/**
 * The primary spreadsheet-style grid. Thin wrapper around AG Grid Community
 * that wires cell reads/writes to the draft store (see gridColumnBuilder.ts)
 * and layers in range selection + clipboard support that AG Grid Community
 * doesn't include natively (both are Enterprise-only — see gridSetup.ts).
 *
 * This component has no Salesforce- or mock-specific logic: it receives
 * plain row identities (`{objectApiName, recordId}`) and field metadata, so
 * it's reused unchanged for both the Opportunities and Accounts views.
 */
export function SpreadsheetGrid({
	rowData,
	fieldMetadata,
	loading,
	onSelectionStats,
	onClipboardFeedback,
	onGridReady,
}: SpreadsheetGridProps) {
	const gridApiRef = useRef<GridApi<SpreadsheetRowData> | null>(null);
	const [gridApi, setGridApi] = useState<GridApi<SpreadsheetRowData> | null>(null);

	const columnDefs: ColDef<SpreadsheetRowData>[] = useMemo(() => buildColumnDefs(fieldMetadata), [fieldMetadata]);
	const columnOrder = useMemo(() => fieldMetadata.map((f) => f.fieldApiName), [fieldMetadata]);

	const { range, onCellMouseDown, onCellMouseOver, stopDragging, resetAnchor, extendRangeTo } = useCellRangeSelection(
		columnOrder,
	);

	const reportSelectionStats = useCallback(
		(currentRange: typeof range) => {
			if (!currentRange) {
				onSelectionStats({ selectedCellCount: 0 });
				return;
			}
			const rowCount = currentRange.endRow - currentRange.startRow + 1;
			onSelectionStats({ selectedCellCount: rowCount * currentRange.colIds.length });
		},
		[onSelectionStats],
	);

	const { onCellKeyDown } = useGridClipboard(gridApi, range, columnOrder, onClipboardFeedback);

	const handleGridReady = useCallback(
		(event: GridReadyEvent<SpreadsheetRowData>) => {
			gridApiRef.current = event.api;
			setGridApi(event.api);
			onGridReady?.(event.api);
		},
		[onGridReady],
	);

	const handleCellFocused = useCallback(
		(event: CellFocusedEvent<SpreadsheetRowData>) => {
			if (event.rowIndex === null || !event.column || typeof event.column === "string") return;
			const colId = typeof event.column === "string" ? event.column : event.column.getColId();
			const keyboardEvent = window.event as KeyboardEvent | undefined;
			if (keyboardEvent?.shiftKey && (keyboardEvent.key.startsWith("Arrow") || keyboardEvent.key === "Tab")) {
				extendRangeTo(event.rowIndex, colId);
			} else {
				resetAnchor(event.rowIndex, colId);
			}
			reportSelectionStats({ startRow: event.rowIndex, endRow: event.rowIndex, colIds: [colId] });
		},
		[extendRangeTo, resetAnchor, reportSelectionStats],
	);

	const handleMouseUp = useCallback(() => {
		stopDragging();
		reportSelectionStats(range);
	}, [stopDragging, range, reportSelectionStats]);

	const drafts = useDraftStore((s) => s.drafts);

	// AG Grid's own change detection doesn't know that a Zustand store update
	// (not a rowData/columnDefs change) means cell values changed — every
	// column's valueGetter reads straight from `useDraftStore` (see
	// gridColumnBuilder.ts). So on every draft mutation we force AG Grid to
	// re-pull values and re-evaluate cellClass for the dirty/error highlight.
	useEffect(() => {
		gridApi?.refreshCells({ force: true });
	}, [gridApi, drafts]);

	return (
		<div className="h-full w-full" onMouseUp={handleMouseUp} role="grid" aria-label="Spreadsheet data grid">
			<AgGridReact<SpreadsheetRowData>
				theme={spreadsheetGridTheme}
				rowData={rowData}
				columnDefs={columnDefs}
				getRowId={(params) => `${params.data.objectApiName}:${params.data.recordId}`}
				rowSelection={{ mode: "multiRow", checkboxes: true, headerCheckbox: true }}
				suppressRowClickSelection
				onGridReady={handleGridReady}
				onCellMouseDown={onCellMouseDown}
				onCellMouseOver={onCellMouseOver}
				onCellFocused={handleCellFocused}
				onCellKeyDown={onCellKeyDown}
				loading={loading}
				animateRows={false}
				tabToNextCell={(params) => params.nextCellPosition ?? false}
				stopEditingWhenCellsLoseFocus
				singleClickEdit={false}
				suppressMultiRangeSelection
				enableCellTextSelection={false}
				headerHeight={36}
				rowHeight={32}
			/>
		</div>
	);
}

export type { SpreadsheetRowData };
