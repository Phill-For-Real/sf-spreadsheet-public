import type {
	AssumptionsInput,
	ConsolidationResult,
	FinancialAssumptions,
	FinancialDetailItem,
	FinancialSpreadRepository,
	LineItemTemplateRow,
	LineValue,
	LineValueChange,
	LineValueSaveFailure,
	LineValueSaveResult,
	LinkedAsset,
	NewDetailItemInput,
	NewPeriodInput,
	NewSpreadInput,
	Period,
	Scenario,
	SpreadSummary,
	SubjectDetails,
	SubjectRef,
	UpdateDetailItemInput,
} from "../../types/financialSpread";
import { getMockApplicableStatementTypes, getMockLineItemTemplate } from "../../mocks/mockLineItemTemplates";
import { MockFinancialDataStore, generateMockContacts, generateMockLocations, type MockContact, type MockLocation } from "../../mocks/mockFinancialData";
import { generateMockAccounts, generateMockAssets, type MockAccount, type MockAsset } from "../../mocks/mockDataGenerator";

/** Simulated network latency, matching MockRecordRepository's convention so loading states are visible/testable in mock mode. */
const SIMULATED_LATENCY_MS = 180;

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Local, in-memory implementation of `FinancialSpreadRepository` for mock
 * mode — mirrors the real Salesforce-backed repository's behavior
 * (including create-vs-update branching on save) without an org, and backs
 * the automated test suite with deterministic data. Mock mode is opt-in
 * only (see data/repositories/createRepository.ts) and never selected
 * automatically in a production build.
 */
export class MockFinancialSpreadRepository implements FinancialSpreadRepository {
	private store = new MockFinancialDataStore();
	accounts: MockAccount[];
	contacts: MockContact[];
	locations: MockLocation[];
	assets: MockAsset[];
	/** Period IDs that should simulate a Salesforce-side save failure, for testing partial-failure handling — mirrors MockRecordRepository's setFailingRecordIds. */
	private failingPeriodLineItemPairs: Set<string> = new Set();

	constructor(options: { accountCount?: number; seed?: number } = {}) {
		const { accountCount = 20, seed = 42 } = options;
		this.accounts = generateMockAccounts(accountCount, seed);
		this.contacts = generateMockContacts(this.accounts, seed + 1);
		this.locations = generateMockLocations(8);
		this.assets = generateMockAssets(10, seed + 2);
		this.store.seedDemoData(this.accounts, this.contacts, this.assets);
	}

	/** Test/demo hook: force a specific (periodId, lineItemCode) pair to fail on next save. */
	setFailingPairs(pairs: { periodId: string; lineItemCode: string }[]): void {
		this.failingPeriodLineItemPairs = new Set(pairs.map((p) => `${p.periodId}:${p.lineItemCode}`));
	}

	async listSpreadsForSubject(subject: SubjectRef): Promise<SpreadSummary[]> {
		await delay(SIMULATED_LATENCY_MS);
		return this.store.listSpreadsForSubject(subject.objectApiName, subject.recordId);
	}

	async listRecentSpreads(limit = 10, category?: string): Promise<SpreadSummary[]> {
		await delay(SIMULATED_LATENCY_MS);
		return this.store.listRecentSpreads(limit, category);
	}

	async getSpread(spreadId: string): Promise<SpreadSummary | null> {
		await delay(SIMULATED_LATENCY_MS);
		return this.store.getSpread(spreadId) ?? null;
	}

	async loadSpread(spreadId: string): Promise<{ periods: Period[]; values: LineValue[] }> {
		await delay(SIMULATED_LATENCY_MS);
		const periods = this.store.getPeriodsForSpread(spreadId);
		const periodIds = periods.map((p) => p.periodId);
		const values: LineValue[] = this.store.getLineValuesForPeriods(periodIds).map((v) => ({
			lineValueId: v.id,
			periodId: v.periodId,
			lineItemCode: v.lineItemCode,
			value: v.value,
		}));
		return { periods, values };
	}

	/**
	 * Returns the full superset of statement types that COULD apply to this
	 * subject object — category-based narrowing happens one layer up, in
	 * FinancialStatementWorkbench.tsx's call to narrowStatementTypesByCategory,
	 * identically for this mock repository and the real one (since
	 * Spread_Subject_Mapping__mdt has no category field to narrow by at query
	 * time either).
	 */
	async getApplicableStatementTypes(subjectObjectApiName: string): Promise<string[]> {
		await delay(SIMULATED_LATENCY_MS);
		return getMockApplicableStatementTypes(subjectObjectApiName);
	}

	async getLineItemTemplate(statementType: string): Promise<LineItemTemplateRow[]> {
		await delay(SIMULATED_LATENCY_MS);
		return getMockLineItemTemplate(statementType);
	}

	async createSpread(subject: SubjectRef, input: NewSpreadInput): Promise<SpreadSummary> {
		await delay(SIMULATED_LATENCY_MS);
		return this.store.createSpread(subject, input);
	}

	async createPeriod(spreadId: string, input: NewPeriodInput): Promise<Period> {
		await delay(SIMULATED_LATENCY_MS);
		return this.store.createPeriod(spreadId, input);
	}

	async deletePeriod(periodId: string): Promise<void> {
		await delay(SIMULATED_LATENCY_MS);
		this.store.deletePeriod(periodId);
	}

	async saveLineValues(changes: LineValueChange[]): Promise<LineValueSaveResult> {
		await delay(SIMULATED_LATENCY_MS * 2);

		const successes: LineValueSaveResult["successes"] = [];
		const failures: LineValueSaveFailure[] = [];

		for (const change of changes) {
			const pairKey = `${change.periodId}:${change.lineItemCode}`;
			if (this.failingPeriodLineItemPairs.has(pairKey)) {
				failures.push({
					periodId: change.periodId,
					lineItemCode: change.lineItemCode,
					message: "FIELD_CUSTOM_VALIDATION_EXCEPTION: This value failed a simulated validation rule.",
				});
				continue;
			}

			const lineValueId = this.store.upsertLineValue(change.periodId, change.lineItemCode, change.newValue, change.existingLineValueId);
			successes.push({ periodId: change.periodId, lineItemCode: change.lineItemCode, lineValueId });
		}

		return { successes, failures };
	}

	async getAssumptions(spreadId: string): Promise<FinancialAssumptions | null> {
		await delay(SIMULATED_LATENCY_MS);
		return this.store.getAssumptionsForSpread(spreadId) ?? null;
	}

	async saveAssumptions(spreadId: string, input: AssumptionsInput, existingAssumptionId?: string): Promise<FinancialAssumptions> {
		await delay(SIMULATED_LATENCY_MS);
		return this.store.upsertAssumptions(spreadId, input, existingAssumptionId);
	}

	async listConsolidationCandidates(excludeSpreadId: string, searchTerm?: string): Promise<SpreadSummary[]> {
		await delay(SIMULATED_LATENCY_MS);
		return this.store.listConsolidationCandidates(excludeSpreadId, searchTerm);
	}

	/**
	 * Pure local aggregation — no Apex involved, per the mock-mode-parity
	 * requirement for this feature: the mock repository must simulate the
	 * consolidation math itself (see MockFinancialDataStore.consolidateSpread)
	 * rather than depend on an org, so mock mode stays fully functional
	 * without one.
	 */
	async consolidateSpread(parentSpreadId: string, childSpreadIds: string[]): Promise<ConsolidationResult> {
		await delay(SIMULATED_LATENCY_MS * 2);
		const { periodsWritten, lineValuesWritten } = this.store.consolidateSpread(parentSpreadId, childSpreadIds);
		return {
			success: true,
			periodsWritten,
			lineValuesWritten,
			message: `Consolidated ${childSpreadIds.length} child spread(s) onto parent spread ${parentSpreadId}.`,
		};
	}

	async getSubjectDetails(subject: SubjectRef): Promise<SubjectDetails | null> {
		await delay(SIMULATED_LATENCY_MS);

		if (subject.objectApiName === "Account") {
			const account = this.accounts.find((a) => a.id === subject.recordId);
			if (!account) return null;
			return {
				objectApiName: "Account",
				recordId: account.id,
				displayName: account.name,
				fields: {
					Industry: account.industry || null,
					Phone: account.phone || null,
					Website: account.website || null,
					Owner: account.ownerName || null,
				},
			};
		}

		if (subject.objectApiName === "Contact") {
			const contact = this.contacts.find((c) => c.id === subject.recordId);
			if (!contact) return null;
			const displayName = [contact.firstName, contact.lastName].filter(Boolean).join(" ");
			const linkedAccount = this.accounts.find((a) => a.id === contact.accountId);
			return {
				objectApiName: "Contact",
				recordId: contact.id,
				displayName,
				fields: {
					Email: null,
					Phone: null,
					Account: linkedAccount?.name || null,
				},
			};
		}

		if (subject.objectApiName === "Location") {
			// Location mock data not yet fully implemented; return minimal placeholder
			return {
				objectApiName: "Location",
				recordId: subject.recordId,
				displayName: `Location ${subject.recordId}`,
				fields: {
					Address: null,
				},
			};
		}

		return null;
	}

	async cloneScenario(spreadId: string, targetScenario: Scenario): Promise<{ periodsCreated: number; valuesCloned: number }> {
		await delay(SIMULATED_LATENCY_MS);
		const basePeriodsForSpread = this.store.getPeriodsForSpread(spreadId).filter((p) => p.scenario === "Base");
		let periodsCreated = 0;
		let valuesCloned = 0;

		// Create new periods for target scenario
		const basePeriodToNewPeriodId = new Map<string, string>();
		for (const basePeriod of basePeriodsForSpread) {
			const newPeriod = this.store.createPeriod(spreadId, {
				label: basePeriod.label,
				endDate: basePeriod.endDate,
				periodType: basePeriod.periodType,
				sequence: basePeriod.sequence,
				scenario: targetScenario,
			});
			basePeriodToNewPeriodId.set(basePeriod.periodId, newPeriod.periodId);
			periodsCreated++;
		}

		// Clone line values from Base periods to new scenario periods
		const basePeriodIds = basePeriodsForSpread.map((p) => p.periodId);
		const baseLineValues = this.store.getLineValuesForPeriods(basePeriodIds);
		for (const baseLineValue of baseLineValues) {
			const newPeriodId = basePeriodToNewPeriodId.get(baseLineValue.periodId);
			if (newPeriodId) {
				this.store.upsertLineValue(newPeriodId, baseLineValue.lineItemCode, baseLineValue.value);
				valuesCloned++;
			}
		}

		return { periodsCreated, valuesCloned };
	}

	async getLinkedAsset(spreadId: string): Promise<LinkedAsset | null> {
		await delay(SIMULATED_LATENCY_MS);
		return this.store.getLinkedAsset(spreadId) ?? null;
	}

	async getDetailItemsForPeriods(periodIds: string[]): Promise<FinancialDetailItem[]> {
		await delay(SIMULATED_LATENCY_MS);
		return this.store.getDetailItemsForPeriods(periodIds);
	}

	async createDetailItem(periodId: string, input: NewDetailItemInput): Promise<FinancialDetailItem> {
		await delay(SIMULATED_LATENCY_MS);
		return this.store.createDetailItem(periodId, input);
	}

	async updateDetailItem(detailItemId: string, input: UpdateDetailItemInput): Promise<FinancialDetailItem> {
		await delay(SIMULATED_LATENCY_MS);
		return this.store.updateDetailItem(detailItemId, input);
	}

	async deleteDetailItem(detailItemId: string): Promise<void> {
		await delay(SIMULATED_LATENCY_MS);
		this.store.deleteDetailItem(detailItemId);
	}
}
