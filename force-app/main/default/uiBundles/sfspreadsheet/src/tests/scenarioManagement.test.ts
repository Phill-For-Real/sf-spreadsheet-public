import { describe, it, expect } from "vitest";
import { MockFinancialSpreadRepository } from "../data/repositories/MockFinancialSpreadRepository";
import type { Scenario } from "../types/financialSpread";

describe("Scenario Management", () => {
	it("should clone Base scenario to Downside scenario", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 1, seed: 42 });

		// Get the first spread (seeded demo data)
		const spreads = await repo.listSpreadsForSubject({ objectApiName: "Account", recordId: repo.accounts[0].id });
		expect(spreads.length).toBeGreaterThan(0);
		const spreadId = spreads[0].spreadId;

		// Load the spread and verify Base periods exist
		const { periods: initialPeriods } = await repo.loadSpread(spreadId);
		const basePeriods = initialPeriods.filter((p) => p.scenario === "Base");
		expect(basePeriods.length).toBeGreaterThan(0);

		// Create a Downside scenario
		const result = await repo.cloneScenario(spreadId, "Downside");
		expect(result.periodsCreated).toBe(basePeriods.length);
		expect(result.valuesCloned).toBeGreaterThan(0);

		// Load again and verify Downside periods exist with same labels/dates
		const { periods: updatedPeriods, values } = await repo.loadSpread(spreadId);
		const downsidePeriods = updatedPeriods.filter((p) => p.scenario === "Downside");
		expect(downsidePeriods.length).toBe(basePeriods.length);

		// Verify period labels and dates match
		for (const downside of downsidePeriods) {
			const baseMatch = basePeriods.find((b) => b.label === downside.label && b.endDate === downside.endDate);
			expect(baseMatch).toBeDefined();
		}

		// Verify line values were cloned
		const downsidePeriodIds = downsidePeriods.map((p) => p.periodId);
		const downsideValues = values.filter((v) => downsidePeriodIds.includes(v.periodId));
		expect(downsideValues.length).toBe(result.valuesCloned);
	});

	it("should allow editing Downside scenario without affecting Base", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 1, seed: 42 });
		const spreads = await repo.listSpreadsForSubject({ objectApiName: "Account", recordId: repo.accounts[0].id });
		const spreadId = spreads[0].spreadId;

		const { periods: beforeClone, values: beforeValues } = await repo.loadSpread(spreadId);
		const basePeriodBefore = beforeClone.find((p) => p.scenario === "Base");
		const baseValueBefore = beforeValues.find((v) => v.periodId === basePeriodBefore?.periodId && v.lineItemCode === "NET_REVENUE");

		// Clone scenario
		await repo.cloneScenario(spreadId, "Downside");

		// Modify Downside value
		const { periods: afterClone, values: afterCloneValues } = await repo.loadSpread(spreadId);
		const downsidePeriod = afterClone.find((p) => p.scenario === "Downside" && p.label === basePeriodBefore?.label);
		const downsideValueBefore = afterCloneValues.find((v) => v.periodId === downsidePeriod?.periodId && v.lineItemCode === "NET_REVENUE");

		if (downsidePeriod && downsideValueBefore) {
			const newValue = (baseValueBefore?.value ?? 0) * 0.85; // 15% decline
			await repo.saveLineValues([
				{
					periodId: downsidePeriod.periodId,
					lineItemCode: "NET_REVENUE",
					existingLineValueId: downsideValueBefore.lineValueId,
					newValue,
				},
			]);

			// Verify Downside changed but Base didn't
			const { values: finalValues } = await repo.loadSpread(spreadId);
			const downsideValueAfter = finalValues.find(
				(v) => v.periodId === downsidePeriod.periodId && v.lineItemCode === "NET_REVENUE"
			);
			const baseValueAfter = finalValues.find(
				(v) => v.periodId === basePeriodBefore?.periodId && v.lineItemCode === "NET_REVENUE"
			);

			expect(downsideValueAfter?.value).toBeCloseTo(newValue);
			expect(baseValueAfter?.value).toBe(baseValueBefore?.value);
		}
	});

	it("should filter periods by scenario correctly", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 1, seed: 42 });
		const spreads = await repo.listSpreadsForSubject({ objectApiName: "Account", recordId: repo.accounts[0].id });
		const spreadId = spreads[0].spreadId;

		// Create multiple scenarios
		await repo.cloneScenario(spreadId, "Downside");
		await repo.cloneScenario(spreadId, "Stress");
		await repo.cloneScenario(spreadId, "Upside");

		// Verify we can filter by scenario
		const { periods } = await repo.loadSpread(spreadId);
		const scenarios = Array.from(new Set(periods.map((p) => p.scenario))) as Scenario[];
		expect(scenarios.sort()).toEqual(["Base", "Downside", "Stress", "Upside"]);

		// Count periods per scenario
		for (const scenario of scenarios) {
			const scenarioPeriods = periods.filter((p) => p.scenario === scenario);
			expect(scenarioPeriods.length).toBeGreaterThan(0);
		}
	});
});
