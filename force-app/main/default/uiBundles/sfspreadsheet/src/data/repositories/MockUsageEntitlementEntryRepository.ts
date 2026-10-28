import type { FieldMetadata, LoadedRecord, PageResult } from "../../types/record";
import type { QueryOptions, RecordChange, RecordRepository, SaveResult } from "../../types/recordRepository";
import {
	generateMockUsageEntitlementEntries,
	usageEntitlementEntryToLoadedRecord,
	USAGE_ENTITLEMENT_ENTRY_FIELD_METADATA,
	type MockUsageEntitlementEntry,
} from "../../mocks/mockUsageEntitlementEntryData";
import { filterAndPaginate } from "./mockQueryEngine";
import { filterFieldMetadata } from "../metadata/fieldMetadataMapper";

/** Simulated network latency, matching other mock repositories' convention so loading states are visible/testable in mock mode. */
const SIMULATED_LATENCY_MS = 180;

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Local, in-memory `RecordRepository` for UsageEntitlementEntry, used in mock mode.
 * Entries are generated independently (no cross-repository dependencies) with
 * deliberately crafted variance cases for rule-testing.
 */
export class MockUsageEntitlementEntryRepository implements RecordRepository {
	private entries: MockUsageEntitlementEntry[];

	constructor(options: { entryCount?: number; seed?: number } = {}) {
		const { entryCount = 50, seed = 42 } = options;
		this.entries = generateMockUsageEntitlementEntries(entryCount, seed);
	}

	async getFieldMetadata(fields?: string[]): Promise<FieldMetadata[]> {
		await delay(SIMULATED_LATENCY_MS);
		return filterFieldMetadata(USAGE_ENTITLEMENT_ENTRY_FIELD_METADATA, fields);
	}

	async loadPage(options: QueryOptions): Promise<PageResult> {
		await delay(SIMULATED_LATENCY_MS);
		const records: LoadedRecord[] = this.entries.map(usageEntitlementEntryToLoadedRecord);
		return filterAndPaginate(records, options);
	}

	async updateRecords(changes: RecordChange[]): Promise<SaveResult> {
		await delay(SIMULATED_LATENCY_MS * 2);

		const successes: SaveResult["successes"] = [];
		const failures: SaveResult["failures"] = [];
		const refreshedRecords: LoadedRecord[] = [];

		for (const change of changes) {
			const entry = this.entries.find((e) => e.id === change.recordId);
			if (!entry) {
				failures.push({ recordId: change.recordId, message: "Record not found." });
				continue;
			}

			if ("TransactionDate" in change.fields) entry.transactionDate = String(change.fields.TransactionDate ?? "");
			if ("OpeningBalance" in change.fields) entry.openingBalance = Number(change.fields.OpeningBalance ?? 0);
			if ("TransactionQuantity" in change.fields) entry.transactionQuantity = Number(change.fields.TransactionQuantity ?? 0);
			if ("ClosingBalance" in change.fields) entry.closingBalance = Number(change.fields.ClosingBalance ?? 0);
			if ("TransactionType" in change.fields) entry.transactionType = String(change.fields.TransactionType ?? "");
			if ("TransactionReason" in change.fields) entry.transactionReason = String(change.fields.TransactionReason ?? "");

			entry.lastModifiedDate = new Date().toISOString();
			successes.push({ objectApiName: "UsageEntitlementEntry", recordId: entry.id });
			refreshedRecords.push(usageEntitlementEntryToLoadedRecord(entry));
		}

		return { successes, failures, refreshedRecords };
	}
}
