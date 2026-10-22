import type { FieldKey } from "../types/record";

/** A single field write, as applied by a command. Used for both the "do" and "undo" direction. */
export interface FieldEdit {
	key: FieldKey;
	value: unknown;
}

/**
 * One undo/redo unit. A single cell edit produces a command with one entry;
 * a multi-cell paste or a "clear selection" produces one command with many
 * entries so the whole operation undoes/redoes atomically.
 */
export interface EditCommand {
	id: string;
	label: string;
	/** Value to apply for each field when redoing (or doing for the first time). */
	after: FieldEdit[];
	/** Value to restore for each field when undoing. Captured at command-creation time. */
	before: FieldEdit[];
}
