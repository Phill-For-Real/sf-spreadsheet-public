import type { PageResult, QueryOptions, RecordChange, RecordRepository, SaveResult } from "../../types/query";
import type { FieldMetadata, LoadedRecord } from "../../types/record";
import {
	accountToLoadedRecord,
	generateMockAccounts,
	generateMockOpportunities,
	opportunityToLoadedRecord,
	type MockAccount,
	type MockOpportunity,
} from "../../mocks/mockDataGenerator";
import { ACCOUNT_FIELD_METADATA, OPPORTUNITY_FIELD_METADATA } from "../../mocks/mockFieldMetadata";

/** Simulated network latency so loading states and skeletons are visible/testable in mock mode. */
const SIMULATED_LATENCY_MS = 180;

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function compareValues(a: unknown, b: unknown): number {
	if (a === b) return 0;
	if (a === null || a === undefined) return -1;
	if (b === null || b === undefined) return 1;
	if (typeof a === "number" && typeof b === "number") return a - b;
	return String(a).localeCompare(String(b));
}

/**
 * Local, in-memory implementation of `RecordRepository` for mock mode. Backs
 * development without a Salesforce org and the automated test suite with
 * deterministic data. Supports the same operations as
 * `SalesforceRecordRepository` — pagination, filtering, sorting, update with
 * simulated partial failures — so the UI layer is identical in both modes.
 *
 * Mock mode is opt-in only (see `data/repositories/createRepository.ts`) and
 * is never selected automatically in a production build.
 */
export class MockRecordRepository implements RecordRepository {
	private accounts: MockAccount[];
	private opportunities: MockOpportunity[];
	/** Record IDs that should simulate a Salesforce-side save failure, for testing partial-failure handling. */
	private failingRecordIds: Set<string>;

	constructor(options: { accountCount?: number; opportunityCount?: number; seed?: number } = {}) {
		const { accountCount = 250, opportunityCount = 600, seed = 42 } = options;
		this.accounts = generateMockAccounts(accountCount, seed);
		this.opportunities = generateMockOpportunities(opportunityCount, this.accounts, seed + 1);
		this.failingRecordIds = new Set();
	}

	/** Test/demo hook: force specific record IDs to fail on next save, to exercise partial-failure UI. */
	setFailingRecordIds(ids: string[]): void {
		this.failingRecordIds = new Set(ids);
	}

	async getFieldMetadata(objectApiName: string): Promise<FieldMetadata[]> {
		await delay(SIMULATED_LATENCY_MS);
		if (objectApiName === "Account") return ACCOUNT_FIELD_METADATA;
		if (objectApiName === "Opportunity") return OPPORTUNITY_FIELD_METADATA;
		return [];
	}

	async loadPage(options: QueryOptions): Promise<PageResult> {
		await delay(SIMULATED_LATENCY_MS);

		const records: LoadedRecord[] =
			options.objectApiName === "Account"
				? this.accounts.map(accountToLoadedRecord)
				: options.objectApiName === "Opportunity"
					? this.opportunities.map(opportunityToLoadedRecord)
					: [];

		let filtered = records;
		for (const filter of options.filters ?? []) {
			filtered = filtered.filter((record) => {
				const field = record.fields[filter.fieldApiName];
				const value = field?.value;
				switch (filter.operator) {
					case "eq":
						return value === filter.value;
					case "neq":
						return value !== filter.value;
					case "like": {
						const needle = String(filter.value).toLowerCase().replace(/%/g, "");
						return String(value ?? "").toLowerCase().includes(needle);
					}
					case "gte":
						return compareValues(value, filter.value) >= 0;
					case "lte":
						return compareValues(value, filter.value) <= 0;
					case "in":
						return Array.isArray(filter.value) && filter.value.includes(value);
					default:
						return true;
				}
			});
		}

		if (options.sort && options.sort.length > 0) {
			const sortSpecs = options.sort;
			filtered = [...filtered].sort((a, b) => {
				for (const spec of sortSpecs) {
					const aVal = a.fields[spec.fieldApiName]?.value;
					const bVal = b.fields[spec.fieldApiName]?.value;
					const cmp = compareValues(aVal, bVal);
					if (cmp !== 0) return spec.direction === "ASC" ? cmp : -cmp;
				}
				return 0;
			});
		}

		const afterIndex = options.after ? filtered.findIndex((r) => r.key.recordId === options.after) + 1 : 0;
		const page = filtered.slice(afterIndex, afterIndex + options.first);
		const hasNextPage = afterIndex + options.first < filtered.length;

		return {
			records: page,
			pageInfo: {
				hasNextPage,
				endCursor: page.length > 0 ? page[page.length - 1].key.recordId : undefined,
			},
			totalCount: filtered.length,
		};
	}

	async updateRecords(changes: RecordChange[]): Promise<SaveResult> {
		await delay(SIMULATED_LATENCY_MS * 2);

		const successes: SaveResult["successes"] = [];
		const failures: SaveResult["failures"] = [];
		const refreshedRecords: LoadedRecord[] = [];

		for (const change of changes) {
			if (this.failingRecordIds.has(change.recordId)) {
				failures.push({
					objectApiName: change.objectApiName,
					recordId: change.recordId,
					message: "FIELD_CUSTOM_VALIDATION_EXCEPTION: This record failed a simulated validation rule.",
				});
				continue;
			}

			if (change.objectApiName === "Account") {
				const account = this.accounts.find((a) => a.id === change.recordId);
				if (!account) {
					failures.push({ objectApiName: "Account", recordId: change.recordId, message: "Record not found." });
					continue;
				}
				if ("Name" in change.fields) account.name = String(change.fields.Name ?? "");
				if ("Industry" in change.fields) account.industry = String(change.fields.Industry ?? "");
				if ("Type" in change.fields) account.type = String(change.fields.Type ?? "");
				if ("Phone" in change.fields) account.phone = String(change.fields.Phone ?? "");
				if ("Website" in change.fields) account.website = String(change.fields.Website ?? "");
				account.lastModifiedDate = new Date().toISOString();
				successes.push({ objectApiName: "Account", recordId: account.id });
				refreshedRecords.push(accountToLoadedRecord(account));
			} else if (change.objectApiName === "Opportunity") {
				const opp = this.opportunities.find((o) => o.id === change.recordId);
				if (!opp) {
					failures.push({ objectApiName: "Opportunity", recordId: change.recordId, message: "Record not found." });
					continue;
				}
				if ("Name" in change.fields) opp.name = String(change.fields.Name ?? "");
				if ("StageName" in change.fields) opp.stageName = String(change.fields.StageName ?? "");
				if ("Amount" in change.fields) opp.amount = Number(change.fields.Amount ?? 0);
				if ("CloseDate" in change.fields) opp.closeDate = String(change.fields.CloseDate ?? "");
				if ("Probability" in change.fields) opp.probability = Number(change.fields.Probability ?? 0);
				if ("NextStep" in change.fields) opp.nextStep = String(change.fields.NextStep ?? "");
				opp.lastModifiedDate = new Date().toISOString();
				successes.push({ objectApiName: "Opportunity", recordId: opp.id });
				refreshedRecords.push(opportunityToLoadedRecord(opp));
			} else {
				failures.push({ objectApiName: change.objectApiName, recordId: change.recordId, message: "Unsupported object." });
			}
		}

		return { successes, failures, refreshedRecords };
	}
}
