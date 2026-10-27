import { describe, expect, it } from "vitest";
import { USAGE_VALIDATION_RULES, createDuplicateDetectionRule, type UsageEntryRow } from "../editing/usageValidationRules";

describe("USAGE_VALIDATION_RULES: Variance Anomaly", () => {
	const varianceRule = USAGE_VALIDATION_RULES.find((r) => r.id === "variance_anomaly");

	it("does not flag a row where ClosingBalance == OpeningBalance + TransactionQuantity", () => {
		const row: UsageEntryRow = {
			openingBalance: 100,
			transactionQuantity: 50,
			closingBalance: 150, // Correct: 100 + 50
			entitlementBucketId: "bucket1",
			transactionDate: "2024-01-01",
		};

		expect(varianceRule?.evaluate(row)).toBe(false);
	});

	it("flags a row where ClosingBalance differs from OpeningBalance + TransactionQuantity by more than 0.01", () => {
		const row: UsageEntryRow = {
			openingBalance: 100,
			transactionQuantity: 50,
			closingBalance: 156, // Incorrect: 100 + 50 = 150, but got 156
			entitlementBucketId: "bucket1",
			transactionDate: "2024-01-01",
		};

		expect(varianceRule?.evaluate(row)).toBe(true);
	});

	it("does not flag a row with variance within the 0.01 tolerance", () => {
		const row: UsageEntryRow = {
			openingBalance: 100,
			transactionQuantity: 50,
			closingBalance: 150.005, // Correct: variance 0.005 < 0.01
			entitlementBucketId: "bucket1",
			transactionDate: "2024-01-01",
		};

		expect(varianceRule?.evaluate(row)).toBe(false);
	});

	it("returns an appropriate message for a row with variance", () => {
		const row: UsageEntryRow = {
			openingBalance: 100,
			transactionQuantity: 50,
			closingBalance: 157,
			entitlementBucketId: "bucket1",
			transactionDate: "2024-01-01",
		};

		const message = varianceRule?.message(row);
		expect(message).toContain("variance");
		expect(message).toContain("157");
		expect(message).toContain("150");
	});
});

describe("Duplicate Transaction Detection", () => {
	it("flags two rows with identical EntitlementBucketId + TransactionDate + TransactionQuantity", () => {
		const rows: UsageEntryRow[] = [
			{
				openingBalance: 100,
				transactionQuantity: 50,
				closingBalance: 150,
				entitlementBucketId: "bucket1",
				transactionDate: "2024-01-01",
			},
			{
				openingBalance: 200,
				transactionQuantity: 50, // Same quantity
				closingBalance: 250,
				entitlementBucketId: "bucket1", // Same bucket
				transactionDate: "2024-01-01", // Same date
			},
		];

		const duplicateRule = createDuplicateDetectionRule(rows);
		expect(duplicateRule.evaluate(rows[0])).toBe(true);
		expect(duplicateRule.evaluate(rows[1])).toBe(true);
	});

	it("does not flag a row with a unique bucket/date/quantity combination", () => {
		const rows: UsageEntryRow[] = [
			{
				openingBalance: 100,
				transactionQuantity: 50,
				closingBalance: 150,
				entitlementBucketId: "bucket1",
				transactionDate: "2024-01-01",
			},
			{
				openingBalance: 200,
				transactionQuantity: 75, // Different quantity
				closingBalance: 275,
				entitlementBucketId: "bucket1",
				transactionDate: "2024-01-01",
			},
		];

		const duplicateRule = createDuplicateDetectionRule(rows);
		expect(duplicateRule.evaluate(rows[0])).toBe(false);
		expect(duplicateRule.evaluate(rows[1])).toBe(false);
	});

	it("returns an appropriate message for a duplicate", () => {
		const rows: UsageEntryRow[] = [
			{
				openingBalance: 100,
				transactionQuantity: 50,
				closingBalance: 150,
				entitlementBucketId: "bucket123",
				transactionDate: "2024-01-15",
			},
			{
				openingBalance: 200,
				transactionQuantity: 50,
				closingBalance: 250,
				entitlementBucketId: "bucket123",
				transactionDate: "2024-01-15",
			},
		];

		const duplicateRule = createDuplicateDetectionRule(rows);
		const message = duplicateRule.message(rows[0]);
		expect(message).toContain("Duplicate");
		expect(message).toContain("bucket123");
		expect(message).toContain("2024-01-15");
		expect(message).toContain("50");
	});
});
