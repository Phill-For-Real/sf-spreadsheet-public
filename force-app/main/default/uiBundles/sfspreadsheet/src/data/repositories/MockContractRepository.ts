import type { FieldMetadata, LoadedRecord, PageResult } from "../../types/record";
import type { QueryOptions, RecordChange, RecordRepository, SaveResult } from "../../types/recordRepository";
import {
	CONTRACT_FIELD_METADATA,
	contractToLoadedRecord,
	generateMockContracts,
	type MockContract,
} from "../../mocks/mockContractData";
import { filterAndPaginate } from "./mockQueryEngine";
import { filterFieldMetadata } from "../metadata/fieldMetadataMapper";

const SIMULATED_LATENCY_MS = 180;

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Local, in-memory `RecordRepository` for Contract. `accounts` must be supplied
 * by the caller so every mock Contract's `AccountId` is a real, already-loaded Account ID.
 */
export class MockContractRepository implements RecordRepository {
	private contracts: MockContract[];

	constructor(accounts: { id: string; name: string }[], options: { contractCount?: number; seed?: number } = {}) {
		const { contractCount = 40, seed = 42 } = options;
		this.contracts = generateMockContracts(contractCount, accounts, seed);
	}

	async getFieldMetadata(fields?: string[]): Promise<FieldMetadata[]> {
		await delay(SIMULATED_LATENCY_MS);
		return filterFieldMetadata(CONTRACT_FIELD_METADATA, fields);
	}

	async loadPage(options: QueryOptions): Promise<PageResult> {
		await delay(SIMULATED_LATENCY_MS);
		const records: LoadedRecord[] = this.contracts.map(contractToLoadedRecord);
		return filterAndPaginate(records, options);
	}

	async updateRecords(changes: RecordChange[]): Promise<SaveResult> {
		await delay(SIMULATED_LATENCY_MS * 2);

		const successes: SaveResult["successes"] = [];
		const failures: SaveResult["failures"] = [];
		const refreshedRecords: LoadedRecord[] = [];

		for (const change of changes) {
			const contract = this.contracts.find((c) => c.id === change.recordId);
			if (!contract) {
				failures.push({ recordId: change.recordId, message: "Record not found." });
				continue;
			}

			if ("Status" in change.fields) {
				contract.status = String(change.fields.Status ?? "");
			}
			if ("EndDate" in change.fields) {
				contract.endDate = change.fields.EndDate === null ? null : String(change.fields.EndDate ?? "");
			}
			if ("OwnerId" in change.fields) {
				contract.ownerId = String(change.fields.OwnerId ?? "");
				// In a real scenario, we'd look up the owner name; for mock, just use a placeholder
				contract.ownerName = `Owner ${contract.ownerId}`;
			}

			contract.lastModifiedDate = new Date().toISOString();
			successes.push({ objectApiName: "Contract", recordId: contract.id });
			refreshedRecords.push(contractToLoadedRecord(contract));
		}

		return { successes, failures, refreshedRecords };
	}
}
