import type { FinancialGridRowData } from "../components/FinancialStatementGrid/financialGridColumnBuilder";
import type { Period } from "../types/financialSpread";

/**
 * Utility functions for keyboard navigation in the financial statement grid.
 * These are pure functions designed to be unit-testable without requiring
 * a full AG Grid render.
 */

/** Represents a cell position in the grid by row index and column ID. */
export interface CellPosition {
	rowIndex: number;
	colId: string;
}

/** Represents a rectangular range selection from one cell to another. */
export interface CellRange {
	startRowIndex: number;
	endRowIndex: number;
	startColId: string;
	endColId: string;
}

/**
 * Determines if a row is editable (i.e., can accept keyboard navigation/editing).
 * Non-editable rows: SectionHeader, Subtotal, Total, or rows marked isEditable=false.
 */
export function isRowEditable(row: FinancialGridRowData | undefined, period: Period): boolean {
	if (!row) return false;
	if (row.rowType === "SectionHeader" || row.isCalculated) return false;
	if (!row.isEditable) return false;
	// Projected and driven rows are also non-editable
	if (period.periodType === "Projected" && isProjectionDriven(row.code)) return false;
	return true;
}

/**
 * Simple check: is a code a projection-driven field?
 * These are: REVENUE, COGS, OPEX (the global assumption drivers).
 */
function isProjectionDriven(code: string): boolean {
	return ["REVENUE", "COGS", "OPEX"].includes(code);
}

/**
 * Finds the next editable row starting from a given row index,
 * searching downward. Returns the row index, or null if no editable
 * row exists below.
 */
export function findNextEditableRowDown(
	rowIndex: number,
	visibleRows: FinancialGridRowData[],
	period: Period,
): number | null {
	for (let i = rowIndex + 1; i < visibleRows.length; i++) {
		if (isRowEditable(visibleRows[i], period)) {
			return i;
		}
	}
	return null;
}

/**
 * Finds the next editable row starting from a given row index,
 * searching upward. Returns the row index, or null if no editable
 * row exists above.
 */
export function findNextEditableRowUp(
	rowIndex: number,
	visibleRows: FinancialGridRowData[],
	period: Period,
): number | null {
	for (let i = rowIndex - 1; i >= 0; i--) {
		if (isRowEditable(visibleRows[i], period)) {
			return i;
		}
	}
	return null;
}

/**
 * Finds the next editable column starting from a given column index,
 * searching rightward. Period columns are editable; the label column
 * is not. Returns the column ID, or null if no editable column exists.
 */
export function findNextEditableColRight(
	currentColId: string,
	periodIds: string[],
	startIndex: number,
	visibleRows: FinancialGridRowData[],
	period: Period,
): string | null {
	// Skip the label column (colId = "__lineItemLabel")
	const currentIndex = periodIds.indexOf(currentColId);

	if (currentIndex < 0) return null; // Current column not a period column

	for (let i = currentIndex + 1; i < periodIds.length; i++) {
		// All period columns are potentially editable; check if the current row is editable in that column
		const row = visibleRows[startIndex];
		if (row && isRowEditable(row, period)) {
			return periodIds[i];
		}
	}
	return null;
}

/**
 * Finds the next editable column starting from a given column index,
 * searching leftward. Returns the column ID, or null if no editable
 * column exists.
 */
export function findNextEditableColLeft(
	currentColId: string,
	periodIds: string[],
	startIndex: number,
	visibleRows: FinancialGridRowData[],
	period: Period,
): string | null {
	const currentIndex = periodIds.indexOf(currentColId);

	if (currentIndex < 0) return null; // Current column not a period column

	for (let i = currentIndex - 1; i >= 0; i--) {
		// All period columns are potentially editable; check if the current row is editable in that column
		const row = visibleRows[startIndex];
		if (row && isRowEditable(row, period)) {
			return periodIds[i];
		}
	}
	return null;
}

/**
 * Normalizes a cell range so start is always before end.
 * Returns { startRowIndex, endRowIndex, startColId, endColId }
 * where rows are ordered numerically and columns are ordered by periodIds.
 */
export function normalizeRange(
	range: CellRange,
	periodIds: string[],
): CellRange {
	const [minRow, maxRow] = [range.startRowIndex, range.endRowIndex].sort((a, b) => a - b);
	const startColIndex = periodIds.indexOf(range.startColId);
	const endColIndex = periodIds.indexOf(range.endColId);
	const [minColIndex, maxColIndex] = [startColIndex, endColIndex].sort((a, b) => a - b);

	return {
		startRowIndex: minRow,
		endRowIndex: maxRow,
		startColId: periodIds[minColIndex],
		endColId: periodIds[maxColIndex],
	};
}

/**
 * Converts a cell range to an array of { rowIndex, colId } positions.
 */
export function rangeToPositions(
	range: CellRange,
	periodIds: string[],
): CellPosition[] {
	const positions: CellPosition[] = [];
	const normalized = normalizeRange(range, periodIds);
	const startColIndex = periodIds.indexOf(normalized.startColId);
	const endColIndex = periodIds.indexOf(normalized.endColId);

	for (let row = normalized.startRowIndex; row <= normalized.endRowIndex; row++) {
		for (let colIdx = startColIndex; colIdx <= endColIndex; colIdx++) {
			positions.push({ rowIndex: row, colId: periodIds[colIdx] });
		}
	}

	return positions;
}

/**
 * Serializes grid data to TSV format for clipboard copy.
 * Rows are separated by newlines; columns are separated by tabs.
 */
export function gridToTsv(
	positions: CellPosition[],
	visibleRows: FinancialGridRowData[],
	periods: Period[],
	getCellValue: (row: FinancialGridRowData, period: Period) => string | null,
): string {
	if (positions.length === 0) return "";

	// Group positions by row
	const rowGroups = new Map<number, CellPosition[]>();
	for (const pos of positions) {
		if (!rowGroups.has(pos.rowIndex)) {
			rowGroups.set(pos.rowIndex, []);
		}
		rowGroups.get(pos.rowIndex)!.push(pos);
	}

	const rows = Array.from(rowGroups.entries())
		.sort(([rowIndexA], [rowIndexB]) => rowIndexA - rowIndexB)
		.map(([_rowIndex, colPositions]) => {
			// Sort columns within this row by period order
			const sorted = colPositions.sort((a, b) => {
				const idxA = periods.findIndex((p) => p.periodId === a.colId);
				const idxB = periods.findIndex((p) => p.periodId === b.colId);
				return idxA - idxB;
			});

			return sorted
				.map((pos) => {
					const row = visibleRows[pos.rowIndex];
					const period = periods.find((p) => p.periodId === pos.colId);
					if (!row || !period) return "";
					const value = getCellValue(row, period);
					// Escape tabs and newlines in the value
					return (value ?? "").replace(/\t/g, "\\\\t").replace(/\n/g, "\\\\n");
				})
				.join("\t");
		});

	return rows.join("\n");
}

/**
 * Parses TSV data from clipboard back into a 2D array of strings.
 * Handles escaped tabs and newlines.
 */
export function tsvToGrid(tsvData: string): string[][] {
	const rows = tsvData.split("\n");
	return rows.map((row) =>
		row.split("\t").map((cell) =>
			cell
				.replace(/\\t/g, "\t")
				.replace(/\\n/g, "\n"),
		),
	);
}

/**
 * Determines if a key event should trigger type-to-edit (immediate edit mode).
 * Returns true for alphanumeric, digits, minus, and decimal point.
 */
export function isTypeToEditKey(event: KeyboardEvent): boolean {
	if (event.ctrlKey || event.metaKey || event.altKey) return false;
	const char = event.key;
	// Alphanumeric, digits, minus, decimal point, and space
	return /^[a-zA-Z0-9\-.\\s]$/.test(char);
}

/**
 * Determines if an event is a modifier key (Shift, Ctrl, Alt, Meta).
 */
export function isModifierKey(event: KeyboardEvent): boolean {
	return ["Shift", "Control", "Alt", "Meta"].includes(event.key);
}
