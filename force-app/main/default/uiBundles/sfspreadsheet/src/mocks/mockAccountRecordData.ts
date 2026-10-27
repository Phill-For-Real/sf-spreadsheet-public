import type { FieldMetadata, LoadedRecord } from "../types/record";

/**
 * Deterministic pseudo-random generator (mulberry32), copied rather than
 * imported, matching this codebase's established per-mock-file convention
 * (see mockFinancialData.ts/mockOpportunityData.ts for the same pattern).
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

const COMPANY_WORDS = ["Global", "Summit", "Atlas", "Pioneer", "Vertex", "Horizon", "Northwind", "Cascade", "Meridian", "Granite", "Beacon", "Lighthouse", "Harbor", "Crestline", "Ironwood"];
const COMPANY_SUFFIXES = ["Inc.", "Corp.", "Group", "Holdings", "Partners", "Systems", "Solutions"];
const INDUSTRIES = ["Technology", "Banking", "Insurance", "Healthcare", "Retail", "Manufacturing", "Energy", "Telecommunications"];
const ACCOUNT_TYPES = ["Prospect", "Customer - Direct", "Customer - Channel", "Channel Partner / Reseller", "Other"];
export const ACCOUNT_OWNERS = [
	{ id: "005MOCK000000001AAA", name: "Alex Rivera" },
	{ id: "005MOCK000000002AAA", name: "Jordan Lee" },
	{ id: "005MOCK000000003AAA", name: "Priya Shah" },
	{ id: "005MOCK000000004AAA", name: "Sam Okafor" },
	{ id: "005MOCK000000005AAA", name: "Taylor Kim" },
	{ id: "005MOCK000000006AAA", name: "Morgan Diaz" },
];

/**
 * `MockAccountRecord` is deliberately a separate, parallel type from
 * `mockDataGenerator.ts`'s own `MockAccount` (used by financial spreading) —
 * this one carries `ownerId` (a real mock User ID, needed for ownership
 * reassignment in Bulk Record Ownership Manager) rather than just a display
 * `ownerName`. Kept as its own file/type rather than extending the shared
 * one, so financial spreading's existing usage is never put at risk.
 */
export interface MockAccountRecord {
	id: string;
	name: string;
	industry: string;
	type: string;
	phone: string;
	website: string;
	ownerId: string;
	ownerName: string;
	lastModifiedDate: string;
}

export function generateMockAccountRecords(count: number, seed = 42, now: number = Date.now()): MockAccountRecord[] {
	const rand = mulberry32(seed);
	const accounts: MockAccountRecord[] = [];
	for (let i = 1; i <= count; i++) {
		const name = `${pick(rand, COMPANY_WORDS)} ${pick(rand, COMPANY_SUFFIXES)} ${i}`;
		const owner = pick(rand, ACCOUNT_OWNERS);
		accounts.push({
			id: mockId("001MOCK", i),
			name,
			industry: pick(rand, INDUSTRIES),
			type: pick(rand, ACCOUNT_TYPES),
			phone: `+1-555-${pad(Math.floor(rand() * 900) + 100, 3)}-${pad(Math.floor(rand() * 9000) + 1000, 4)}`,
			website: `https://www.${name.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com`,
			ownerId: owner.id,
			ownerName: owner.name,
			lastModifiedDate: new Date(now - Math.floor(rand() * 30) * 86_400_000).toISOString(),
		});
	}
	return accounts;
}

export function accountRecordToLoadedRecord(account: MockAccountRecord): LoadedRecord {
	return {
		key: { objectApiName: "Account", recordId: account.id },
		lastModifiedDate: account.lastModifiedDate,
		fields: {
			Name: { value: account.name, displayValue: account.name },
			Industry: { value: account.industry, displayValue: account.industry },
			Type: { value: account.type, displayValue: account.type },
			Phone: { value: account.phone, displayValue: account.phone },
			Website: { value: account.website, displayValue: account.website },
			OwnerId: { value: account.ownerId, displayValue: account.ownerName },
			"Owner.Name": { value: account.ownerName, displayValue: account.ownerName },
			LastModifiedDate: { value: account.lastModifiedDate, displayValue: account.lastModifiedDate },
		},
	};
}

export const ACCOUNT_RECORD_FIELD_METADATA: FieldMetadata[] = [
	{ objectApiName: "Account", fieldApiName: "Name", label: "Account Name", dataType: "string", updateable: true, calculated: false, required: true },
	{ objectApiName: "Account", fieldApiName: "Industry", label: "Industry", dataType: "picklist", updateable: true, calculated: false, required: false, picklistValues: INDUSTRIES.map((value) => ({ value, label: value, active: true, defaultValue: false })) },
	{ objectApiName: "Account", fieldApiName: "Type", label: "Type", dataType: "picklist", updateable: true, calculated: false, required: false, picklistValues: ACCOUNT_TYPES.map((value) => ({ value, label: value, active: true, defaultValue: false })) },
	{ objectApiName: "Account", fieldApiName: "Phone", label: "Phone", dataType: "string", updateable: true, calculated: false, required: false },
	{ objectApiName: "Account", fieldApiName: "Website", label: "Website", dataType: "string", updateable: true, calculated: false, required: false },
	{ objectApiName: "Account", fieldApiName: "OwnerId", label: "Owner", dataType: "reference", updateable: true, calculated: false, required: true, referenceToObject: "User" },
	{ objectApiName: "Account", fieldApiName: "Owner.Name", label: "Owner Name", dataType: "string", updateable: false, calculated: false, required: false },
	{ objectApiName: "Account", fieldApiName: "LastModifiedDate", label: "Last Modified", dataType: "datetime", updateable: false, calculated: true, required: false },
];
