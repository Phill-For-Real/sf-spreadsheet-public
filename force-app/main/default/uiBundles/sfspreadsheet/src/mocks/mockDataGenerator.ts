import type { LoadedRecord } from "../types/record";

/**
 * Deterministic pseudo-random generator (mulberry32) so mock datasets — and
 * therefore automated tests that depend on them — are reproducible across
 * runs instead of using Math.random().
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

const INDUSTRIES = [
	"Technology",
	"Banking",
	"Insurance",
	"Healthcare",
	"Retail",
	"Manufacturing",
	"Energy",
	"Telecommunications",
];
const ACCOUNT_TYPES = [
	"Prospect",
	"Customer - Direct",
	"Customer - Channel",
	"Channel Partner / Reseller",
	"Other",
];
const STAGES = [
	"Prospecting",
	"Qualification",
	"Needs Analysis",
	"Value Proposition",
	"Id. Decision Makers",
	"Perception Analysis",
	"Proposal/Price Quote",
	"Negotiation/Review",
	"Closed Won",
	"Closed Lost",
];
const OWNERS = ["Alex Rivera", "Jordan Lee", "Priya Shah", "Sam Okafor", "Taylor Kim", "Morgan Diaz"];
const COMPANY_WORDS = [
	"Global",
	"Summit",
	"Atlas",
	"Pioneer",
	"Vertex",
	"Horizon",
	"Northwind",
	"Cascade",
	"Meridian",
	"Granite",
	"Beacon",
	"Lighthouse",
	"Harbor",
	"Crestline",
	"Ironwood",
];
const COMPANY_SUFFIXES = ["Inc.", "Corp.", "Group", "Holdings", "Partners", "Systems", "Solutions"];

function pad(num: number, size: number): string {
	return String(num).padStart(size, "0");
}

/** Builds a Salesforce-shaped 18-char mock ID so IDs look realistic without colliding with real org IDs. */
function mockId(prefix: string, index: number): string {
	return `${prefix}${pad(index, 12)}AAA`;
}

function pick<T>(rand: () => number, arr: T[]): T {
	return arr[Math.floor(rand() * arr.length)];
}

function isoDateDaysFromNow(rand: () => number, minDays: number, maxDays: number, now: number): string {
	const days = minDays + Math.floor(rand() * (maxDays - minDays));
	const date = new Date(now);
	date.setDate(date.getDate() + days);
	return date.toISOString().slice(0, 10);
}

export interface MockAccount {
	id: string;
	name: string;
	industry: string;
	type: string;
	phone: string;
	website: string;
	ownerName: string;
	lastModifiedDate: string;
}

export interface MockOpportunity {
	id: string;
	name: string;
	accountId: string;
	accountName: string;
	stageName: string;
	amount: number;
	closeDate: string;
	probability: number;
	nextStep: string;
	ownerName: string;
	lastModifiedDate: string;
}

export function generateMockAccounts(count: number, seed = 42, now: number = Date.now()): MockAccount[] {
	const rand = mulberry32(seed);
	const accounts: MockAccount[] = [];
	for (let i = 1; i <= count; i++) {
		const name = `${pick(rand, COMPANY_WORDS)} ${pick(rand, COMPANY_SUFFIXES)} ${i}`;
		accounts.push({
			id: mockId("001MOCK", i),
			name,
			industry: pick(rand, INDUSTRIES),
			type: pick(rand, ACCOUNT_TYPES),
			phone: `+1-555-${pad(Math.floor(rand() * 900) + 100, 3)}-${pad(Math.floor(rand() * 9000) + 1000, 4)}`,
			website: `https://www.${name.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com`,
			ownerName: pick(rand, OWNERS),
			lastModifiedDate: new Date(now - Math.floor(rand() * 30) * 86_400_000).toISOString(),
		});
	}
	return accounts;
}

export function generateMockOpportunities(
	count: number,
	accounts: MockAccount[],
	seed = 1337,
	now: number = Date.now(),
): MockOpportunity[] {
	const rand = mulberry32(seed);
	const opportunities: MockOpportunity[] = [];
	for (let i = 1; i <= count; i++) {
		const account = accounts[Math.floor(rand() * accounts.length)];
		const stage = pick(rand, STAGES);
		const isClosed = stage === "Closed Won" || stage === "Closed Lost";
		opportunities.push({
			id: mockId("006MOCK", i),
			name: `${account.name} - ${pick(rand, ["Renewal", "Expansion", "New Business", "Upgrade", "Services"])}`,
			accountId: account.id,
			accountName: account.name,
			stageName: stage,
			amount: Math.round((5_000 + rand() * 495_000) / 100) * 100,
			closeDate: isoDateDaysFromNow(rand, -60, 180, now),
			probability: stage === "Closed Won" ? 100 : stage === "Closed Lost" ? 0 : Math.floor(rand() * 90) + 5,
			nextStep: isClosed ? "" : pick(rand, [
				"Schedule demo",
				"Send proposal",
				"Follow up call",
				"Legal review",
				"Confirm budget",
				"Executive sign-off",
			]),
			ownerName: pick(rand, OWNERS),
			lastModifiedDate: new Date(now - Math.floor(rand() * 30) * 86_400_000).toISOString(),
		});
	}
	return opportunities;
}

export function accountToLoadedRecord(account: MockAccount): LoadedRecord {
	return {
		key: { objectApiName: "Account", recordId: account.id },
		lastModifiedDate: account.lastModifiedDate,
		fields: {
			Name: { value: account.name, displayValue: account.name },
			Industry: { value: account.industry, displayValue: account.industry },
			Type: { value: account.type, displayValue: account.type },
			Phone: { value: account.phone, displayValue: account.phone },
			Website: { value: account.website, displayValue: account.website },
			"Owner.Name": { value: account.ownerName, displayValue: account.ownerName },
			LastModifiedDate: {
				value: account.lastModifiedDate,
				displayValue: new Date(account.lastModifiedDate).toLocaleString(),
			},
		},
	};
}

export function opportunityToLoadedRecord(opp: MockOpportunity): LoadedRecord {
	return {
		key: { objectApiName: "Opportunity", recordId: opp.id },
		lastModifiedDate: opp.lastModifiedDate,
		fields: {
			Name: { value: opp.name, displayValue: opp.name },
			"Account.Name": { value: opp.accountName, displayValue: opp.accountName },
			StageName: { value: opp.stageName, displayValue: opp.stageName },
			Amount: {
				value: opp.amount,
				displayValue: opp.amount.toLocaleString(undefined, { style: "currency", currency: "USD" }),
			},
			CloseDate: { value: opp.closeDate, displayValue: new Date(opp.closeDate).toLocaleDateString() },
			Probability: { value: opp.probability, displayValue: `${opp.probability}%` },
			NextStep: { value: opp.nextStep, displayValue: opp.nextStep },
			"Owner.Name": { value: opp.ownerName, displayValue: opp.ownerName },
			LastModifiedDate: {
				value: opp.lastModifiedDate,
				displayValue: new Date(opp.lastModifiedDate).toLocaleString(),
			},
		},
	};
}
