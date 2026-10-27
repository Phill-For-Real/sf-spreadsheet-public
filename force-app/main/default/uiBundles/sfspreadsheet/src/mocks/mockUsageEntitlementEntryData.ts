import type { FieldMetadata, LoadedRecord } from "../types/record";

/**
 * Deterministic pseudo-random generator (mulberry32), copied inline matching
 * the established convention in other mock data files.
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

const TRANSACTION_TYPES = ["Purchase", "Consumption", "Refund", "Adjustment", "Transfer"];
const TRANSACTION_REASONS = ["Billing", "Usage", "Correction", "Manual"];

export interface MockUsageEntitlementEntry {
	id: string;
	transactionDate: string;
	entitlementBucketId: string;
	openingBalance: number;
	transactionQuantity: number;
	closingBalance: number;
	transactionType: string;
	transactionReason: string;
	lastModifiedDate: string;
}

/**
 * Generates mock UsageEntitlementEntry records with deliberately crafted
 * variance cases:
 * - At least 2 rows with CORRECT ClosingBalance (OpeningBalance+TransactionQuantity)
 * - At least 2 rows with INCORRECT ClosingBalance (variance > 0.01 tolerance)
 * - At least 2 rows with identical EntitlementBucketId+TransactionDate+TransactionQuantity
 *   to demo duplicate detection.
 */
export function generateMockUsageEntitlementEntries(
	count: number,
	seed = 42,
	now: number = Date.now(),
): MockUsageEntitlementEntry[] {
	const rand = mulberry32(seed);
	const entries: MockUsageEntitlementEntry[] = [];

	// Generate the base entries
	for (let i = 1; i <= count; i++) {
		const openingBalance = Math.floor(rand() * 10000);
		const transactionQuantity = Math.floor(rand() * 500);

		// Deliberately craft variance cases:
		// i=1,2: correct variance (no flag)
		// i=3,4: incorrect variance (should flag)
		// i=5,6: duplicates (same bucket, date, quantity)
		let closingBalance: number;
		if (i === 1 || i === 2) {
			// Correct: ClosingBalance = OpeningBalance + TransactionQuantity
			closingBalance = openingBalance + transactionQuantity;
		} else if (i === 3 || i === 4) {
			// Incorrect: introduce variance beyond 0.01 tolerance
			closingBalance = openingBalance + transactionQuantity + (i === 3 ? 5 : -3);
		} else {
			// Normal/mixed: some correct, some not
			const hasVariance = rand() > 0.7;
			if (hasVariance) {
				closingBalance = openingBalance + transactionQuantity + Math.floor(rand() * 10 - 5);
			} else {
				closingBalance = openingBalance + transactionQuantity;
			}
		}

		// For duplicates: rows 5-6 share bucket/date/quantity
		const bucketBaseId = i >= 5 && i <= 6 ? "00uMOCK000000000000AAA" : mockId("00u", i);
		const transactionDate =
			i >= 5 && i <= 6
				? "2024-01-15"
				: new Date(now - Math.floor(rand() * 90) * 86_400_000).toISOString().slice(0, 10);
		const dupQuantity = i >= 5 && i <= 6 ? 100 : transactionQuantity;

		entries.push({
			id: mockId("a1xMOCK", i),
			transactionDate,
			entitlementBucketId: bucketBaseId,
			openingBalance,
			transactionQuantity: dupQuantity,
			closingBalance,
			transactionType: pick(rand, TRANSACTION_TYPES),
			transactionReason: pick(rand, TRANSACTION_REASONS),
			lastModifiedDate: new Date(now - Math.floor(rand() * 30) * 86_400_000).toISOString(),
		});
	}

	return entries;
}

export function usageEntitlementEntryToLoadedRecord(entry: MockUsageEntitlementEntry): LoadedRecord {
	return {
		key: { objectApiName: "UsageEntitlementEntry", recordId: entry.id },
		lastModifiedDate: entry.lastModifiedDate,
		fields: {
			TransactionDate: { value: entry.transactionDate, displayValue: entry.transactionDate },
			EntitlementBucketId: { value: entry.entitlementBucketId, displayValue: entry.entitlementBucketId },
			OpeningBalance: { value: entry.openingBalance, displayValue: entry.openingBalance.toString() },
			TransactionQuantity: { value: entry.transactionQuantity, displayValue: entry.transactionQuantity.toString() },
			ClosingBalance: { value: entry.closingBalance, displayValue: entry.closingBalance.toString() },
			TransactionType: { value: entry.transactionType, displayValue: entry.transactionType },
			TransactionReason: { value: entry.transactionReason, displayValue: entry.transactionReason },
			LastModifiedDate: { value: entry.lastModifiedDate, displayValue: entry.lastModifiedDate },
		},
	};
}

export const USAGE_ENTITLEMENT_ENTRY_FIELD_METADATA: FieldMetadata[] = [
	{
		objectApiName: "UsageEntitlementEntry",
		fieldApiName: "TransactionDate",
		label: "Transaction Date",
		dataType: "date",
		updateable: true,
		calculated: false,
		required: true,
	},
	{
		objectApiName: "UsageEntitlementEntry",
		fieldApiName: "EntitlementBucketId",
		label: "Entitlement Bucket",
		dataType: "reference",
		updateable: false,
		calculated: false,
		required: true,
		referenceToObject: "UsageEntitlementBucket",
	},
	{
		objectApiName: "UsageEntitlementEntry",
		fieldApiName: "OpeningBalance",
		label: "Opening Balance",
		dataType: "number",
		updateable: true,
		calculated: false,
		required: true,
	},
	{
		objectApiName: "UsageEntitlementEntry",
		fieldApiName: "TransactionQuantity",
		label: "Transaction Quantity",
		dataType: "number",
		updateable: true,
		calculated: false,
		required: true,
	},
	{
		objectApiName: "UsageEntitlementEntry",
		fieldApiName: "ClosingBalance",
		label: "Closing Balance",
		dataType: "number",
		updateable: true,
		calculated: false,
		required: true,
	},
	{
		objectApiName: "UsageEntitlementEntry",
		fieldApiName: "TransactionType",
		label: "Transaction Type",
		dataType: "picklist",
		updateable: true,
		calculated: false,
		required: true,
		picklistValues: TRANSACTION_TYPES.map((value) => ({
			value,
			label: value,
			active: true,
			defaultValue: false,
		})),
	},
	{
		objectApiName: "UsageEntitlementEntry",
		fieldApiName: "TransactionReason",
		label: "Transaction Reason",
		dataType: "picklist",
		updateable: true,
		calculated: false,
		required: true,
		picklistValues: TRANSACTION_REASONS.map((value) => ({
			value,
			label: value,
			active: true,
			defaultValue: false,
		})),
	},
	{
		objectApiName: "UsageEntitlementEntry",
		fieldApiName: "LastModifiedDate",
		label: "Last Modified",
		dataType: "datetime",
		updateable: false,
		calculated: true,
		required: false,
	},
];
