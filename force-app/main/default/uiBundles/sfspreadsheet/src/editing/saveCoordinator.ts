import type { RecordChange, RecordRepository, SaveResult } from "../types/query";
import type { RecordKey } from "../types/record";
import { recordKeyToString } from "../types/record";
import { useDraftStore } from "./draftStore";

export interface SavePlan {
	changes: RecordChange[];
	/** Drafts that currently have a validation error and will be excluded from the save. */
	blockedRecordKeys: RecordKey[];
}

/**
 * Groups pending drafts by object + record ID into one `RecordChange` per
 * record (the shape `RecordRepository.updateRecords` expects), carrying the
 * baseline `LastModifiedDate` captured when the record was loaded so the
 * repository can attempt a conflict check. Records with at least one
 * validation error are excluded from the plan entirely — partial, half-valid
 * records are never sent to Salesforce.
 */
export function buildSavePlan(): SavePlan {
	const state = useDraftStore.getState();
	const byRecord = new Map<string, { key: RecordKey; fields: Record<string, unknown>; hasError: boolean }>();

	for (const draft of state.drafts.values()) {
		const recordKey: RecordKey = { objectApiName: draft.key.objectApiName, recordId: draft.key.recordId };
		const mapKey = recordKeyToString(recordKey);
		const existing = byRecord.get(mapKey) ?? { key: recordKey, fields: {}, hasError: false };
		existing.fields[draft.key.fieldApiName] = draft.newValue;
		if (draft.validationErrors.length > 0) existing.hasError = true;
		byRecord.set(mapKey, existing);
	}

	const changes: RecordChange[] = [];
	const blockedRecordKeys: RecordKey[] = [];

	for (const entry of byRecord.values()) {
		if (entry.hasError) {
			blockedRecordKeys.push(entry.key);
			continue;
		}
		const record = state.records.get(recordKeyToString(entry.key));
		changes.push({
			objectApiName: entry.key.objectApiName,
			recordId: entry.key.recordId,
			fields: entry.fields,
			baselineLastModifiedDate: record?.lastModifiedDate,
		});
	}

	return { changes, blockedRecordKeys };
}

export interface SaveOutcome extends SaveResult {
	blockedRecordKeys: RecordKey[];
}

/**
 * Executes the deliberate "Save Changes" workflow: builds the plan, sends it
 * through the configured repository (mock or Salesforce — the coordinator
 * never knows which), and reconciles the result into the draft store.
 *
 * Successful records have their drafts cleared and baseline advanced to the
 * refreshed server values. Failed records keep their drafts intact so the
 * user can see the server error and correct the value without losing other
 * unsaved work — multiple separate record updates are never assumed to be
 * one atomic transaction, so a failure on one record never rolls back or
 * discards edits to any other record.
 */
export async function saveChanges(repository: RecordRepository): Promise<SaveOutcome> {
	const { changes, blockedRecordKeys } = buildSavePlan();
	const store = useDraftStore.getState();

	store.clearRowStatuses();
	for (const change of changes) {
		store.setRowStatus({ objectApiName: change.objectApiName, recordId: change.recordId }, { status: "pending" });
	}

	if (changes.length === 0) {
		return { successes: [], failures: [], refreshedRecords: [], blockedRecordKeys };
	}

	const result = await repository.updateRecords(changes);

	for (const key of result.successes) {
		store.setRowStatus(key, { status: "success" });
	}
	for (const failure of result.failures) {
		store.setRowStatus(
			{ objectApiName: failure.objectApiName, recordId: failure.recordId },
			{ status: "error", message: failure.message },
		);
	}

	store.markSaved(result.successes, result.refreshedRecords);

	return { ...result, blockedRecordKeys };
}
