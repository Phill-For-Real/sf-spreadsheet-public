import { describe, expect, it } from "vitest";
import { evaluateRules, mostSevere } from "../editing/rowRules";
import {
	PIPELINE_HYGIENE_RULES,
	type PipelineHygieneRow,
} from "../editing/pipelineHygieneRules";

describe("pipelineHygieneRules", () => {
	const today = new Date();
	today.setHours(0, 0, 0, 0);

	const thirtyDaysAgo = new Date();
	thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
	thirtyDaysAgo.setHours(0, 0, 0, 0);

	const thirtyOneDaysAgo = new Date();
	thirtyOneDaysAgo.setDate(thirtyOneDaysAgo.getDate() - 31);
	thirtyOneDaysAgo.setHours(0, 0, 0, 0);

	const tomorrow = new Date();
	tomorrow.setDate(tomorrow.getDate() + 1);
	tomorrow.setHours(0, 0, 0, 0);

	const yesterday = new Date();
	yesterday.setDate(yesterday.getDate() - 1);
	yesterday.setHours(0, 0, 0, 0);

	describe("Missing Next Step rule", () => {
		it("flags a row with no NextStep", () => {
			const row: PipelineHygieneRow = {
				objectApiName: "Opportunity",
				recordId: "001xx000000001",
				nextStep: null,
				stageName: "Qualification",
				closeDate: tomorrow.toISOString().split("T")[0],
				lastModifiedDate: today.toISOString(),
			};
			const violations = evaluateRules([row], PIPELINE_HYGIENE_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			expect(rowViolations).toBeDefined();
			expect(rowViolations?.some((v) => v.ruleId === "missing-next-step")).toBe(
				true,
			);
		});

		it("flags a row with undefined NextStep", () => {
			const row: PipelineHygieneRow = {
				objectApiName: "Opportunity",
				recordId: "001xx000000002",
				nextStep: undefined,
				stageName: "Qualification",
				closeDate: tomorrow.toISOString().split("T")[0],
				lastModifiedDate: today.toISOString(),
			};
			const violations = evaluateRules([row], PIPELINE_HYGIENE_RULES, (r) => r.recordId);
			expect(violations.has(row.recordId)).toBe(true);
		});

		it("does not flag a row with a NextStep", () => {
			const row: PipelineHygieneRow = {
				objectApiName: "Opportunity",
				recordId: "001xx000000003",
				nextStep: "Call client",
				stageName: "Qualification",
				closeDate: tomorrow.toISOString().split("T")[0],
				lastModifiedDate: today.toISOString(),
			};
			const violations = evaluateRules([row], PIPELINE_HYGIENE_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			const missingNextStepViolation = rowViolations?.find(
				(v) => v.ruleId === "missing-next-step",
			);
			expect(missingNextStepViolation).toBeUndefined();
		});
	});

	describe("Stale Close Date rule", () => {
		it("flags an open opportunity with a past close date", () => {
			const row: PipelineHygieneRow = {
				objectApiName: "Opportunity",
				recordId: "001xx000000004",
				nextStep: "Call client",
				stageName: "Qualification",
				closeDate: "2025-01-15",
				lastModifiedDate: today.toISOString(),
			};
			const violations = evaluateRules([row], PIPELINE_HYGIENE_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			expect(rowViolations?.some((v) => v.ruleId === "stale-close-date")).toBe(
				true,
			);
		});

		it("does not flag a 'Closed Won' opportunity with a past close date", () => {
			const row: PipelineHygieneRow = {
				objectApiName: "Opportunity",
				recordId: "001xx000000005",
				nextStep: "Call client",
				stageName: "Closed Won",
				closeDate: "2025-01-15",
				lastModifiedDate: today.toISOString(),
			};
			const violations = evaluateRules([row], PIPELINE_HYGIENE_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			const staleViolation = rowViolations?.find(
				(v) => v.ruleId === "stale-close-date",
			);
			expect(staleViolation).toBeUndefined();
		});

		it("does not flag a 'Closed Lost' opportunity with a past close date", () => {
			const row: PipelineHygieneRow = {
				objectApiName: "Opportunity",
				recordId: "001xx000000006",
				nextStep: "Call client",
				stageName: "Closed Lost",
				closeDate: "2025-01-15",
				lastModifiedDate: today.toISOString(),
			};
			const violations = evaluateRules([row], PIPELINE_HYGIENE_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			const staleViolation = rowViolations?.find(
				(v) => v.ruleId === "stale-close-date",
			);
			expect(staleViolation).toBeUndefined();
		});

		it("does not flag an open opportunity with a future close date", () => {
			const row: PipelineHygieneRow = {
				objectApiName: "Opportunity",
				recordId: "001xx000000007",
				nextStep: "Call client",
				stageName: "Negotiation",
				closeDate: tomorrow.toISOString().split("T")[0],
				lastModifiedDate: today.toISOString(),
			};
			const violations = evaluateRules([row], PIPELINE_HYGIENE_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			const staleViolation = rowViolations?.find(
				(v) => v.ruleId === "stale-close-date",
			);
			expect(staleViolation).toBeUndefined();
		});

		it("does not flag when close date is null", () => {
			const row: PipelineHygieneRow = {
				objectApiName: "Opportunity",
				recordId: "001xx000000008",
				nextStep: "Call client",
				stageName: "Qualification",
				closeDate: null,
				lastModifiedDate: today.toISOString(),
			};
			const violations = evaluateRules([row], PIPELINE_HYGIENE_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			const staleViolation = rowViolations?.find(
				(v) => v.ruleId === "stale-close-date",
			);
			expect(staleViolation).toBeUndefined();
		});
	});

	describe("No Recent Activity rule", () => {
		it("flags a row with activity more than 30 days ago", () => {
			const row: PipelineHygieneRow = {
				objectApiName: "Opportunity",
				recordId: "001xx000000009",
				nextStep: "Call client",
				stageName: "Qualification",
				closeDate: tomorrow.toISOString().split("T")[0],
				lastModifiedDate: thirtyOneDaysAgo.toISOString(),
			};
			const violations = evaluateRules([row], PIPELINE_HYGIENE_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			expect(
				rowViolations?.some((v) => v.ruleId === "no-recent-activity"),
			).toBe(true);
		});

		it("does not flag a row with activity within 30 days", () => {
			const recentDate = new Date();
			recentDate.setDate(recentDate.getDate() - 20);
			recentDate.setHours(0, 0, 0, 0);

			const row: PipelineHygieneRow = {
				objectApiName: "Opportunity",
				recordId: "001xx000000010",
				nextStep: "Call client",
				stageName: "Qualification",
				closeDate: tomorrow.toISOString().split("T")[0],
				lastModifiedDate: recentDate.toISOString(),
			};
			const violations = evaluateRules([row], PIPELINE_HYGIENE_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			const activityViolation = rowViolations?.find(
				(v) => v.ruleId === "no-recent-activity",
			);
			expect(activityViolation).toBeUndefined();
		});

		it("does not flag when lastModifiedDate is null", () => {
			const row: PipelineHygieneRow = {
				objectApiName: "Opportunity",
				recordId: "001xx000000011",
				nextStep: "Call client",
				stageName: "Qualification",
				closeDate: tomorrow.toISOString().split("T")[0],
				lastModifiedDate: null,
			};
			const violations = evaluateRules([row], PIPELINE_HYGIENE_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			const activityViolation = rowViolations?.find(
				(v) => v.ruleId === "no-recent-activity",
			);
			expect(activityViolation).toBeUndefined();
		});
	});

	describe("Multiple violations", () => {
		it("flags a row that violates multiple rules", () => {
			const row: PipelineHygieneRow = {
				objectApiName: "Opportunity",
				recordId: "001xx000000012",
				nextStep: null,
				stageName: "Qualification",
				closeDate: "2025-01-15",
				lastModifiedDate: thirtyOneDaysAgo.toISOString(),
			};
			const violations = evaluateRules([row], PIPELINE_HYGIENE_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			expect(rowViolations?.length).toBeGreaterThan(1);
			expect(rowViolations?.map((v) => v.ruleId).sort()).toEqual(
				["missing-next-step", "no-recent-activity", "stale-close-date"].sort(),
			);
		});
	});

	describe("Clean record", () => {
		it("produces no violations for a clean record", () => {
			const row: PipelineHygieneRow = {
				objectApiName: "Opportunity",
				recordId: "001xx000000013",
				nextStep: "Call client",
				stageName: "Qualification",
				closeDate: tomorrow.toISOString().split("T")[0],
				lastModifiedDate: today.toISOString(),
			};
			const violations = evaluateRules([row], PIPELINE_HYGIENE_RULES, (r) => r.recordId);
			expect(violations.has(row.recordId)).toBe(false);
		});
	});

	describe("mostSevere with our rules", () => {
		it("returns error when stale-close-date (error) is present", () => {
			const violations = [
				{ ruleId: "missing-next-step", severity: "warning" as const, message: "" },
				{ ruleId: "stale-close-date", severity: "error" as const, message: "" },
				{ ruleId: "no-recent-activity", severity: "info" as const, message: "" },
			];
			expect(mostSevere(violations)).toBe("error");
		});

		it("returns warning when only missing-next-step is present", () => {
			const violations = [
				{
					ruleId: "missing-next-step",
					severity: "warning" as const,
					message: "",
				},
				{ ruleId: "no-recent-activity", severity: "info" as const, message: "" },
			];
			expect(mostSevere(violations)).toBe("warning");
		});
	});
});
