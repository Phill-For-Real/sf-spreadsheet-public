import { describe, it, expect, beforeEach } from "vitest";
import { computeProjectedRevenue } from "../features/forecastAdjustmentStudio/ForecastAdjustmentStudioPage";
import { useDraftStore } from "../editing/draftStore";
import type { LoadedRecord } from "../types/record";

/**
 * Unit tests for computeProjectedRevenue calculation logic.
 * Verifies that the committed vs draft revenue calculations work correctly
 * given various Opportunity configurations.
 */
describe("computeProjectedRevenue", () => {
	beforeEach(() => {
		// Reset draft store between tests
		useDraftStore.getState().discardAll();
	});

	it("computes zero revenue when no opportunities are loaded", () => {
		const records: LoadedRecord[] = [];
		const committed = computeProjectedRevenue(records, false);
		const draft = computeProjectedRevenue(records, true);

		expect(committed).toBe(0);
		expect(draft).toBe(0);
	});

	it("computes correct projected revenue from original values (committed)", () => {
		// $100k @ 50% probability = $50k projected
		const records: LoadedRecord[] = [
			{
				key: { objectApiName: "Opportunity", recordId: "006_opp1" },
				fields: {
					Amount: { value: 100000, displayValue: "$100,000" },
					Probability: { value: 50, displayValue: "50%" },
					Name: { value: "Opp 1", displayValue: "Opp 1" },
				},
			},
		];

		const committed = computeProjectedRevenue(records, false);
		expect(committed).toBe(50000);
	});

	it("sums multiple opportunities correctly", () => {
		// $100k @ 50% + $200k @ 75% = $50k + $150k = $200k
		const records: LoadedRecord[] = [
			{
				key: { objectApiName: "Opportunity", recordId: "006_opp1" },
				fields: {
					Amount: { value: 100000, displayValue: "$100,000" },
					Probability: { value: 50, displayValue: "50%" },
					Name: { value: "Opp 1", displayValue: "Opp 1" },
				},
			},
			{
				key: { objectApiName: "Opportunity", recordId: "006_opp2" },
				fields: {
					Amount: { value: 200000, displayValue: "$200,000" },
					Probability: { value: 75, displayValue: "75%" },
					Name: { value: "Opp 2", displayValue: "Opp 2" },
				},
			},
		];

		const committed = computeProjectedRevenue(records, false);
		expect(committed).toBe(200000); // 50000 + 150000
	});

	it("reflects draft value changes when useDrafts=true", () => {
		const records: LoadedRecord[] = [
			{
				key: { objectApiName: "Opportunity", recordId: "006_opp1" },
				fields: {
					Amount: { value: 100000, displayValue: "$100,000" },
					Probability: { value: 50, displayValue: "50%" },
					Name: { value: "Opp 1", displayValue: "Opp 1" },
				},
			},
		];

		// Load records into the store so getCellValue can find them
		useDraftStore.getState().loadRecords(records);

		// Committed: $100k @ 50% = $50k
		const committed = computeProjectedRevenue(records, false);
		expect(committed).toBe(50000);

		// Edit probability to 100%
		useDraftStore.getState().setCellValue(
			{
				objectApiName: "Opportunity",
				recordId: "006_opp1",
				fieldApiName: "Probability",
			},
			100,
		);

		// Draft should now be $100k @ 100% = $100k
		const draft = computeProjectedRevenue(records, true);
		expect(draft).toBe(100000);
	});

	it("reflects both Amount and Probability draft changes", () => {
		const records: LoadedRecord[] = [
			{
				key: { objectApiName: "Opportunity", recordId: "006_opp1" },
				fields: {
					Amount: { value: 100000, displayValue: "$100,000" },
					Probability: { value: 50, displayValue: "50%" },
					Name: { value: "Opp 1", displayValue: "Opp 1" },
				},
			},
		];

		// Load records into the store
		useDraftStore.getState().loadRecords(records);

		// Original: $100k @ 50% = $50k
		const committed = computeProjectedRevenue(records, false);
		expect(committed).toBe(50000);

		// Edit both Amount and Probability
		useDraftStore.getState().setCellValue(
			{
				objectApiName: "Opportunity",
				recordId: "006_opp1",
				fieldApiName: "Amount",
			},
			200000,
		);
		useDraftStore.getState().setCellValue(
			{
				objectApiName: "Opportunity",
				recordId: "006_opp1",
				fieldApiName: "Probability",
			},
			75,
		);

		// Draft should be $200k @ 75% = $150k
		const draft = computeProjectedRevenue(records, true);
		expect(draft).toBe(150000);
	});

	it("handles null/undefined values gracefully", () => {
		const records: LoadedRecord[] = [
			{
				key: { objectApiName: "Opportunity", recordId: "006_opp1" },
				fields: {
					Amount: { value: null, displayValue: null },
					Probability: { value: undefined, displayValue: null },
					Name: { value: "Opp 1", displayValue: "Opp 1" },
				},
			},
		];

		const committed = computeProjectedRevenue(records, false);
		expect(committed).toBe(0);
	});

	it("handles mixed valid and null values", () => {
		// $100k @ null probability should be treated as 0
		// null amount @ 50% should be treated as 0
		const records: LoadedRecord[] = [
			{
				key: { objectApiName: "Opportunity", recordId: "006_opp1" },
				fields: {
					Amount: { value: 100000, displayValue: "$100,000" },
					Probability: { value: null, displayValue: null },
					Name: { value: "Opp 1", displayValue: "Opp 1" },
				},
			},
			{
				key: { objectApiName: "Opportunity", recordId: "006_opp2" },
				fields: {
					Amount: { value: null, displayValue: null },
					Probability: { value: 50, displayValue: "50%" },
					Name: { value: "Opp 2", displayValue: "Opp 2" },
				},
			},
		];

		const committed = computeProjectedRevenue(records, false);
		expect(committed).toBe(0);
	});

	it("persists draft changes across multiple calls", () => {
		const records: LoadedRecord[] = [
			{
				key: { objectApiName: "Opportunity", recordId: "006_opp1" },
				fields: {
					Amount: { value: 100000, displayValue: "$100,000" },
					Probability: { value: 50, displayValue: "50%" },
					Name: { value: "Opp 1", displayValue: "Opp 1" },
				},
			},
		];

		// Load records into the store
		useDraftStore.getState().loadRecords(records);

		// Original
		expect(computeProjectedRevenue(records, false)).toBe(50000);

		// Edit probability
		useDraftStore.getState().setCellValue(
			{
				objectApiName: "Opportunity",
				recordId: "006_opp1",
				fieldApiName: "Probability",
			},
			100,
		);

		expect(computeProjectedRevenue(records, true)).toBe(100000);

		// Same draft should still be there on next call
		expect(computeProjectedRevenue(records, true)).toBe(100000);
	});
});
