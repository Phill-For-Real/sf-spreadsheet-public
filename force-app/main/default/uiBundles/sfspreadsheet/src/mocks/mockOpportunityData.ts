import type { FieldMetadata } from "../types/record";
import type { LoadedRecord } from "../types/record";
import type { MockAccount } from "./mockDataGenerator";

/**
 * Deterministic pseudo-random generator (mulberry32), copied from
 * mockDataGenerator.ts rather than imported, matching that file's own
 * established convention of not sharing the PRNG across mock-data files.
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

function pick<T>(rand: () => number, arr: T[]): T {
	return arr[Math.floor(rand() * arr.length)];
}

export const OPPORTUNITY_STAGES = ["Qualification", "Discovery", "Proposal/Quote", "Negotiation", "Closed Won", "Closed Lost"];
const OPEN_STAGES = ["Qualification", "Discovery", "Proposal/Quote", "Negotiation"];
const STAGE_DEFAULT_PROBABILITY: Record<string, number> = {
	Qualification: 10,
	Discovery: 25,
	"Proposal/Quote": 50,
	Negotiation: 75,
	"Closed Won": 100,
	"Closed Lost": 0,
};
const DEAL_NOUNS = ["Platform Rollout", "Renewal", "Expansion", "Pilot Program", "Enterprise License", "Services Engagement", "Upgrade"];
const NEXT_STEPS = ["Schedule demo", "Send proposal", "Follow up on pricing", "Legal review", "Await signature", null, null];
const OWNERS = ["Alex Rivera", "Jordan Lee", "Priya Shah", "Sam Okafor", "Taylor Kim", "Morgan Diaz"];

export interface MockOpportunity {
	id: string;
	name: string;
	accountId: string;
	accountName: string;
	stageName: string;
	amount: number;
	closeDate: string;
	probability: number;
	nextStep: string | null;
	ownerName: string;
	lastModifiedDate: string;
}

/**
 * Generates Opportunities correlated to real mock Account IDs — mirrors
 * mockFinancialData.ts's `generateMockContacts(accounts, seed)` pattern of
 * always deriving child mock records from the parent's already-generated
 * IDs, never inventing disconnected ones.
 */
export function generateMockOpportunities(count: number, accounts: MockAccount[], seed = 43, now: number = Date.now()): MockOpportunity[] {
	const rand = mulberry32(seed);
	const opportunities: MockOpportunity[] = [];
	for (let i = 1; i <= count; i++) {
		const account = pick(rand, accounts);
		const stageName = pick(rand, OPPORTUNITY_STAGES);
		const isOpen = OPEN_STAGES.includes(stageName);
		const daysOffset = isOpen ? Math.floor(rand() * 90) - 20 : -Math.floor(rand() * 60);
		opportunities.push({
			id: mockId("006MOCK", i),
			name: `${account.name} - ${pick(rand, DEAL_NOUNS)}`,
			accountId: account.id,
			accountName: account.name,
			stageName,
			amount: Math.round((rand() * 480_000 + 20_000) / 1000) * 1000,
			closeDate: new Date(now + daysOffset * 86_400_000).toISOString().slice(0, 10),
			probability: STAGE_DEFAULT_PROBABILITY[stageName],
			nextStep: pick(rand, NEXT_STEPS),
			ownerName: pick(rand, OWNERS),
			lastModifiedDate: new Date(now - Math.floor(rand() * 30) * 86_400_000).toISOString(),
		});
	}
	return opportunities;
}

export function opportunityToLoadedRecord(opp: MockOpportunity): LoadedRecord {
	return {
		key: { objectApiName: "Opportunity", recordId: opp.id },
		lastModifiedDate: opp.lastModifiedDate,
		fields: {
			Name: { value: opp.name, displayValue: opp.name },
			"Account.Name": { value: opp.accountName, displayValue: opp.accountName },
			StageName: { value: opp.stageName, displayValue: opp.stageName },
			Amount: { value: opp.amount, displayValue: `$${opp.amount.toLocaleString()}` },
			CloseDate: { value: opp.closeDate, displayValue: opp.closeDate },
			Probability: { value: opp.probability, displayValue: `${opp.probability}%` },
			NextStep: { value: opp.nextStep, displayValue: opp.nextStep },
			"Owner.Name": { value: opp.ownerName, displayValue: opp.ownerName },
			LastModifiedDate: { value: opp.lastModifiedDate, displayValue: opp.lastModifiedDate },
		},
	};
}

export const OPPORTUNITY_FIELD_METADATA: FieldMetadata[] = [
	{ objectApiName: "Opportunity", fieldApiName: "Name", label: "Opportunity Name", dataType: "string", updateable: true, calculated: false, required: true },
	{ objectApiName: "Opportunity", fieldApiName: "Account.Name", label: "Account Name", dataType: "string", updateable: false, calculated: false, required: false },
	{
		objectApiName: "Opportunity",
		fieldApiName: "StageName",
		label: "Stage",
		dataType: "picklist",
		updateable: true,
		calculated: false,
		required: true,
		picklistValues: OPPORTUNITY_STAGES.map((value) => ({ value, label: value, active: true, defaultValue: false })),
	},
	{ objectApiName: "Opportunity", fieldApiName: "Amount", label: "Amount", dataType: "currency", updateable: true, calculated: false, required: false },
	{ objectApiName: "Opportunity", fieldApiName: "CloseDate", label: "Close Date", dataType: "date", updateable: true, calculated: false, required: true },
	{ objectApiName: "Opportunity", fieldApiName: "Probability", label: "Probability (%)", dataType: "percent", updateable: true, calculated: false, required: false },
	{ objectApiName: "Opportunity", fieldApiName: "NextStep", label: "Next Step", dataType: "string", updateable: true, calculated: false, required: false },
	{ objectApiName: "Opportunity", fieldApiName: "Owner.Name", label: "Opportunity Owner", dataType: "string", updateable: false, calculated: false, required: false },
	{ objectApiName: "Opportunity", fieldApiName: "LastModifiedDate", label: "Last Modified", dataType: "datetime", updateable: false, calculated: true, required: false },
];
