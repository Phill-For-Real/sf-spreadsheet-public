import { useCallback, useEffect, useRef } from "react";
import type { GridApi } from "ag-grid-community";
import type { FinancialGridRowData } from "../components/FinancialStatementGrid/financialGridColumnBuilder";
import { useDraftStore } from "../editing/draftStore";
import { FINANCIAL_LINE_VALUE_OBJECT } from "../editing/financialSaveCoordinator";
import type { Period } from "../types/financialSpread";
import {
	findNextEditableRowDown,
	findNextEditableRowUp,
	findNextEditableColRight,
	findNextEditableColLeft,
	isRowEditable,
	tsvToGrid,
	isTypeToEditKey,
} from "./keyboardNavigationUtils";

/**
 * Manages keyboard event handling for the financial statement grid.
 * Implements Excel-like navigation: arrow keys, Tab, Enter, Escape, etc.
 *
 * Delegates to AG Grid's setFocusedCell to move focus and
 * startEditingCell to enter edit mode.
 */
export interface UseKeyboardNavigationResult {
	handleCellKeyDown: (event: KeyboardEvent) => void;
}

export function useKeyboardNavigation(
	gridApi: GridApi<FinancialGridRowData> | null,
	visibleRows: FinancialGridRowData[],
	periods: Period[],
	periodIds: string[],
): UseKeyboardNavigationResult {
	const gridApiRef = useRef(gridApi);

	// Update ref whenever gridApi changes via effect (not during render)
	useEffect(() => {
		gridApiRef.current = gridApi;
	}, [gridApi]);

	/**
	 * Handles cell keydown events.
	 * Implements the full keystroke behavior matrix from the spec.
	 */
	const handleCellKeyDown = useCallback(
		(event: KeyboardEvent) => {
			if (!gridApiRef.current) return;

			const api = gridApiRef.current;
			const focusedCell = api.getFocusedCell();
			if (!focusedCell) return;

			const rowIndex = focusedCell.rowIndex;
			const colId = focusedCell.column?.getColId();
			if (colId === undefined) return;

			const row = visibleRows[rowIndex];
			if (!row) return;

			const period = periods.find((p) => p.periodId === colId);
			if (!period) return;

			const isEditing = api.getEditingCells().length > 0;

			// --- ARROW KEYS (all contexts) ---
			if (event.key === "ArrowDown" && !event.shiftKey) {
				event.preventDefault();
				if (isEditing) {
					// Commit and move down
					api.stopEditing(false);
					const nextRowIdx = findNextEditableRowDown(rowIndex, visibleRows, period);
					if (nextRowIdx !== null) {
						api.setFocusedCell(nextRowIdx, colId);
					}
				} else {
					// Just navigate
					const nextRowIdx = findNextEditableRowDown(rowIndex, visibleRows, period);
					if (nextRowIdx !== null) {
						api.setFocusedCell(nextRowIdx, colId);
					}
				}
				return;
			}

			if (event.key === "ArrowUp" && !event.shiftKey) {
				event.preventDefault();
				if (isEditing) {
					// Commit and move up
					api.stopEditing(false);
					const prevRowIdx = findNextEditableRowUp(rowIndex, visibleRows, period);
					if (prevRowIdx !== null) {
						api.setFocusedCell(prevRowIdx, colId);
					}
				} else {
					// Just navigate
					const prevRowIdx = findNextEditableRowUp(rowIndex, visibleRows, period);
					if (prevRowIdx !== null) {
						api.setFocusedCell(prevRowIdx, colId);
					}
				}
				return;
			}

			if (event.key === "ArrowRight" && !event.shiftKey) {
				event.preventDefault();
				if (isEditing) {
					// Don't navigate during edit; allow default text cursor movement
					return;
				}
				// Navigate right to next column
				const nextColId = findNextEditableColRight(colId, periodIds, rowIndex, visibleRows, period);
				if (nextColId) {
					api.setFocusedCell(rowIndex, nextColId);
				}
				return;
			}

			if (event.key === "ArrowLeft" && !event.shiftKey) {
				event.preventDefault();
				if (isEditing) {
					// Don't navigate during edit; allow default text cursor movement
					return;
				}
				// Navigate left to previous column
				const prevColId = findNextEditableColLeft(colId, periodIds, rowIndex, visibleRows, period);
				if (prevColId) {
					api.setFocusedCell(rowIndex, prevColId);
				}
				return;
			}

			// --- SHIFT + ARROW (range selection) ---
			if (event.shiftKey && (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "ArrowRight" || event.key === "ArrowLeft")) {
				event.preventDefault();
				// TODO: Implement range selection with visual feedback
				// For now, just navigate; full range selection is a follow-up
				return;
			}

			// --- TYPE-TO-EDIT (alphanumeric) ---
			if (isTypeToEditKey(event)) {
				event.preventDefault();
				if (!isEditing && isRowEditable(row, period)) {
					// Start editing, with the typed character as the key
					// AG Grid's default cell editor will use this to initialize content
					api.startEditingCell({
						rowIndex,
						colKey: colId,
						key: event.key,
					});
				}
				return;
			}

			// --- F2 or ENTER (start editing) ---
			if ((event.key === "F2" || event.key === "Enter") && !event.shiftKey && !isEditing) {
				event.preventDefault();
				if (isRowEditable(row, period)) {
					api.startEditingCell({
						rowIndex,
						colKey: colId,
					});
				}
				return;
			}

			// --- ENTER (commit edit and move down) ---
			if (event.key === "Enter" && isEditing) {
				event.preventDefault();
				api.stopEditing(false);
				const nextRowIdx = findNextEditableRowDown(rowIndex, visibleRows, period);
				if (typeof nextRowIdx === "number") {
					api.setFocusedCell(nextRowIdx, colId);
				}
				return;
			}

			// --- SHIFT + ENTER (commit edit and move up) ---
			if (event.key === "Enter" && event.shiftKey && isEditing) {
				event.preventDefault();
				api.stopEditing(false);
				const prevRowIdx = findNextEditableRowUp(rowIndex, visibleRows, period);
				if (typeof prevRowIdx === "number") {
					api.setFocusedCell(prevRowIdx, colId);
				}
				return;
			}

			// --- TAB (commit and move right, wrapping) ---
			if (event.key === "Tab" && !event.shiftKey) {
				event.preventDefault();
				if (isEditing) {
					api.stopEditing(false);
				}

				let nextColId = findNextEditableColRight(colId, periodIds, rowIndex, visibleRows, period);
				let nextRowIdx: number = rowIndex;

				if (!nextColId) {
					// Wrap to next row
					const downRowIdx = findNextEditableRowDown(rowIndex, visibleRows, period);
					if (downRowIdx !== null) {
						nextRowIdx = downRowIdx;
						// Reset to first column
						nextColId = periodIds[0];
					}
				}

				if (nextColId) {
					api.setFocusedCell(nextRowIdx, nextColId);
				}
				return;
			}

			// --- SHIFT + TAB (commit and move left, wrapping) ---
			if (event.key === "Tab" && event.shiftKey) {
				event.preventDefault();
				if (isEditing) {
					api.stopEditing(false);
				}

				let prevColId = findNextEditableColLeft(colId, periodIds, rowIndex, visibleRows, period);
				let prevRowIdx: number = rowIndex;

				if (!prevColId) {
					// Wrap to previous row
					const upRowIdx = findNextEditableRowUp(rowIndex, visibleRows, period);
					if (upRowIdx !== null) {
						prevRowIdx = upRowIdx;
						// Reset to last column
						prevColId = periodIds[periodIds.length - 1];
					}
				}

				if (prevColId) {
					api.setFocusedCell(prevRowIdx, prevColId);
				}
				return;
			}

			// --- ESCAPE (cancel edit) ---
			if (event.key === "Escape" && isEditing) {
				event.preventDefault();
				api.stopEditing(true); // true = discard changes
				return;
			}

			// --- DELETE / BACKSPACE (clear cell or range) ---
			if ((event.key === "Delete" || event.key === "Backspace") && !isEditing) {
				event.preventDefault();
				// Clear the current cell
				const key = { objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: period.periodId, fieldApiName: row.code };
				useDraftStore.getState().setCellValue(key, null);
				return;
			}

			// --- CMD/CTRL + C (copy to clipboard) ---
			if ((event.metaKey || event.ctrlKey) && event.key === "c" && !isEditing) {
				event.preventDefault();
				// Copy current cell value as TSV (single cell)
				const cell = useDraftStore.getState().getCellValue({
					objectApiName: FINANCIAL_LINE_VALUE_OBJECT,
					recordId: period.periodId,
					fieldApiName: row.code,
				});
				const tsvData = cell.displayValue ?? "";
				navigator.clipboard.writeText(tsvData);
				return;
			}

			// --- CMD/CTRL + V (paste from clipboard) ---
			if ((event.metaKey || event.ctrlKey) && event.key === "v" && !isEditing) {
				event.preventDefault();
				navigator.clipboard.readText().then((text) => {
					const grid = tsvToGrid(text);
					if (grid.length === 0) return;

					// Paste starting at current cell
					for (let r = 0; r < grid.length && rowIndex + r < visibleRows.length; r++) {
						for (let c = 0; c < grid[r].length && periodIds.indexOf(colId) + c < periodIds.length; c++) {
							const targetRowIdx = rowIndex + r;
							const targetColId = periodIds[periodIds.indexOf(colId) + c];
							const targetRow = visibleRows[targetRowIdx];
							const targetPeriod = periods.find((p) => p.periodId === targetColId);

							if (targetRow && targetPeriod && isRowEditable(targetRow, targetPeriod)) {
								const value = grid[r][c].trim();
								const numValue = value === "" ? null : Number(value);
								const key = {
									objectApiName: FINANCIAL_LINE_VALUE_OBJECT,
									recordId: targetPeriod.periodId,
									fieldApiName: targetRow.code,
								};
								useDraftStore.getState().setCellValue(key, Number.isNaN(numValue) ? value : numValue);
							}
						}
					}
				});
				return;
			}

			// --- CMD/CTRL + D (fill down) ---
			if ((event.metaKey || event.ctrlKey) && event.key === "d" && !isEditing) {
				event.preventDefault();
				// TODO: Implement fill-down for multi-row selection
				// For now, just fill the current column down one row
				const nextRowIdx = findNextEditableRowDown(rowIndex, visibleRows, period);
				if (nextRowIdx !== null) {
					const sourceValue = useDraftStore.getState().getCellValue({
						objectApiName: FINANCIAL_LINE_VALUE_OBJECT,
						recordId: period.periodId,
						fieldApiName: row.code,
					});
					const targetRow = visibleRows[nextRowIdx];
					if (isRowEditable(targetRow, period)) {
						useDraftStore.getState().setCellValue(
							{
								objectApiName: FINANCIAL_LINE_VALUE_OBJECT,
								recordId: period.periodId,
								fieldApiName: targetRow.code,
							},
							sourceValue.value,
						);
					}
				}
				return;
			}
		},
		[visibleRows, periods, periodIds],
	);

	return {
		handleCellKeyDown,
	};
}
