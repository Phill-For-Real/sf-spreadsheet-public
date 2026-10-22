import { useCallback } from "react";
import type { CellKeyDownEvent, GridApi } from "ag-grid-community";
import type { SpreadsheetRowData } from "../../components/SpreadsheetGrid/gridColumnBuilder";
import type { CellRange } from "./useCellRangeSelection";
import { copyToClipboard, planPaste, readFromClipboard, toTsv, type PasteRejection } from "../../editing/clipboard";
import { applyBulkEdit, clearCells } from "../../editing/commands";
import { useDraftStore } from "../../editing/draftStore";

export interface ClipboardFeedback {
	type: "copy-error" | "paste-error" | "paste-rejections";
	message: string;
	rejections?: PasteRejection[];
}

/**
 * Wires the application-level clipboard engine (`editing/clipboard.ts`) to
 * an AG Grid Community instance. AG Grid's own clipboard handling
 * (`ClipboardModule`) is Enterprise-only, so this hook listens for
 * Ctrl/Cmd+C and Ctrl/Cmd+V on `onCellKeyDown` and does the copy/paste work
 * itself using the browser Clipboard API and the editing engine's pure
 * paste-planning logic — no AG Grid Enterprise dependency.
 */
export function useGridClipboard(
	gridApi: GridApi<SpreadsheetRowData> | null,
	range: CellRange | null,
	columnOrder: string[],
	onFeedback: (feedback: ClipboardFeedback) => void,
) {
	const handleCopy = useCallback(async () => {
		if (!gridApi || !range) return;
		const store = useDraftStore.getState();

		const rows: string[][] = [];
		for (let r = range.startRow; r <= range.endRow; r++) {
			const rowNode = gridApi.getDisplayedRowAtIndex(r);
			const rowData = rowNode?.data;
			if (!rowData) continue;
			const rowValues = range.colIds.map((colId) => {
				const cell = store.getCellValue({ objectApiName: rowData.objectApiName, recordId: rowData.recordId, fieldApiName: colId });
				return cell.displayValue ?? (cell.value === null || cell.value === undefined ? "" : String(cell.value));
			});
			rows.push(rowValues);
		}

		const tsv = toTsv(rows);
		const result = await copyToClipboard(tsv);
		if (!result.ok) {
			onFeedback({ type: "copy-error", message: result.reason });
		}
	}, [gridApi, range, onFeedback]);

	const handlePaste = useCallback(async () => {
		if (!gridApi || !range) return;
		const result = await readFromClipboard();
		if (!result.ok) {
			onFeedback({ type: "paste-error", message: result.reason });
			return;
		}

		const tsvRows = result.text
			.replace(/\r\n/g, "\n")
			.replace(/\r/g, "\n")
			.split("\n")
			.filter((_, i, arr) => !(i === arr.length - 1 && arr[i] === ""))
			.map((line) => line.split("\t"));

		const destRows = [];
		for (let r = range.startRow; r < range.startRow + Math.max(tsvRows.length, range.endRow - range.startRow + 1); r++) {
			const rowNode = gridApi.getDisplayedRowAtIndex(r);
			if (rowNode?.data) destRows.push({ objectApiName: rowNode.data.objectApiName, recordId: rowNode.data.recordId });
		}

		const destColumns = columnOrder
			.slice(columnOrder.indexOf(range.colIds[0]))
			.slice(0, Math.max(tsvRows[0]?.length ?? 0, range.colIds.length))
			.map((fieldApiName) => ({ fieldApiName }));

		const store = useDraftStore.getState();
		const plan = planPaste(tsvRows, destRows, destColumns, store.getFieldMetadata);

		if (plan.accepted.length > 0) {
			applyBulkEdit(plan.accepted, `Paste ${plan.accepted.length} cell${plan.accepted.length === 1 ? "" : "s"}`);
			gridApi.refreshCells({ force: true });
		}

		if (plan.rejected.length > 0) {
			onFeedback({
				type: "paste-rejections",
				message: `${plan.rejected.length} pasted value${plan.rejected.length === 1 ? "" : "s"} could not be applied.`,
				rejections: plan.rejected,
			});
		}
	}, [gridApi, range, columnOrder, onFeedback]);

	const handleClear = useCallback(() => {
		if (!gridApi || !range) return;
		const keys = [];
		for (let r = range.startRow; r <= range.endRow; r++) {
			const rowNode = gridApi.getDisplayedRowAtIndex(r);
			const rowData = rowNode?.data;
			if (!rowData) continue;
			for (const fieldApiName of range.colIds) {
				keys.push({ objectApiName: rowData.objectApiName, recordId: rowData.recordId, fieldApiName });
			}
		}
		clearCells(keys);
		gridApi.refreshCells({ force: true });
	}, [gridApi, range]);

	const onCellKeyDown = useCallback(
		(event: CellKeyDownEvent<SpreadsheetRowData>) => {
			const keyEvent = event.event as KeyboardEvent | undefined;
			if (!keyEvent) return;
			const isModifier = keyEvent.metaKey || keyEvent.ctrlKey;

			if (isModifier && keyEvent.key.toLowerCase() === "c") {
				keyEvent.preventDefault();
				void handleCopy();
			} else if (isModifier && keyEvent.key.toLowerCase() === "v") {
				keyEvent.preventDefault();
				void handlePaste();
			} else if (
				(keyEvent.key === "Delete" || keyEvent.key === "Backspace") &&
				event.api.getEditingCells().length === 0
			) {
				keyEvent.preventDefault();
				handleClear();
			}
		},
		[handleCopy, handlePaste, handleClear],
	);

	return { onCellKeyDown, handleCopy, handlePaste, handleClear };
}
