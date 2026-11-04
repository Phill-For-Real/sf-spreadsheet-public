import { create } from "zustand";
import type { FieldKey, FieldMetadata, FieldValue, LoadedRecord, RecordKey } from "../types/record";
import { fieldKeyToString, recordKeyToString } from "../types/record";
import type { EditCommand, FieldEdit } from "./types";
import { validateFieldValue } from "./validation";

/** Max undo/redo entries retained per session, so long editing sessions don't grow history unbounded. */
const MAX_HISTORY = 200;

export interface DraftEntry {
	key: FieldKey;
	originalValue: unknown;
	newValue: unknown;
	validationErrors: string[];
}

export type SaveRowStatus = "idle" | "pending" | "success" | "error";

export interface RowSaveStatus {
	status: SaveRowStatus;
	message?: string;
}

interface DraftStoreState {
	/** Baseline Salesforce record values, keyed by "ObjectApiName:recordId". */
	records: Map<string, LoadedRecord>;
	/** Field metadata, keyed by "ObjectApiName:fieldApiName". */
	fieldMetadata: Map<string, FieldMetadata>;
	/** Pending unsaved changes, keyed by "ObjectApiName:recordId:fieldApiName". */
	drafts: Map<string, DraftEntry>;
	/** Per-record save outcome from the most recent save attempt. */
	rowStatus: Map<string, RowSaveStatus>;
	undoStack: EditCommand[];
	redoStack: EditCommand[];

	loadRecords: (records: LoadedRecord[]) => void;
	setFieldMetadata: (objectApiName: string, metadata: FieldMetadata[]) => void;
	getFieldMetadata: (objectApiName: string, fieldApiName: string) => FieldMetadata | undefined;
	getCellValue: (key: FieldKey) => { value: unknown; displayValue: string | null; errors: string[]; isDirty: boolean };
	setCellValue: (key: FieldKey, newValue: unknown) => void;
	applyCommand: (command: EditCommand) => void;
	undo: () => void;
	redo: () => void;
	canUndo: () => boolean;
	canRedo: () => boolean;
	discardAll: () => void;
	discardRecord: (key: RecordKey) => void;
	discardRecordHistory: (key: RecordKey) => void;
	markSaved: (successes: RecordKey[], refreshedRecords: LoadedRecord[]) => void;
	setRowStatus: (key: RecordKey, status: RowSaveStatus) => void;
	clearRowStatuses: () => void;
	draftCount: () => number;
	modifiedRecordCount: () => number;
	errorCount: () => number;
	getRecordDrafts: (key: RecordKey) => DraftEntry[];
}

function buildFieldKey(objectApiName: string, recordId: string, fieldApiName: string): FieldKey {
	return { objectApiName, recordId, fieldApiName };
}

export const useDraftStore = create<DraftStoreState>((set, get) => ({
	records: new Map(),
	fieldMetadata: new Map(),
	drafts: new Map(),
	rowStatus: new Map(),
	undoStack: [],
	redoStack: [],

	loadRecords: (records) =>
		set((state) => {
			const next = new Map(state.records);
			for (const record of records) {
				next.set(recordKeyToString(record.key), record);
			}
			return { records: next };
		}),

	setFieldMetadata: (objectApiName, metadata) =>
		set((state) => {
			const next = new Map(state.fieldMetadata);
			for (const field of metadata) {
				next.set(`${objectApiName}:${field.fieldApiName}`, field);
			}
			return { fieldMetadata: next };
		}),

	getFieldMetadata: (objectApiName, fieldApiName) =>
		get().fieldMetadata.get(`${objectApiName}:${fieldApiName}`),

	getCellValue: (key) => {
		const state = get();
		const draftKey = fieldKeyToString(key);
		const draft = state.drafts.get(draftKey);
		if (draft) {
			return {
				value: draft.newValue,
				displayValue: draft.newValue === null || draft.newValue === undefined ? null : String(draft.newValue),
				errors: draft.validationErrors,
				isDirty: true,
			};
		}
		const record = state.records.get(recordKeyToString(key));
		const field: FieldValue | undefined = record?.fields[key.fieldApiName];
		return {
			value: field?.value ?? null,
			displayValue: field?.displayValue ?? null,
			errors: [],
			isDirty: false,
		};
	},

	setCellValue: (key, newValue) => {
		const state = get();
		const record = state.records.get(recordKeyToString(key));
		const existingDraft = state.drafts.get(fieldKeyToString(key));
		const originalValue = record?.fields[key.fieldApiName]?.value ?? null;
		const before: FieldEdit[] = [
			{ key, value: existingDraft ? existingDraft.newValue : originalValue },
		];
		const command: EditCommand = {
			id: crypto.randomUUID(),
			label: `Edit ${key.fieldApiName}`,
			before,
			after: [{ key, value: newValue }],
		};
		get().applyCommand(command);
	},

	applyCommand: (command) =>
		set((state) => {
			const drafts = new Map(state.drafts);
			for (const edit of command.after) {
				const draftKey = fieldKeyToString(edit.key);
				const record = state.records.get(recordKeyToString(edit.key));
				const originalValue = record?.fields[edit.key.fieldApiName]?.value ?? null;
				const metadata = state.fieldMetadata.get(
					`${edit.key.objectApiName}:${edit.key.fieldApiName}`,
				);
				const errors = metadata ? validateFieldValue(metadata, edit.value) : [];

				const isBackToOriginal =
					errors.length === 0 && JSON.stringify(edit.value) === JSON.stringify(originalValue);

				if (isBackToOriginal) {
					drafts.delete(draftKey);
				} else {
					drafts.set(draftKey, {
						key: edit.key,
						originalValue,
						newValue: edit.value,
						validationErrors: errors,
					});
				}
			}

			const undoStack = [...state.undoStack, command].slice(-MAX_HISTORY);
			return { drafts, undoStack, redoStack: [] };
		}),

	undo: () => {
		const state = get();
		const command = state.undoStack[state.undoStack.length - 1];
		if (!command) return;

		set((s) => {
			const drafts = new Map(s.drafts);
			for (const edit of command.before) {
				const draftKey = fieldKeyToString(edit.key);
				const record = s.records.get(recordKeyToString(edit.key));
				const originalValue = record?.fields[edit.key.fieldApiName]?.value ?? null;
				const metadata = s.fieldMetadata.get(`${edit.key.objectApiName}:${edit.key.fieldApiName}`);
				const errors = metadata ? validateFieldValue(metadata, edit.value) : [];
				const isBackToOriginal =
					errors.length === 0 && JSON.stringify(edit.value) === JSON.stringify(originalValue);
				if (isBackToOriginal) {
					drafts.delete(draftKey);
				} else {
					drafts.set(draftKey, {
						key: edit.key,
						originalValue,
						newValue: edit.value,
						validationErrors: errors,
					});
				}
			}
			return {
				drafts,
				undoStack: s.undoStack.slice(0, -1),
				redoStack: [...s.redoStack, command].slice(-MAX_HISTORY),
			};
		});
	},

	redo: () => {
		const state = get();
		const command = state.redoStack[state.redoStack.length - 1];
		if (!command) return;

		set((s) => {
			const drafts = new Map(s.drafts);
			for (const edit of command.after) {
				const draftKey = fieldKeyToString(edit.key);
				const record = s.records.get(recordKeyToString(edit.key));
				const originalValue = record?.fields[edit.key.fieldApiName]?.value ?? null;
				const metadata = s.fieldMetadata.get(`${edit.key.objectApiName}:${edit.key.fieldApiName}`);
				const errors = metadata ? validateFieldValue(metadata, edit.value) : [];
				const isBackToOriginal =
					errors.length === 0 && JSON.stringify(edit.value) === JSON.stringify(originalValue);
				if (isBackToOriginal) {
					drafts.delete(draftKey);
				} else {
					drafts.set(draftKey, {
						key: edit.key,
						originalValue,
						newValue: edit.value,
						validationErrors: errors,
					});
				}
			}
			return {
				drafts,
				redoStack: s.redoStack.slice(0, -1),
				undoStack: [...s.undoStack, command].slice(-MAX_HISTORY),
			};
		});
	},

	canUndo: () => get().undoStack.length > 0,
	canRedo: () => get().redoStack.length > 0,

	discardAll: () =>
		set({ drafts: new Map(), undoStack: [], redoStack: [], rowStatus: new Map() }),

	discardRecord: (key) =>
		set((state) => {
			const drafts = new Map(state.drafts);
			const prefix = `${recordKeyToString(key)}:`;
			for (const draftKey of drafts.keys()) {
				if (draftKey.startsWith(prefix)) drafts.delete(draftKey);
			}
			return { drafts };
		}),

	/**
	 * Drops only the given record's own entries from the undo/redo stacks,
	 * rather than wiping either stack entirely (contrast `markSaved`, which
	 * clears both stacks wholesale on any successful save — the right call
	 * for the financial-grid/flat-grid save coordinators, where a committed
	 * write is a deliberate, page-wide "Save Changes" boundary). This exists
	 * for a narrower case: a record whose identity was only ever a
	 * client-generated placeholder (e.g. a not-yet-created detail item's
	 * synthetic row id) and is about to be retired/replaced — any undo/redo
	 * history still pointing at that now-dead id would otherwise sit on the
	 * stack as a silent no-op (nothing renders that id's row anymore, so
	 * undoing it has no visible effect), without actually undoing anything
	 * the user would recognize. A command that touched this record AND
	 * another (e.g. a multi-cell paste) has only its matching entries
	 * stripped, not the whole command — the other record's entries must
	 * still undo/redo normally.
	 */
	discardRecordHistory: (key) =>
		set((state) => {
			const prefix = `${recordKeyToString(key)}:`;
			const matchesKey = (edit: FieldEdit) => fieldKeyToString(edit.key).startsWith(prefix);
			const stripCommand = (command: EditCommand): EditCommand | null => {
				const before = command.before.filter((edit) => !matchesKey(edit));
				const after = command.after.filter((edit) => !matchesKey(edit));
				if (before.length === 0 && after.length === 0) return null;
				return { ...command, before, after };
			};
			const undoStack = state.undoStack.map(stripCommand).filter((c): c is EditCommand => c !== null);
			const redoStack = state.redoStack.map(stripCommand).filter((c): c is EditCommand => c !== null);
			return { undoStack, redoStack };
		}),

	/**
	 * Clears drafts only for records that saved successfully, and advances the
	 * baseline for those records to the freshly reloaded server values. Failed
	 * records keep their drafts untouched so the user can correct and retry —
	 * see saveCoordinator.ts for the partial-failure flow this supports.
	 *
	 * Successful saves also create a history boundary: the undo/redo stacks are
	 * cleared so a user can't "undo" past a committed Salesforce transaction —
	 * but only when at least one record actually succeeded. A save attempt that
	 * fails for every record crosses no such boundary (nothing was committed),
	 * so it must not wipe undo/redo history either — this matters more now that
	 * autosave calls this far more often than a manual Save click did, so a
	 * single transient failure must not silently erase in-progress undo state.
	 */
	markSaved: (successes, refreshedRecords) =>
		set((state) => {
			const drafts = new Map(state.drafts);
			const records = new Map(state.records);

			for (const refreshed of refreshedRecords) {
				records.set(recordKeyToString(refreshed.key), refreshed);
			}

			for (const key of successes) {
				const prefix = `${recordKeyToString(key)}:`;
				for (const draftKey of drafts.keys()) {
					if (draftKey.startsWith(prefix)) drafts.delete(draftKey);
				}
			}

			if (successes.length === 0) {
				return { drafts, records };
			}

			return { drafts, records, undoStack: [], redoStack: [] };
		}),

	setRowStatus: (key, status) =>
		set((state) => {
			const next = new Map(state.rowStatus);
			next.set(recordKeyToString(key), status);
			return { rowStatus: next };
		}),

	clearRowStatuses: () => set({ rowStatus: new Map() }),

	draftCount: () => get().drafts.size,

	modifiedRecordCount: () => {
		const recordIds = new Set<string>();
		for (const draft of get().drafts.values()) {
			recordIds.add(recordKeyToString(draft.key));
		}
		return recordIds.size;
	},

	errorCount: () => {
		let count = 0;
		for (const draft of get().drafts.values()) {
			count += draft.validationErrors.length > 0 ? 1 : 0;
		}
		return count;
	},

	getRecordDrafts: (key) => {
		const prefix = `${recordKeyToString(key)}:`;
		const result: DraftEntry[] = [];
		for (const [draftKey, draft] of get().drafts.entries()) {
			if (draftKey.startsWith(prefix)) result.push(draft);
		}
		return result;
	},
}));

export { buildFieldKey };
