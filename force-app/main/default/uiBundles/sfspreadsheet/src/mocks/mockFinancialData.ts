import type { AssumptionsInput, FinancialAssumptions, Period, PeriodType, SpreadStatus, SpreadSummary } from "../types/financialSpread";
import type { MockAccount } from "./mockDataGenerator";

/**
 * Deterministic pseudo-random generator (mulberry32), copied from
 * mockDataGenerator.ts rather than imported, so this file has no coupling
 * to the Opportunity/Account mock generator beyond the MockAccount type it
 * links guarantor Contacts to.
 */
function mulberry32(seed: number): () => number {
	let a = seed;
	return function () {
		a |= 0;
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function pad(num: number, size: number): string {
	return String(num).padStart(size, "0");
}

function mockId(prefix: string, index: number): string {
	return `${prefix}${pad(index, 12)}AAA`;
}

const FIRST_NAMES = ["James", "Maria", "Robert", "Linda", "David", "Susan", "Michael", "Karen"];
const LAST_NAMES = ["Nguyen", "Garcia", "Patel", "Kim", "O'Brien", "Rossi", "Schmidt", "Dubois"];

export interface MockContact {
	id: string;
	firstName: string;
	lastName: string;
	accountId: string;
}

/** Generates one guarantor Contact per Account, so every mock Account has a linked individual to spread a Personal Financial Statement for. */
export function generateMockContacts(accounts: MockAccount[], seed = 7): MockContact[] {
	const rand = mulberry32(seed);
	return accounts.map((account, i) => ({
		id: mockId("003MOCK", i + 1),
		firstName: FIRST_NAMES[Math.floor(rand() * FIRST_NAMES.length)],
		lastName: LAST_NAMES[Math.floor(rand() * LAST_NAMES.length)],
		accountId: account.id,
	}));
}

interface MockSpreadRecord extends SpreadSummary {
	id: string;
	/** Timestamp (ms) of the spread's own creation or its most recent period/value/consolidation activity — mirrors Financial_Spread__c's LastModifiedDate, used to sort the "Recent spreads" list. */
	lastModifiedAt: number;
}

type MockPeriodRecord = Period;

export interface MockLineValueRecord {
	id: string;
	periodId: string;
	lineItemCode: string;
	value: number | null;
}

/**
 * In-memory store for financial spreading mock data, mirroring the
 * create-as-you-go nature of the real Salesforce objects (spreads/periods/
 * values don't pre-exist — a user creates them through the UI). Seeded with
 * one demo spread per mock Account/Contact so mock mode has something to
 * look at immediately, matching the "mock mode supports all major
 * operations" requirement without requiring the user to build up data from
 * nothing first.
 */
export class MockFinancialDataStore {
	spreads: MockSpreadRecord[] = [];
	periods: MockPeriodRecord[] = [];
	lineValues: MockLineValueRecord[] = [];
	/** One Financial_Assumption__c-equivalent per spread, in-memory only — mirrors the real object's one-record-per-spread shape (see types/financialSpread.ts's FinancialAssumptions doc comment). */
	assumptions: FinancialAssumptions[] = [];

	private nextSpreadSeq = 1;
	private nextPeriodSeq = 1;
	private nextLineValueSeq = 1;
	private nextAssumptionSeq = 1;

	seedDemoData(accounts: MockAccount[], contacts: MockContact[]): void {
		const demoAccount = accounts[0];
		const demoContact = contacts[0];

		if (demoAccount) {
			const spread = this.createSpread({ objectApiName: "Account", recordId: demoAccount.id }, {
				label: `${demoAccount.name} - FY23-FY24 Business Spread`,
				statementCategory: "Business",
			});
			const fy23 = this.createPeriod(spread.id, { label: "FY2023", endDate: "2023-12-31", periodType: "Historical", sequence: 1 });
			const fy24 = this.createPeriod(spread.id, { label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 2 });
			this.setLineValue(fy23.periodId, "NET_REVENUE", 1_250_000);
			this.setLineValue(fy23.periodId, "COGS", 700_000);
			this.setLineValue(fy23.periodId, "OPEX", 320_000);
			this.setLineValue(fy23.periodId, "DandA", 45_000);
			this.setLineValue(fy24.periodId, "NET_REVENUE", 1_480_000);
			this.setLineValue(fy24.periodId, "COGS", 810_000);
			this.setLineValue(fy24.periodId, "OPEX", 365_000);
			this.setLineValue(fy24.periodId, "DandA", 52_000);
		}

		if (demoContact) {
			const spread = this.createSpread({ objectApiName: "Contact", recordId: demoContact.id }, {
				label: `${demoContact.firstName} ${demoContact.lastName} - Guarantor PFS`,
				statementCategory: "Guarantor",
			});
			const current = this.createPeriod(spread.id, { label: "Current", endDate: new Date().toISOString().slice(0, 10), periodType: "Interim", sequence: 1 });
			this.setLineValue(current.periodId, "PFS_CASH", 85_000);
			this.setLineValue(current.periodId, "PFS_REAL_ESTATE", 450_000);
			this.setLineValue(current.periodId, "PFS_INVESTMENTS", 120_000);
			this.setLineValue(current.periodId, "PFS_MORTGAGES", 280_000);
			this.setLineValue(current.periodId, "PFS_OTHER_LIAB", 15_000);
		}
	}

	listSpreadsForSubject(objectApiName: string, recordId: string): MockSpreadRecord[] {
		return this.spreads.filter((s) => s.subject.objectApiName === objectApiName && s.subject.recordId === recordId);
	}

	getSpread(spreadId: string): MockSpreadRecord | undefined {
		return this.spreads.find((s) => s.id === spreadId);
	}

	createSpread(
		subject: { objectApiName: string; recordId: string },
		input: { label: string; statementCategory: string; relatedOpportunityId?: string },
	): MockSpreadRecord {
		const id = mockId("a0ZMOCK", this.nextSpreadSeq++);
		const spread: MockSpreadRecord = {
			id,
			spreadId: id,
			subject,
			relatedOpportunityId: input.relatedOpportunityId,
			statementCategory: input.statementCategory,
			status: "Draft" as SpreadStatus,
			label: input.label,
			isConsolidated: false,
			lastModifiedAt: Date.now(),
		};
		this.spreads.push(spread);
		return spread;
	}

	/** Lists the most recently modified spreads across every subject, sorted descending — mock-mode counterpart to the real LastModifiedDate-ordered GraphQL query. */
	listRecentSpreads(limit: number): MockSpreadRecord[] {
		return [...this.spreads].sort((a, b) => b.lastModifiedAt - a.lastModifiedAt).slice(0, limit);
	}

	private touchSpread(spreadId: string): void {
		const spread = this.getSpread(spreadId);
		if (spread) spread.lastModifiedAt = Date.now();
	}

	createPeriod(spreadId: string, input: { label: string; endDate: string; periodType: PeriodType; sequence: number }): MockPeriodRecord {
		const periodId = mockId("a1ZMOCK", this.nextPeriodSeq++);
		const period: MockPeriodRecord = {
			periodId,
			spreadId,
			label: input.label,
			endDate: input.endDate,
			periodType: input.periodType,
			sequence: input.sequence,
		};
		this.periods.push(period);
		this.touchSpread(spreadId);
		return period;
	}

	getPeriodsForSpread(spreadId: string): MockPeriodRecord[] {
		return this.periods.filter((p) => p.spreadId === spreadId).sort((a, b) => a.sequence - b.sequence);
	}

	/** Removes a period and every line value under it — mirrors Financial_Period__c's real master-detail cascade delete to Financial_Line_Value__c. */
	deletePeriod(periodId: string): void {
		this.periods = this.periods.filter((p) => p.periodId !== periodId);
		this.lineValues = this.lineValues.filter((v) => v.periodId !== periodId);
	}

	getLineValuesForPeriods(periodIds: string[]): MockLineValueRecord[] {
		const idSet = new Set(periodIds);
		return this.lineValues.filter((v) => idSet.has(v.periodId));
	}

	private setLineValue(periodId: string, lineItemCode: string, value: number): void {
		const id = mockId("a2ZMOCK", this.nextLineValueSeq++);
		this.lineValues.push({ id, periodId, lineItemCode, value });
	}

	/** Creates or updates a Financial_Line_Value__c-equivalent for one (period, code) pair, returning the resulting record ID. Mirrors the real repository's create-vs-update branching driven by an existing ID. */
	upsertLineValue(periodId: string, lineItemCode: string, value: number | null, existingId?: string): string {
		const period = this.periods.find((p) => p.periodId === periodId);
		if (period) this.touchSpread(period.spreadId);

		if (existingId) {
			const existing = this.lineValues.find((v) => v.id === existingId);
			if (existing) {
				existing.value = value;
				return existing.id;
			}
		}
		const id = mockId("a2ZMOCK", this.nextLineValueSeq++);
		this.lineValues.push({ id, periodId, lineItemCode, value });
		return id;
	}

	/** Returns the spread's single assumptions record, or undefined if nothing has been entered yet. */
	getAssumptionsForSpread(spreadId: string): FinancialAssumptions | undefined {
		return this.assumptions.find((a) => a.spreadId === spreadId);
	}

	/** Creates or updates the spread's single Financial_Assumption__c-equivalent, mirroring the real repository's create-vs-update branching driven by an existing ID. */
	upsertAssumptions(spreadId: string, input: AssumptionsInput, existingAssumptionId?: string): FinancialAssumptions {
		if (existingAssumptionId) {
			const existing = this.assumptions.find((a) => a.assumptionId === existingAssumptionId);
			if (existing) {
				existing.revenueGrowthPercent = input.revenueGrowthPercent;
				existing.cogsPercentOfRevenue = input.cogsPercentOfRevenue;
				existing.opexGrowthPercent = input.opexGrowthPercent;
				return existing;
			}
		}
		const assumptionId = mockId("a3ZMOCK", this.nextAssumptionSeq++);
		const record: FinancialAssumptions = {
			assumptionId,
			spreadId,
			revenueGrowthPercent: input.revenueGrowthPercent,
			cogsPercentOfRevenue: input.cogsPercentOfRevenue,
			opexGrowthPercent: input.opexGrowthPercent,
		};
		this.assumptions.push(record);
		return record;
	}

	/** Candidate spreads for the "Consolidate Child Accounts" picker: every other Business-category spread, optionally narrowed by a case-insensitive substring match on its label — same shape/intent as the real repository's listConsolidationCandidates (Financial_Spread__c where Statement_Category__c = 'Business'), kept purely local so mock mode needs no Apex. */
	listConsolidationCandidates(excludeSpreadId: string, searchTerm = ""): MockSpreadRecord[] {
		const needle = searchTerm.trim().toLowerCase();
		return this.spreads.filter(
			(s) =>
				s.id !== excludeSpreadId &&
				s.statementCategory === "Business" &&
				(needle === "" || s.label.toLowerCase().includes(needle)),
		);
	}

	/**
	 * Local, in-memory equivalent of SpreadConsolidationService.consolidate:
	 * groups each child's periods by (label, endDate), sums line values by
	 * (period match key, lineItemCode) across every child, then upserts one
	 * parent period + line value per group — reusing an existing parent
	 * period/value if a prior consolidation run already created one, so
	 * re-running is idempotent rather than duplicating data. Also marks the
	 * parent as consolidated and links every child's parentSpreadId, same as
	 * the Apex side. Kept as a direct line-by-line mirror of the Apex
	 * algorithm (see that class's header comment) so mock mode exercises the
	 * same aggregation semantics without needing an org.
	 */
	consolidateSpread(parentSpreadId: string, childSpreadIds: string[]): { periodsWritten: number; lineValuesWritten: number } {
		const periodKey = (label: string, endDate: string) => `${label}::${endDate}`;

		const childPeriods = this.periods.filter((p) => childSpreadIds.includes(p.spreadId));
		const periodKeyByChildPeriodId = new Map<string, string>();
		const periodTemplateByKey = new Map<string, { label: string; endDate: string; periodType: PeriodType; sequence: number }>();

		for (const period of childPeriods) {
			const key = periodKey(period.label, period.endDate);
			periodKeyByChildPeriodId.set(period.periodId, key);
			if (!periodTemplateByKey.has(key)) {
				periodTemplateByKey.set(key, { label: period.label, endDate: period.endDate, periodType: period.periodType, sequence: period.sequence });
			}
		}

		const sumByKeyAndCode = new Map<string, number>();
		const childLineValues = this.getLineValuesForPeriods(childPeriods.map((p) => p.periodId));
		for (const lineValue of childLineValues) {
			if (lineValue.value === null) continue;
			const key = periodKeyByChildPeriodId.get(lineValue.periodId);
			if (!key) continue;
			const aggregationKey = `${key}||${lineValue.lineItemCode}`;
			sumByKeyAndCode.set(aggregationKey, (sumByKeyAndCode.get(aggregationKey) ?? 0) + lineValue.value);
		}

		const existingParentPeriods = this.getPeriodsForSpread(parentSpreadId);
		const parentPeriodIdByKey = new Map<string, string>();
		for (const period of existingParentPeriods) {
			parentPeriodIdByKey.set(periodKey(period.label, period.endDate), period.periodId);
		}

		let periodsWritten = 0;
		for (const [key, template] of periodTemplateByKey.entries()) {
			if (parentPeriodIdByKey.has(key)) continue;
			const newPeriod = this.createPeriod(parentSpreadId, template);
			parentPeriodIdByKey.set(key, newPeriod.periodId);
			periodsWritten++;
		}

		const existingParentLineValues = this.getLineValuesForPeriods([...parentPeriodIdByKey.values()]);
		const parentLineValueIdByPeriodAndCode = new Map<string, string>();
		for (const lineValue of existingParentLineValues) {
			parentLineValueIdByPeriodAndCode.set(`${lineValue.periodId}||${lineValue.lineItemCode}`, lineValue.id);
		}

		let lineValuesWritten = 0;
		for (const [aggregationKey, total] of sumByKeyAndCode.entries()) {
			const [key, lineItemCode] = aggregationKey.split("||");
			const parentPeriodId = parentPeriodIdByKey.get(key);
			if (!parentPeriodId) continue;

			const existingId = parentLineValueIdByPeriodAndCode.get(`${parentPeriodId}||${lineItemCode}`);
			this.upsertLineValue(parentPeriodId, lineItemCode, total, existingId);
			lineValuesWritten++;
		}

		const parentSpread = this.getSpread(parentSpreadId);
		if (parentSpread) parentSpread.isConsolidated = true;
		for (const childId of childSpreadIds) {
			const childSpread = this.getSpread(childId);
			if (childSpread) childSpread.parentSpreadId = parentSpreadId;
		}

		return { periodsWritten, lineValuesWritten };
	}
}
