import type { FieldKey } from "../types/record";
import type { EditCommand, FieldEdit } from "./types";
import { useDraftStore } from "./draftStore";
import type { PasteAcceptance } from "./clipboard";

/**
 * Builds and applies a single undo-able command from a set of field writes.
 * Used for multi-cell paste and "clear selection" so the entire operation
 * undoes/redoes as one action rather than one undo step per cell.
 */
export function applyBulkEdit(edits: PasteAcceptance[] | { key: FieldKey; value: unknown }[], label: string): void {
	const store = useDraftStore.getState();
	if (edits.length === 0) return;

	const before: FieldEdit[] = edits.map(({ key }) => {
		const current = store.getCellValue(key);
		return { key, value: current.value };
	});
	const after: FieldEdit[] = edits.map(({ key, value }) => ({ key, value }));

	const command: EditCommand = {
		id: crypto.randomUUID(),
		label,
		before,
		after,
	};

	store.applyCommand(command);
}

/** Clears eligible (editable) cells in the given keys to null, as one undo-able command. */
export function clearCells(keys: FieldKey[]): void {
	const store = useDraftStore.getState();
	const editable = keys.filter((key) => {
		const metadata = store.getFieldMetadata(key.objectApiName, key.fieldApiName);
		return metadata?.updateable && !metadata.calculated;
	});
	applyBulkEdit(editable.map((key) => ({ key, value: null })), "Clear cells");
}
