import type { FieldMetadata, LoadedRecord, PageResult } from "../../types/record";
import type { QueryOptions, RecordChange, RecordRepository, SaveResult } from "../../types/recordRepository";
import { ACCOUNT_OWNERS } from "../../mocks/mockAccountRecordData";
import { TASK_FIELD_METADATA, generateMockTasks, taskToLoadedRecord, type MockTask } from "../../mocks/mockTaskData";
import { filterAndPaginate } from "./mockQueryEngine";
import { filterFieldMetadata } from "../metadata/fieldMetadataMapper";

const SIMULATED_LATENCY_MS = 180;

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Local, in-memory `RecordRepository` for Task. `parents` (Account or
 * Opportunity `{id, name}` pairs) must be supplied by the caller — a page
 * composing Task alongside its parent object loads the parent's own
 * repository first, then passes its real records in here, so every mock
 * Task's `WhatId` is a real, already-loaded parent ID.
 */
export class MockTaskRepository implements RecordRepository {
	private tasks: MockTask[];

	constructor(parents: { id: string; name: string }[], options: { taskCount?: number; seed?: number } = {}) {
		const { taskCount = 80, seed = 71 } = options;
		this.tasks = generateMockTasks(taskCount, parents, seed);
	}

	async getFieldMetadata(fields?: string[]): Promise<FieldMetadata[]> {
		await delay(SIMULATED_LATENCY_MS);
		return filterFieldMetadata(TASK_FIELD_METADATA, fields);
	}

	async loadPage(options: QueryOptions): Promise<PageResult> {
		await delay(SIMULATED_LATENCY_MS);
		const records: LoadedRecord[] = this.tasks.map(taskToLoadedRecord);
		return filterAndPaginate(records, options);
	}

	async updateRecords(changes: RecordChange[]): Promise<SaveResult> {
		await delay(SIMULATED_LATENCY_MS * 2);

		const successes: SaveResult["successes"] = [];
		const failures: SaveResult["failures"] = [];
		const refreshedRecords: LoadedRecord[] = [];

		for (const change of changes) {
			const task = this.tasks.find((t) => t.id === change.recordId);
			if (!task) {
				failures.push({ recordId: change.recordId, message: "Record not found." });
				continue;
			}
			if ("Subject" in change.fields) task.subject = String(change.fields.Subject ?? "");
			if ("Status" in change.fields) task.status = String(change.fields.Status ?? "");
			if ("Priority" in change.fields) task.priority = String(change.fields.Priority ?? "");
			if ("ActivityDate" in change.fields) task.activityDate = String(change.fields.ActivityDate ?? "");
			if ("Description" in change.fields) task.description = String(change.fields.Description ?? "");
			if ("OwnerId" in change.fields) {
				const newOwnerId = String(change.fields.OwnerId ?? "");
				task.ownerId = newOwnerId;
				task.ownerName = ACCOUNT_OWNERS.find((o) => o.id === newOwnerId)?.name ?? task.ownerName;
			}
			task.lastModifiedDate = new Date().toISOString();
			successes.push({ objectApiName: "Task", recordId: task.id });
			refreshedRecords.push(taskToLoadedRecord(task));
		}

		return { successes, failures, refreshedRecords };
	}
}
