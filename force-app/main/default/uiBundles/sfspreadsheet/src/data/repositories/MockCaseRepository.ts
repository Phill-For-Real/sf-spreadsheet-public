import type { FieldMetadata, LoadedRecord, PageResult } from "../../types/record";
import type { QueryOptions, RecordChange, RecordRepository, SaveResult } from "../../types/recordRepository";
import { CASE_ASSIGNEES, CASE_FIELD_METADATA, caseToLoadedRecord, generateMockCases, type MockCase } from "../../mocks/mockCaseData";
import { filterAndPaginate } from "./mockQueryEngine";
import { filterFieldMetadata } from "../metadata/fieldMetadataMapper";

const SIMULATED_LATENCY_MS = 180;

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Local, in-memory `RecordRepository` for Case. `accounts` must be supplied
 * by the caller (same correlation rule as `MockTaskRepository`) so every
 * mock Case's `AccountId` is a real, already-loaded Account ID.
 */
export class MockCaseRepository implements RecordRepository {
	private cases: MockCase[];

	constructor(accounts: { id: string; name: string }[], options: { caseCount?: number; seed?: number } = {}) {
		const { caseCount = 60, seed = 91 } = options;
		this.cases = generateMockCases(caseCount, accounts, seed);
	}

	async getFieldMetadata(fields?: string[]): Promise<FieldMetadata[]> {
		await delay(SIMULATED_LATENCY_MS);
		return filterFieldMetadata(CASE_FIELD_METADATA, fields);
	}

	async loadPage(options: QueryOptions): Promise<PageResult> {
		await delay(SIMULATED_LATENCY_MS);
		const records: LoadedRecord[] = this.cases.map(caseToLoadedRecord);
		return filterAndPaginate(records, options);
	}

	async updateRecords(changes: RecordChange[]): Promise<SaveResult> {
		await delay(SIMULATED_LATENCY_MS * 2);

		const successes: SaveResult["successes"] = [];
		const failures: SaveResult["failures"] = [];
		const refreshedRecords: LoadedRecord[] = [];

		for (const change of changes) {
			const caseRecord = this.cases.find((c) => c.id === change.recordId);
			if (!caseRecord) {
				failures.push({ recordId: change.recordId, message: "Record not found." });
				continue;
			}
			if ("Subject" in change.fields) caseRecord.subject = String(change.fields.Subject ?? "");
			if ("Status" in change.fields) caseRecord.status = String(change.fields.Status ?? "");
			if ("Priority" in change.fields) caseRecord.priority = String(change.fields.Priority ?? "");
			if ("Origin" in change.fields) caseRecord.origin = String(change.fields.Origin ?? "");
			if ("OwnerId" in change.fields) {
				const newOwnerId = String(change.fields.OwnerId ?? "");
				caseRecord.ownerId = newOwnerId;
				caseRecord.ownerName = CASE_ASSIGNEES.find((a) => a.id === newOwnerId)?.name ?? caseRecord.ownerName;
			}
			caseRecord.lastModifiedDate = new Date().toISOString();
			successes.push({ objectApiName: "Case", recordId: caseRecord.id });
			refreshedRecords.push(caseToLoadedRecord(caseRecord));
		}

		return { successes, failures, refreshedRecords };
	}
}
