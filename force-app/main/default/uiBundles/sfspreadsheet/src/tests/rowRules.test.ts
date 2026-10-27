import { describe, expect, it } from "vitest";
import { evaluateRules, mostSevere, type RowRule } from "../editing/rowRules";

interface MockOpp {
	id: string;
	nextStep: string | null;
	closeDate: string;
}

const MISSING_NEXT_STEP: RowRule<MockOpp> = {
	id: "missing-next-step",
	label: "Missing Next Step",
	severity: "warning",
	evaluate: (row) => !row.nextStep,
	message: () => "No Next Step set.",
};

const STALE_CLOSE_DATE: RowRule<MockOpp> = {
	id: "stale-close-date",
	label: "Stale Close Date",
	severity: "error",
	evaluate: (row) => new Date(row.closeDate) < new Date("2025-01-01"),
	message: (row) => `Close date ${row.closeDate} is in the past.`,
};

const byId = (row: MockOpp) => row.id;

describe("rowRules: evaluateRules", () => {
	it("flags a row that violates exactly one rule, with that rule's own severity and message", () => {
		const rows: MockOpp[] = [{ id: "1", nextStep: null, closeDate: "2026-06-01" }];
		const violations = evaluateRules(rows, [MISSING_NEXT_STEP, STALE_CLOSE_DATE], byId);

		expect(violations.get("1")).toEqual([{ ruleId: "missing-next-step", severity: "warning", message: "No Next Step set." }]);
	});

	it("flags a row that violates multiple rules with all of them, in rule order", () => {
		const rows: MockOpp[] = [{ id: "1", nextStep: null, closeDate: "2024-01-01" }];
		const violations = evaluateRules(rows, [MISSING_NEXT_STEP, STALE_CLOSE_DATE], byId);

		expect(violations.get("1")?.map((v) => v.ruleId)).toEqual(["missing-next-step", "stale-close-date"]);
	});

	it("a row with no violations is absent from the map entirely (not present with an empty array)", () => {
		const rows: MockOpp[] = [{ id: "1", nextStep: "Call", closeDate: "2026-06-01" }];
		const violations = evaluateRules(rows, [MISSING_NEXT_STEP, STALE_CLOSE_DATE], byId);

		expect(violations.has("1")).toBe(false);
	});

	it("looking up violations with a DIFFERENT, freshly-built row object (same id, different reference) still finds them — this is the whole point of keying by id rather than by object reference: a grid's row-lookup callback always rebuilds the row object fresh, so a reference-keyed map would make every lookup silently miss", () => {
		const rows: MockOpp[] = [{ id: "1", nextStep: null, closeDate: "2026-06-01" }];
		const violations = evaluateRules(rows, [MISSING_NEXT_STEP, STALE_CLOSE_DATE], byId);

		// A brand-new object, never passed to evaluateRules, but with the same id.
		const rebuiltRow: MockOpp = { id: "1", nextStep: null, closeDate: "2026-06-01" };
		expect(rebuiltRow).not.toBe(rows[0]);
		expect(violations.get(byId(rebuiltRow))).toEqual([{ ruleId: "missing-next-step", severity: "warning", message: "No Next Step set." }]);
	});
});

describe("rowRules: mostSevere", () => {
	it("returns error when any violation is an error, regardless of order", () => {
		expect(mostSevere([{ ruleId: "a", severity: "info", message: "" }, { ruleId: "b", severity: "error", message: "" }])).toBe("error");
	});

	it("returns warning when no error is present but a warning is", () => {
		expect(mostSevere([{ ruleId: "a", severity: "info", message: "" }, { ruleId: "b", severity: "warning", message: "" }])).toBe("warning");
	});

	it("returns null for an empty violation list", () => {
		expect(mostSevere([])).toBeNull();
	});
});
