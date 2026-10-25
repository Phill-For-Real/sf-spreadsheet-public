import type { AssumptionsInput, FinancialAssumptions, Period, PeriodType, Scenario, SpreadStatus, SpreadSummary, LinkedAsset } from "../types/financialSpread";
import type { MockAccount, MockAsset } from "./mockDataGenerator";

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

const LOCATION_NAMES = [
	"Downtown Plaza",
	"Westside Commerce Park",
	"Tech Hub North",
	"Riverfront Mixed-Use",
	"Gateway Office Tower",
	"Sunset Medical Center",
	"University Village",
	"Central Station Complex",
];

export interface MockContact {
	id: string;
	firstName: string;
	lastName: string;
	accountId: string;
}

export interface MockLocation {
	id: string;
	name: string;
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

/** Generates mock Locations (CRE properties) for demonstrating Location-subject spreads. */
export function generateMockLocations(count = 8): MockLocation[] {
	return Array.from({ length: count }, (_, i) => ({
		id: mockId("001LOCMOCK", i + 1),
		name: LOCATION_NAMES[i % LOCATION_NAMES.length],
	}));
}

interface MockSpreadRecord extends SpreadSummary {
	id: string;
	/** Timestamp (ms) of the spread's own creation or its most recent period/value/consolidation activity — mirrors Financial_Spread__c's LastModifiedDate, used to sort the "Recent spreads" list. */
	lastModifiedAt: number;
	/** Primary_Asset__c lookup reference (optional, only for ABL NOLV Waterfall spreads). */
	primaryAssetId?: string;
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
	/** Mock Asset records for ABL NOLV Waterfall linking. */
	assets: MockAsset[] = [];

	private nextSpreadSeq = 1;
	private nextPeriodSeq = 1;
	private nextLineValueSeq = 1;
	private nextAssumptionSeq = 1;

	seedDemoData(accounts: MockAccount[], contacts: MockContact[], assets?: MockAsset[]): void {
		const demoAccount = accounts[0];
		const demoContact = contacts[0];
		if (assets) {
			this.assets = assets;
		}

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

			// Create a demo LBO waterfall spread for the same Account
			const lboSpread = this.createSpread({ objectApiName: "Account", recordId: demoAccount.id }, {
				label: `${demoAccount.name} - LBO Waterfall (5-Year Hold)`,
				statementCategory: "Leveraged_Buyout",
			});
			const yr0 = this.createPeriod(lboSpread.id, { label: "Year 0", endDate: "2024-12-31", periodType: "Historical", sequence: 1 });
			const yr1 = this.createPeriod(lboSpread.id, { label: "Year 1", endDate: "2025-12-31", periodType: "Projected", sequence: 2 });
			const yr2 = this.createPeriod(lboSpread.id, { label: "Year 2", endDate: "2026-12-31", periodType: "Projected", sequence: 3 });
			const yr5 = this.createPeriod(lboSpread.id, { label: "Year 5", endDate: "2029-12-31", periodType: "Projected", sequence: 4 });

			// LBO Cash Flow: Initialize with baseline EBITDA
			this.setLineValue(yr0.periodId, "EBITDA", 2_500_000);
			this.setLineValue(yr1.periodId, "EBITDA", 2_700_000);
			this.setLineValue(yr2.periodId, "EBITDA", 2_900_000);
			this.setLineValue(yr5.periodId, "EBITDA", 3_600_000);

			// Deductions: CapEx, NWC, Taxes
			this.setLineValue(yr0.periodId, "LESS_CAPEX", 300_000);
			this.setLineValue(yr1.periodId, "LESS_CAPEX", 320_000);
			this.setLineValue(yr2.periodId, "LESS_CAPEX", 340_000);
			this.setLineValue(yr5.periodId, "LESS_CAPEX", 420_000);

			this.setLineValue(yr0.periodId, "LESS_NWC", 150_000);
			this.setLineValue(yr1.periodId, "LESS_NWC", 160_000);
			this.setLineValue(yr2.periodId, "LESS_NWC", 170_000);
			this.setLineValue(yr5.periodId, "LESS_NWC", 210_000);

			this.setLineValue(yr0.periodId, "LESS_TAXES", 250_000);
			this.setLineValue(yr1.periodId, "LESS_TAXES", 270_000);
			this.setLineValue(yr2.periodId, "LESS_TAXES", 290_000);
			this.setLineValue(yr5.periodId, "LESS_TAXES", 360_000);

			// Debt Schedule: Initialize with debt tranches (Year 0)
			// Revolver
			this.setLineValue(yr0.periodId, "REVOLVER_BEG_BAL", 250_000);
			this.setLineValue(yr0.periodId, "REVOLVER_DRAW_PAYDOWN", 0);
			this.setLineValue(yr0.periodId, "REVOLVER_INTEREST", 12_500); // 5% on $250k

			this.setLineValue(yr1.periodId, "REVOLVER_BEG_BAL", 250_000);
			this.setLineValue(yr1.periodId, "REVOLVER_DRAW_PAYDOWN", -50_000); // Partial paydown
			this.setLineValue(yr1.periodId, "REVOLVER_INTEREST", 10_000); // Lower rate

			// TLA
			this.setLineValue(yr0.periodId, "TLA_BEG_BAL", 5_000_000);
			this.setLineValue(yr0.periodId, "TLA_MANDATORY_AMORT", 250_000); // 5% amort
			this.setLineValue(yr0.periodId, "TLA_SWEEP_PAYDOWN", 100_000);
			this.setLineValue(yr0.periodId, "TLA_INTEREST", 250_000); // 5% on $5M

			this.setLineValue(yr1.periodId, "TLA_BEG_BAL", 4_650_000); // After Year 0 payments
			this.setLineValue(yr1.periodId, "TLA_MANDATORY_AMORT", 232_500); // 5% amort
			this.setLineValue(yr1.periodId, "TLA_SWEEP_PAYDOWN", 120_000);
			this.setLineValue(yr1.periodId, "TLA_INTEREST", 232_500); // 5% on $4.65M

			this.setLineValue(yr5.periodId, "TLA_BEG_BAL", 3_500_000);
			this.setLineValue(yr5.periodId, "TLA_MANDATORY_AMORT", 175_000); // 5% amort
			this.setLineValue(yr5.periodId, "TLA_SWEEP_PAYDOWN", 200_000);
			this.setLineValue(yr5.periodId, "TLA_INTEREST", 175_000);

			// TLB
			this.setLineValue(yr0.periodId, "TLB_BEG_BAL", 2_500_000);
			this.setLineValue(yr0.periodId, "TLB_MANDATORY_AMORT", 25_000); // 1% amort
			this.setLineValue(yr0.periodId, "TLB_SWEEP_PAYDOWN", 50_000);
			this.setLineValue(yr0.periodId, "TLB_INTEREST", 150_000); // 6% on $2.5M

			this.setLineValue(yr1.periodId, "TLB_BEG_BAL", 2_425_000);
			this.setLineValue(yr1.periodId, "TLB_MANDATORY_AMORT", 24_250); // 1% amort
			this.setLineValue(yr1.periodId, "TLB_SWEEP_PAYDOWN", 60_000);
			this.setLineValue(yr1.periodId, "TLB_INTEREST", 145_500);

			this.setLineValue(yr5.periodId, "TLB_BEG_BAL", 2_000_000);
			this.setLineValue(yr5.periodId, "TLB_MANDATORY_AMORT", 20_000);
			this.setLineValue(yr5.periodId, "TLB_SWEEP_PAYDOWN", 100_000);
			this.setLineValue(yr5.periodId, "TLB_INTEREST", 120_000);

			// Mezzanine
			this.setLineValue(yr0.periodId, "MEZZ_BEG_BAL", 1_500_000);
			this.setLineValue(yr0.periodId, "MEZZ_PIK_INTEREST", 120_000); // 8% PIK
			this.setLineValue(yr0.periodId, "MEZZ_CASH_PAYDOWN", 0);

			this.setLineValue(yr1.periodId, "MEZZ_BEG_BAL", 1_620_000); // After PIK capitalization
			this.setLineValue(yr1.periodId, "MEZZ_PIK_INTEREST", 129_600); // 8% PIK
			this.setLineValue(yr1.periodId, "MEZZ_CASH_PAYDOWN", 0);

			this.setLineValue(yr5.periodId, "MEZZ_BEG_BAL", 2_200_000);
			this.setLineValue(yr5.periodId, "MEZZ_PIK_INTEREST", 0); // No more PIK at exit
			this.setLineValue(yr5.periodId, "MEZZ_CASH_PAYDOWN", 2_200_000); // Full payoff at exit

			// Returns Waterfall: Exit metrics (Year 5)
			this.setLineValue(yr5.periodId, "EXIT_EBITDA", 3_600_000);
			this.setLineValue(yr5.periodId, "EXIT_MULTIPLE", 10.5); // 10.5x exit multiple
			this.setLineValue(yr5.periodId, "PLUS_CASH", 800_000);
			this.setLineValue(yr5.periodId, "ENTRY_EQUITY", 1_500_000); // Initial sponsor equity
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

		// Create a demo Location (CRE property) spread for NOI analysis
		const demoLocations = generateMockLocations(8);
		if (demoLocations.length > 0) {
			const demoLocation = demoLocations[0];
			const creSpread = this.createSpread({ objectApiName: "Location", recordId: demoLocation.id }, {
				label: `${demoLocation.name} - CRE Rent Roll & NOI`,
				statementCategory: "CRE_NOI",
			});
			const fy24 = this.createPeriod(creSpread.id, { label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1 });
			const fy25 = this.createPeriod(creSpread.id, { label: "FY2025", endDate: "2025-12-31", periodType: "Projected", sequence: 2 });

			// NOI statement: Gross Potential Rent and income
			this.setLineValue(fy24.periodId, "REV_GPR", 2_400_000);
			this.setLineValue(fy24.periodId, "REV_REIMB", 180_000);
			this.setLineValue(fy24.periodId, "REV_OTHER", 60_000);
			this.setLineValue(fy24.periodId, "VAC_CREDIT", 120_000);
			this.setLineValue(fy24.periodId, "CONCESS", 30_000);
			// Operating expenses
			this.setLineValue(fy24.periodId, "EXP_TAX", 240_000);
			this.setLineValue(fy24.periodId, "EXP_INS", 85_000);
			this.setLineValue(fy24.periodId, "EXP_UTIL", 120_000);
			this.setLineValue(fy24.periodId, "EXP_MAINT", 180_000);
			this.setLineValue(fy24.periodId, "EXP_MGMT", 200_000);
			this.setLineValue(fy24.periodId, "EXP_GA", 45_000);
			// Capital costs
			this.setLineValue(fy24.periodId, "CAP_REPLACE", 50_000);
			this.setLineValue(fy24.periodId, "CAP_TI", 30_000);
			this.setLineValue(fy24.periodId, "CAP_LC", 10_000);
			this.setLineValue(fy24.periodId, "CAP_EX", 20_000);

			// FY25 projections
			this.setLineValue(fy25.periodId, "REV_GPR", 2_520_000);
			this.setLineValue(fy25.periodId, "REV_REIMB", 189_000);
			this.setLineValue(fy25.periodId, "REV_OTHER", 66_000);
			this.setLineValue(fy25.periodId, "VAC_CREDIT", 110_000);
			this.setLineValue(fy25.periodId, "CONCESS", 25_000);
			this.setLineValue(fy25.periodId, "EXP_TAX", 250_000);
			this.setLineValue(fy25.periodId, "EXP_INS", 88_000);
			this.setLineValue(fy25.periodId, "EXP_UTIL", 125_000);
			this.setLineValue(fy25.periodId, "EXP_MAINT", 190_000);
			this.setLineValue(fy25.periodId, "EXP_MGMT", 210_000);
			this.setLineValue(fy25.periodId, "EXP_GA", 48_000);
			this.setLineValue(fy25.periodId, "CAP_REPLACE", 55_000);
			this.setLineValue(fy25.periodId, "CAP_TI", 35_000);
			this.setLineValue(fy25.periodId, "CAP_LC", 12_000);
			this.setLineValue(fy25.periodId, "CAP_EX", 25_000);
		}

		// Create a demo ABL NOLV Waterfall spread with linked asset
		if (demoAccount && this.assets.length > 0) {
			const ablSpread = this.createSpread({ objectApiName: "Account", recordId: demoAccount.id }, {
				label: `${demoAccount.name} - ABL NOLV Waterfall (Inventory)`,
				statementCategory: "Asset_Based_Lending",
			});
			// Link the first mock asset
			const asset = this.spreads.find((s) => s.id === ablSpread.id);
			if (asset) {
				asset.primaryAssetId = this.assets[0].id;
			}
			const period = this.createPeriod(ablSpread.id, { label: "Current", endDate: new Date().toISOString().slice(0, 10), periodType: "Interim", sequence: 1 });
			// Initialize some ABL NOLV Waterfall line items
			this.setLineValue(period.periodId, "INV_RAW", 500_000);
			this.setLineValue(period.periodId, "OLV_RAW_PCT", 50);
			this.setLineValue(period.periodId, "NOLV_RAW_PCT", 45);
			this.setLineValue(period.periodId, "INV_WIP", 300_000);
			this.setLineValue(period.periodId, "OLV_WIP_PCT", 40);
			this.setLineValue(period.periodId, "NOLV_WIP_PCT", 35);
			this.setLineValue(period.periodId, "INV_FG", 750_000);
			this.setLineValue(period.periodId, "OLV_FG_PCT", 65);
			this.setLineValue(period.periodId, "NOLV_FG_PCT", 60);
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

	createPeriod(spreadId: string, input: { label: string; endDate: string; periodType: PeriodType; sequence: number; scenario?: Scenario }): MockPeriodRecord {
		const periodId = mockId("a1ZMOCK", this.nextPeriodSeq++);
		const period: MockPeriodRecord = {
			periodId,
			spreadId,
			label: input.label,
			endDate: input.endDate,
			periodType: input.periodType,
			sequence: input.sequence,
			scenario: input.scenario ?? "Base",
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
		const periodTemplateByKey = new Map<string, { label: string; endDate: string; periodType: PeriodType; sequence: number; scenario?: Scenario }>();

		for (const period of childPeriods) {
			const key = periodKey(period.label, period.endDate);
			periodKeyByChildPeriodId.set(period.periodId, key);
			if (!periodTemplateByKey.has(key)) {
				periodTemplateByKey.set(key, { label: period.label, endDate: period.endDate, periodType: period.periodType, sequence: period.sequence, scenario: period.scenario });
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

	getLinkedAsset(spreadId: string): LinkedAsset | undefined {
		const spread = this.getSpread(spreadId);
		if (!spread || !spread.primaryAssetId) return undefined;
		const asset = this.assets.find((a) => a.id === spread.primaryAssetId);
		if (!asset) return undefined;
		return {
			assetId: asset.id,
			name: asset.name,
			description: asset.description || null,
			fields: {
				Status: asset.status || null,
			},
		};
	}
}
