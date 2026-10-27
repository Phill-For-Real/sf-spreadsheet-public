import type { RowRule } from "./rowRules";

/**
 * Represents a row from the UsageEntitlementEntry grid, with all fields needed
 * for rule evaluation. `recordId` is optional here since the rule-evaluation
 * tests in this file build rows without one (the rules themselves never read
 * it) — the page component always populates it, since it's what evaluateRules
 * needs as the map key for looking violations back up by grid row.
 */
export interface UsageEntryRow {
	recordId?: string;
	openingBalance: number;
	transactionQuantity: number;
	closingBalance: number;
	entitlementBucketId: string;
	transactionDate: string;
}

/** Tolerance for variance calculation (in case of floating-point rounding). */
const VARIANCE_TOLERANCE = 0.01;

/**
 * Detects when ClosingBalance does not equal OpeningBalance + TransactionQuantity
 * (beyond rounding tolerance), indicating a data integrity issue.
 */
const VARIANCE_ANOMALY_RULE: RowRule<UsageEntryRow> = {
	id: "variance_anomaly",
	label: "Variance Anomaly",
	severity: "error",
	evaluate: (row: UsageEntryRow): boolean => {
		const expected = row.openingBalance + row.transactionQuantity;
		const actual = row.closingBalance;
		const variance = Math.abs(actual - expected);
		return variance > VARIANCE_TOLERANCE;
	},
	message: (row: UsageEntryRow): string => {
		const expected = row.openingBalance + row.transactionQuantity;
		const actual = row.closingBalance;
		const variance = actual - expected;
		return `Closing Balance variance of ${variance.toFixed(2)} (expected ${expected}, got ${actual})`;
	},
};

/**
 * Detects duplicate transactions: same EntitlementBucketId + TransactionDate +
 * TransactionQuantity appearing more than once in the dataset. This rule needs
 * access to the full row list, so we build a precomputed lookup once.
 */
function createDuplicateDetectionRule(allRows: UsageEntryRow[]): RowRule<UsageEntryRow> {
	// Pre-compute which (bucketId, date, quantity) combinations appear more than once
	const duplicateKeys = new Map<string, number>();
	for (const row of allRows) {
		const key = `${row.entitlementBucketId}|${row.transactionDate}|${row.transactionQuantity}`;
		duplicateKeys.set(key, (duplicateKeys.get(key) ?? 0) + 1);
	}

	return {
		id: "duplicate_transaction",
		label: "Duplicate Transaction",
		severity: "warning",
		evaluate: (row: UsageEntryRow): boolean => {
			const key = `${row.entitlementBucketId}|${row.transactionDate}|${row.transactionQuantity}`;
			return (duplicateKeys.get(key) ?? 0) > 1;
		},
		message: (row: UsageEntryRow): string => {
			return `Duplicate transaction found: Bucket ${row.entitlementBucketId}, Date ${row.transactionDate}, Quantity ${row.transactionQuantity}`;
		},
	};
}

/**
 * Exports the static variance rule and a factory for the duplicate rule
 * (which needs access to all rows).
 */
export const USAGE_VALIDATION_RULES = [VARIANCE_ANOMALY_RULE];

export { createDuplicateDetectionRule };
