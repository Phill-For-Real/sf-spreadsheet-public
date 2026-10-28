import type { FieldMetadata, LoadedRecord, PageResult } from "../../types/record";
import type { QueryOptions, RecordChange, RecordRepository, SaveResult } from "../../types/recordRepository";
import { ACCOUNT_RECORD_FIELD_METADATA, accountRecordToLoadedRecord, generateMockAccountRecords, ACCOUNT_OWNERS, type MockAccountRecord } from "../../mocks/mockAccountRecordData";
import { filterAndPaginate } from "./mockQueryEngine";
import { filterFieldMetadata } from "../metadata/fieldMetadataMapper";

const SIMULATED_LATENCY_MS = 180;

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Local, in-memory `RecordRepository` for Account, used in mock mode by any use case that bulk-edits Account fields or reassigns Account ownership. */
export class MockAccountRepository implements RecordRepository {
	readonly accounts: MockAccountRecord[];

	constructor(options: { accountCount?: number; seed?: number } = {}) {
		const { accountCount = 60, seed = 51 } = options;
		this.accounts = generateMockAccountRecords(accountCount, seed);
	}

	async getFieldMetadata(fields?: string[]): Promise<FieldMetadata[]> {
		await delay(SIMULATED_LATENCY_MS);
		return filterFieldMetadata(ACCOUNT_RECORD_FIELD_METADATA, fields);
	}

	async loadPage(options: QueryOptions): Promise<PageResult> {
		await delay(SIMULATED_LATENCY_MS);
		const records: LoadedRecord[] = this.accounts.map(accountRecordToLoadedRecord);
		return filterAndPaginate(records, options);
	}

	async updateRecords(changes: RecordChange[]): Promise<SaveResult> {
		await delay(SIMULATED_LATENCY_MS * 2);

		const successes: SaveResult["successes"] = [];
		const failures: SaveResult["failures"] = [];
		const refreshedRecords: LoadedRecord[] = [];

		for (const change of changes) {
			const account = this.accounts.find((a) => a.id === change.recordId);
			if (!account) {
				failures.push({ recordId: change.recordId, message: "Record not found." });
				continue;
			}
			if ("Name" in change.fields) account.name = String(change.fields.Name ?? "");
			if ("Industry" in change.fields) account.industry = String(change.fields.Industry ?? "");
			if ("Type" in change.fields) account.type = String(change.fields.Type ?? "");
			if ("Phone" in change.fields) account.phone = String(change.fields.Phone ?? "");
			if ("Website" in change.fields) account.website = String(change.fields.Website ?? "");
			if ("OwnerId" in change.fields) {
				const newOwnerId = String(change.fields.OwnerId ?? "");
				account.ownerId = newOwnerId;
				account.ownerName = ACCOUNT_OWNERS.find((o) => o.id === newOwnerId)?.name ?? account.ownerName;
			}
			account.lastModifiedDate = new Date().toISOString();
			successes.push({ objectApiName: "Account", recordId: account.id });
			refreshedRecords.push(accountRecordToLoadedRecord(account));
		}

		return { successes, failures, refreshedRecords };
	}
}
