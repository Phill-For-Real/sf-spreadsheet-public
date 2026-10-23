import { useCallback, useState } from "react";
import type { CellPosition, CellRange } from "./keyboardNavigationUtils";

/**
 * Manages the current cell range selection state.
 * Tracks the active cell and any extended selection via Shift+Arrow.
 *
 * Active cell: the cell that currently has focus (for normal navigation).
 * Selection range: extended via Shift+Arrow keys to create a rectangular range.
 */
export interface RangeSelectionState {
	activeCell: CellPosition | null;
	/** The selection range, if any. When not null, encompasses activeCell. */
	selectionRange: CellRange | null;
}

export interface UseRangeSelectionResult {
	state: RangeSelectionState;
	setActiveCell: (pos: CellPosition) => void;
	clearSelection: () => void;
	extendSelectionTo: (pos: CellPosition) => void;
	selectRange: (range: CellRange) => void;
	getSelectedPositions: () => CellPosition[];
}

/**
 * Hook for managing cell range selection in the grid.
 * Maintains activeCell (current focus) and selectionRange (Shift+Arrow extension).
 */
export function useRangeSelection(): UseRangeSelectionResult {
	const [state, setState] = useState<RangeSelectionState>({
		activeCell: null,
		selectionRange: null,
	});

	const setActiveCell = useCallback((pos: CellPosition) => {
		setState({
			activeCell: pos,
			selectionRange: null,
		});
	}, []);

	const clearSelection = useCallback(() => {
		setState((prev) => ({
			...prev,
			selectionRange: null,
		}));
	}, []);

	const extendSelectionTo = useCallback((pos: CellPosition) => {
		setState((prev) => {
			if (!prev.activeCell) {
				return {
					activeCell: pos,
					selectionRange: null,
				};
			}

			// Build a rectangular range from activeCell to pos
			const startRow = Math.min(prev.activeCell.rowIndex, pos.rowIndex);
			const endRow = Math.max(prev.activeCell.rowIndex, pos.rowIndex);
			const startCol = prev.activeCell.colId;
			const endCol = pos.colId;

			return {
				activeCell: prev.activeCell, // Keep original active cell, not the extended one
				selectionRange: {
					startRowIndex: startRow,
					endRowIndex: endRow,
					startColId: startCol,
					endColId: endCol,
				},
			};
		});
	}, []);

	const selectRange = useCallback((range: CellRange) => {
		setState({
			activeCell: { rowIndex: range.startRowIndex, colId: range.startColId },
			selectionRange: range,
		});
	}, []);

	const getSelectedPositions = useCallback((): CellPosition[] => {
		if (!state.selectionRange) {
			// No extended selection — return just the active cell
			return state.activeCell ? [state.activeCell] : [];
		}

		// Extended selection: return all cells in the range
		const range = state.selectionRange;
		const positions: CellPosition[] = [];
		const startRow = Math.min(range.startRowIndex, range.endRowIndex);
		const endRow = Math.max(range.startRowIndex, range.endRowIndex);

		// Note: We can't properly sort columns without knowing the period order,
		// so we'll do that in the caller when they have access to periodIds.
		for (let row = startRow; row <= endRow; row++) {
			positions.push({
				rowIndex: row,
				colId: range.startColId, // Placeholder, will need proper column ordering
			});
		}

		return positions;
	}, [state]);

	return {
		state,
		setActiveCell,
		clearSelection,
		extendSelectionTo,
		selectRange,
		getSelectedPositions,
	};
}
