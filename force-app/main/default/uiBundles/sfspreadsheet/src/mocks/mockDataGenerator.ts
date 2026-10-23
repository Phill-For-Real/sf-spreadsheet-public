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
