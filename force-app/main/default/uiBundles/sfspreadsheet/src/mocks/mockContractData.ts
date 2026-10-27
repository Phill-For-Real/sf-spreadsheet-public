import type { FieldMetadata, LoadedRecord } from "../types/record";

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

export const CONTRACT_STATUSES = [
	"In Approval Process",
	"Activated",
	"Draft",
	"Rejected",
	"Negotiating",
	"Awaiting Signature",
	"Signature Declined",
	"Signed",
	"Canceled",
	"Contract Expired",
	"Contract Terminated",
];

export interface MockContract {
	id: string;
	accountId: string;
	accountName: string;
	status: string;
	endDate: string | null;
	ownerId: string;
	ownerName: string;
	lastModifiedDate: string;
}

/** Contract owners — a fixed set of Users and Groups. */
export const CONTRACT_OWNERS: { id: string; name: string }[] = [
	{ id: "005MOCK000000101AAA", name: "Diana Rodriguez" },
	{ id: "005MOCK000000102AAA", name: "Marcus Johnson" },
	{ id: "005MOCK000000103AAA", name: "Sofia Chen" },
	{ id: "005MOCK000000104AAA", name: "James Wilson" },
];

/**
 * Generates Contracts correlated to a caller-supplied list of Account {id, name} records.
 * Seeds the RNG to ensure at least one Contract falls into each renewal window for demo purposes.
 *
 * @param count Total number of Contracts to generate
 * @param accounts Real Account {id, name} records to correlate to
 * @param seed PRNG seed for reproducible generation
 * @param now Current timestamp for generating relative EndDate values
 * @returns Array of MockContract records
 */
export function generateMockContracts(
	count: number,
	accounts: { id: string; name: string }[],
	seed = 42,
	now: number = Date.now()
): MockContract[] {
	const rand = mulberry32(seed);
	const contracts: MockContract[] = [];

	// One contract in each renewal window to ensure demo data has coverage:
	// Expired (past), 0-30 days, 31-90 days, 91+ days, No End Date (null)
	const windowRefs = [
		{ daysFromNow: -10, allowNull: false }, // Expired
		{ daysFromNow: 15, allowNull: false }, // 0-30 days
		{ daysFromNow: 60, allowNull: false }, // 31-90 days
		{ daysFromNow: 150, allowNull: false }, // 91+ days
		{ daysFromNow: 0, allowNull: true }, // No End Date (null)
	];

	const today = new Date(now);
	for (let i = 0; i < windowRefs.length; i++) {
		const ref = windowRefs[i];
		const account = pick(rand, accounts);
		const owner = pick(rand, CONTRACT_OWNERS);

		let endDate: string | null = null;
		if (!ref.allowNull || rand() > 0.5) {
			const endDateObj = new Date(today);
			endDateObj.setDate(endDateObj.getDate() + ref.daysFromNow);
			endDate = endDateObj.toISOString().split("T")[0]; // YYYY-MM-DD
		}

		contracts.push({
			id: mockId("800MOCK", i + 1),
			accountId: account.id,
			accountName: account.name,
			status: pick(rand, CONTRACT_STATUSES),
			endDate,
			ownerId: owner.id,
			ownerName: owner.name,
			lastModifiedDate: new Date(now - Math.floor(rand() * 20) * 86_400_000).toISOString(),
		});
	}

	// Fill remaining contracts
	for (let i = windowRefs.length; i < count; i++) {
		const account = pick(rand, accounts);
		const owner = pick(rand, CONTRACT_OWNERS);

		let endDate: string | null = null;
		if (rand() > 0.2) {
			// 80% chance of having an endDate
			const offset = Math.floor(rand() * 365) - 180; // Up to 180 days in either direction
			const endDateObj = new Date(today);
			endDateObj.setDate(endDateObj.getDate() + offset);
			endDate = endDateObj.toISOString().split("T")[0]; // YYYY-MM-DD
		}

		contracts.push({
			id: mockId("800MOCK", i + 1),
			accountId: account.id,
			accountName: account.name,
			status: pick(rand, CONTRACT_STATUSES),
			endDate,
			ownerId: owner.id,
			ownerName: owner.name,
			lastModifiedDate: new Date(now - Math.floor(rand() * 20) * 86_400_000).toISOString(),
		});
	}

	return contracts;
}

export function contractToLoadedRecord(contract: MockContract): LoadedRecord {
	return {
		key: { objectApiName: "Contract", recordId: contract.id },
		lastModifiedDate: contract.lastModifiedDate,
		fields: {
			"Account.Name": { value: contract.accountName, displayValue: contract.accountName },
			Status: { value: contract.status, displayValue: contract.status },
			EndDate: { value: contract.endDate, displayValue: contract.endDate ? new Date(contract.endDate).toLocaleDateString() : null },
			OwnerId: { value: contract.ownerId, displayValue: contract.ownerName },
			LastModifiedDate: { value: contract.lastModifiedDate, displayValue: contract.lastModifiedDate },
		},
	};
}

export const CONTRACT_FIELD_METADATA: FieldMetadata[] = [
	{
		objectApiName: "Contract",
		fieldApiName: "Account.Name",
		label: "Account Name",
		dataType: "string",
		updateable: false,
		calculated: false,
		required: false,
	},
	{
		objectApiName: "Contract",
		fieldApiName: "Status",
		label: "Status",
		dataType: "picklist",
		updateable: true,
		calculated: false,
		required: true,
		picklistValues: CONTRACT_STATUSES.map((value) => ({
			value,
			label: value,
			active: true,
			defaultValue: false,
		})),
	},
	{
		objectApiName: "Contract",
		fieldApiName: "EndDate",
		label: "End Date",
		dataType: "date",
		updateable: true,
		calculated: false,
		required: false,
	},
	{
		objectApiName: "Contract",
		fieldApiName: "OwnerId",
		label: "Owner",
		dataType: "reference",
		updateable: true,
		calculated: false,
		required: true,
		referenceToObject: "User",
	},
	{
		objectApiName: "Contract",
		fieldApiName: "LastModifiedDate",
		label: "Last Modified",
		dataType: "datetime",
		updateable: false,
		calculated: true,
		required: false,
	},
];
