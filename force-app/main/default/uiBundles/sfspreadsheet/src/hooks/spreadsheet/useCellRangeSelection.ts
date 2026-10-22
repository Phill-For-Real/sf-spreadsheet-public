import { useCallback, useRef, useState } from "react";
import type { CellMouseDownEvent, CellMouseOverEvent } from "ag-grid-community";
import type { SpreadsheetRowData } from "../../components/SpreadsheetGrid/gridColumnBuilder";

export interface CellRangeAnchor {
	rowIndex: number;
	colId: string;
}

export interface CellRange {
	startRow: number;
	endRow: number;
	colIds: string[];
}

/**
 * Tracks a rectangular range of selected cells using only AG Grid Community
 * events (`onCellMouseDown` + `onCellMouseOver` while the mouse button is
 * held, matching standard spreadsheet click-drag selection). AG Grid's
 * built-in range selection (`CellSelectionModule`) is an Enterprise feature
 * (see AGENT.md's licensing notes on "Community-only application code"), so
 * this hook reimplements the minimum needed for multi-cell copy/paste/clear
 * without requiring a license.
 */
export function useCellRangeSelection(columnOrder: string[]) {
	const [range, setRange] = useState<CellRange | null>(null);
	const isDragging = useRef(false);
	const anchor = useRef<CellRangeAnchor | null>(null);

	const computeRange = useCallback(
		(a: CellRangeAnchor, b: CellRangeAnchor): CellRange => {
			const startRow = Math.min(a.rowIndex, b.rowIndex);
			const endRow = Math.max(a.rowIndex, b.rowIndex);
			const aIdx = columnOrder.indexOf(a.colId);
			const bIdx = columnOrder.indexOf(b.colId);
			const startCol = Math.min(aIdx, bIdx);
			const endCol = Math.max(aIdx, bIdx);
			return { startRow, endRow, colIds: columnOrder.slice(startCol, endCol + 1) };
		},
		[columnOrder],
	);

	const onCellMouseDown = useCallback(
		(event: CellMouseDownEvent<SpreadsheetRowData>) => {
			if (event.rowIndex === null || !event.column) return;
			isDragging.current = true;
			anchor.current = { rowIndex: event.rowIndex, colId: event.column.getColId() };
			setRange(computeRange(anchor.current, anchor.current));
		},
		[computeRange],
	);

	const onCellMouseOver = useCallback(
		(event: CellMouseOverEvent<SpreadsheetRowData>) => {
			if (!isDragging.current || !anchor.current || event.rowIndex === null || !event.column) return;
			setRange(computeRange(anchor.current, { rowIndex: event.rowIndex, colId: event.column.getColId() }));
		},
		[computeRange],
	);

	const stopDragging = useCallback(() => {
		isDragging.current = false;
	}, []);

	/** Extends the current range to a target cell using Shift+Arrow / Shift+Click, matching spreadsheet keyboard conventions. */
	const extendRangeTo = useCallback(
		(rowIndex: number, colId: string) => {
			if (!anchor.current) {
				anchor.current = { rowIndex, colId };
			}
			setRange(computeRange(anchor.current, { rowIndex, colId }));
		},
		[computeRange],
	);

	const resetAnchor = useCallback((rowIndex: number, colId: string) => {
		anchor.current = { rowIndex, colId };
		setRange({ startRow: rowIndex, endRow: rowIndex, colIds: [colId] });
	}, []);

	const clearRange = useCallback(() => {
		setRange(null);
		anchor.current = null;
	}, []);

	return {
		range,
		onCellMouseDown,
		onCellMouseOver,
		stopDragging,
		extendRangeTo,
		resetAnchor,
		clearRange,
	};
}

/** Builds the list of {objectApiName, recordId, fieldApiName} keys covered by a range, given the grid's row data lookup. */
export function rangeToRowRecords(range: CellRange, getRowData: (rowIndex: number) => SpreadsheetRowData | undefined) {
	const rows: SpreadsheetRowData[] = [];
	for (let i = range.startRow; i <= range.endRow; i++) {
		const row = getRowData(i);
		if (row) rows.push(row);
	}
	return rows;
}
