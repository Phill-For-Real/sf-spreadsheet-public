import type {
	AssumptionsInput,
	FinancialAssumptions,
	FinancialSpreadRepository,
	LineItemTemplateRow,
	LineValue,
	LineValueChange,
	LineValueSaveFailure,
	LineValueSaveResult,
	NewPeriodInput,
	NewSpreadInput,
	Period,
	SpreadSummary,
	SubjectRef,
} from "../../types/financialSpread";
import { getMockApplicableStatementTypes, getMockLineItemTemplate } from "../../mocks/mockLineItemTemplates";
import { MockFinancialDataStore, generateMockContacts, type MockContact } from "../../mocks/mockFinancialData";
import { generateMockAccounts, type MockAccount } from "../../mocks/mockDataGenerator";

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
	/** Period IDs that should simulate a Salesforce-side save failure, for testing partial-failure handling — mirrors MockRecordRepository's setFailingRecordIds. */
	private failingPeriodLineItemPairs: Set<string> = new Set();

	constructor(options: { accountCount?: number; seed?: number } = {}) {
		const { accountCount = 20, seed = 42 } = options;
		this.accounts = generateMockAccounts(accountCount, seed);
		this.contacts = generateMockContacts(this.accounts, seed + 1);
		this.store.seedDemoData(this.accounts, this.contacts);
	}

	/** Test/demo hook: force a specific (periodId, lineItemCode) pair to fail on next save. */
	setFailingPairs(pairs: { periodId: string; lineItemCode: string }[]): void {
		this.failingPeriodLineItemPairs = new Set(pairs.map((p) => `${p.periodId}:${p.lineItemCode}`));
	}

	async listSpreadsForSubject(subject: SubjectRef): Promise<SpreadSummary[]> {
		await delay(SIMULATED_LATENCY_MS);
		return this.store.listSpreadsForSubject(subject.objectApiName, subject.recordId);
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
}
