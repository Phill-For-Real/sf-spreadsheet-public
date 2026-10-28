import type { FieldMetadata, LoadedRecord, PageResult } from "../../types/record";
import type { QueryOptions, RecordChange, RecordRepository, SaveResult } from "../../types/recordRepository";
import { generateMockAccounts } from "../../mocks/mockDataGenerator";
import { generateMockOpportunities, opportunityToLoadedRecord, OPPORTUNITY_FIELD_METADATA, type MockOpportunity } from "../../mocks/mockOpportunityData";
import { filterAndPaginate } from "./mockQueryEngine";
import { filterFieldMetadata } from "../metadata/fieldMetadataMapper";

/** Simulated network latency, matching MockFinancialSpreadRepository's convention so loading states are visible/testable in mock mode. */
const SIMULATED_LATENCY_MS = 180;

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Local, in-memory `RecordRepository` for Opportunity, used in mock mode.
 * Opportunities are correlated to a fixed set of mock Accounts generated
 * internally (not shared with other mock repositories' own Account
 * generation) so every Opportunity's `Account.Name` is consistent across
 * records without a cross-repository dependency.
 */
export class MockOpportunityRepository implements RecordRepository {
	private opportunities: MockOpportunity[];

	constructor(options: { accountCount?: number; opportunityCount?: number; seed?: number } = {}) {
		const { accountCount = 40, opportunityCount = 150, seed = 43 } = options;
		const accounts = generateMockAccounts(accountCount, seed - 1);
		this.opportunities = generateMockOpportunities(opportunityCount, accounts, seed);
	}

	async getFieldMetadata(fields?: string[]): Promise<FieldMetadata[]> {
		await delay(SIMULATED_LATENCY_MS);
		return filterFieldMetadata(OPPORTUNITY_FIELD_METADATA, fields);
	}

	async loadPage(options: QueryOptions): Promise<PageResult> {
		await delay(SIMULATED_LATENCY_MS);
		const records: LoadedRecord[] = this.opportunities.map(opportunityToLoadedRecord);
		return filterAndPaginate(records, options);
	}

	async updateRecords(changes: RecordChange[]): Promise<SaveResult> {
		await delay(SIMULATED_LATENCY_MS * 2);

		const successes: SaveResult["successes"] = [];
		const failures: SaveResult["failures"] = [];
		const refreshedRecords: LoadedRecord[] = [];

		for (const change of changes) {
			const opp = this.opportunities.find((o) => o.id === change.recordId);
			if (!opp) {
				failures.push({ recordId: change.recordId, message: "Record not found." });
				continue;
			}
			if ("Name" in change.fields) opp.name = String(change.fields.Name ?? "");
			if ("StageName" in change.fields) opp.stageName = String(change.fields.StageName ?? "");
			if ("Amount" in change.fields) opp.amount = Number(change.fields.Amount ?? 0);
			if ("CloseDate" in change.fields) opp.closeDate = String(change.fields.CloseDate ?? "");
			if ("Probability" in change.fields) opp.probability = Number(change.fields.Probability ?? 0);
			if ("NextStep" in change.fields) opp.nextStep = change.fields.NextStep === null ? null : String(change.fields.NextStep ?? "");
			opp.lastModifiedDate = new Date().toISOString();
			successes.push({ objectApiName: "Opportunity", recordId: opp.id });
			refreshedRecords.push(opportunityToLoadedRecord(opp));
		}

		return { successes, failures, refreshedRecords };
	}
}
