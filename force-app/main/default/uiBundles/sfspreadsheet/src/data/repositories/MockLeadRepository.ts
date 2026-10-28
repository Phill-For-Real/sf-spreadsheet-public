import type { FieldMetadata, LoadedRecord, PageResult } from "../../types/record";
import type { QueryOptions, RecordChange, RecordRepository, SaveResult } from "../../types/recordRepository";
import { generateMockLeads, leadToLoadedRecord, LEAD_FIELD_METADATA, type MockLead } from "../../mocks/mockLeadData";
import { filterAndPaginate } from "./mockQueryEngine";
import { filterFieldMetadata } from "../metadata/fieldMetadataMapper";

/** Simulated network latency, matching MockFinancialSpreadRepository's convention so loading states are visible/testable in mock mode. */
const SIMULATED_LATENCY_MS = 180;

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Local, in-memory `RecordRepository` for Lead, used in mock mode.
 * Leads are generated independently with no cross-repository dependencies.
 */
export class MockLeadRepository implements RecordRepository {
	private leads: MockLead[];

	constructor(options: { leadCount?: number; seed?: number } = {}) {
		const { leadCount = 100, seed = 42 } = options;
		this.leads = generateMockLeads(leadCount, seed);
	}

	async getFieldMetadata(fields?: string[]): Promise<FieldMetadata[]> {
		await delay(SIMULATED_LATENCY_MS);
		return filterFieldMetadata(LEAD_FIELD_METADATA, fields);
	}

	async loadPage(options: QueryOptions): Promise<PageResult> {
		await delay(SIMULATED_LATENCY_MS);
		const records: LoadedRecord[] = this.leads.map(leadToLoadedRecord);
		return filterAndPaginate(records, options);
	}

	async updateRecords(changes: RecordChange[]): Promise<SaveResult> {
		await delay(SIMULATED_LATENCY_MS * 2);

		const successes: SaveResult["successes"] = [];
		const failures: SaveResult["failures"] = [];
		const refreshedRecords: LoadedRecord[] = [];

		for (const change of changes) {
			const lead = this.leads.find((l) => l.id === change.recordId);
			if (!lead) {
				failures.push({ recordId: change.recordId, message: "Record not found." });
				continue;
			}

			if ("FirstName" in change.fields) lead.firstName = String(change.fields.FirstName ?? "");
			if ("LastName" in change.fields) lead.lastName = String(change.fields.LastName ?? "");
			if ("Company" in change.fields) lead.company = String(change.fields.Company ?? "");
			if ("Email" in change.fields) lead.email = change.fields.Email === null ? null : String(change.fields.Email ?? "");
			if ("Phone" in change.fields) lead.phone = change.fields.Phone === null ? null : String(change.fields.Phone ?? "");
			if ("Status" in change.fields) lead.status = String(change.fields.Status ?? "");
			if ("Rating" in change.fields) lead.rating = change.fields.Rating === null ? null : String(change.fields.Rating ?? "");
			if ("LeadSource" in change.fields) lead.leadSource = String(change.fields.LeadSource ?? "");
			if ("OwnerId" in change.fields) lead.ownerId = String(change.fields.OwnerId ?? "");
			lead.lastModifiedDate = new Date().toISOString();

			successes.push({ objectApiName: "Lead", recordId: lead.id });
			refreshedRecords.push(leadToLoadedRecord(lead));
		}

		return { successes, failures, refreshedRecords };
	}
}
