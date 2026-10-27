import { describe, expect, it } from "vitest";
import { evaluateRules } from "../editing/rowRules";
import { LEAD_QUALIFICATION_RULES, type QualifiableLead } from "../editing/leadQualificationRules";

describe("Lead Qualification Rules", () => {
	describe("missingCompanyRule", () => {
		it("flags a row with empty Company as an error", () => {
			const row: QualifiableLead = {
				recordId: "test1",
				company: "",
				email: "test@example.com",
				phone: "555-0101",
				rating: "Hot",
			};

			const violations = evaluateRules([row], LEAD_QUALIFICATION_RULES, (r) => r.recordId);
			expect(violations.has(row.recordId)).toBe(true);

			const rowViolations = violations.get(row.recordId)!;
			const companyViolation = rowViolations.find((v) => v.ruleId === "missing-company");
			expect(companyViolation).toBeDefined();
			expect(companyViolation?.severity).toBe("error");
		});

		it("flags a row with null Company as an error", () => {
			const row: QualifiableLead = {
				recordId: "test2",
				company: null,
				email: "test@example.com",
				phone: "555-0101",
				rating: "Hot",
			};

			const violations = evaluateRules([row], LEAD_QUALIFICATION_RULES, (r) => r.recordId);
			expect(violations.has(row.recordId)).toBe(true);
		});

		it("does not flag a row with a valid Company", () => {
			const row: QualifiableLead = {
				recordId: "test3",
				company: "Acme Corp",
				email: "test@example.com",
				phone: "555-0101",
				rating: "Hot",
			};

			const violations = evaluateRules([row], LEAD_QUALIFICATION_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			const companyViolation = rowViolations?.find((v) => v.ruleId === "missing-company");
			expect(companyViolation).toBeUndefined();
		});
	});

	describe("missingContactInfoRule", () => {
		it("flags a row with both Email and Phone empty as a warning", () => {
			const row: QualifiableLead = {
				recordId: "test4",
				company: "Acme Corp",
				email: "",
				phone: "",
				rating: "Hot",
			};

			const violations = evaluateRules([row], LEAD_QUALIFICATION_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			const contactViolation = rowViolations?.find((v) => v.ruleId === "missing-contact-info");
			expect(contactViolation).toBeDefined();
			expect(contactViolation?.severity).toBe("warning");
		});

		it("flags a row with both Email and Phone null as a warning", () => {
			const row: QualifiableLead = {
				recordId: "test5",
				company: "Acme Corp",
				email: null,
				phone: null,
				rating: "Hot",
			};

			const violations = evaluateRules([row], LEAD_QUALIFICATION_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			const contactViolation = rowViolations?.find((v) => v.ruleId === "missing-contact-info");
			expect(contactViolation).toBeDefined();
		});

		it("does not flag a row with Email set", () => {
			const row: QualifiableLead = {
				recordId: "test6",
				company: "Acme Corp",
				email: "test@example.com",
				phone: "",
				rating: "Hot",
			};

			const violations = evaluateRules([row], LEAD_QUALIFICATION_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			const contactViolation = rowViolations?.find((v) => v.ruleId === "missing-contact-info");
			expect(contactViolation).toBeUndefined();
		});

		it("does not flag a row with Phone set", () => {
			const row: QualifiableLead = {
				recordId: "test7",
				company: "Acme Corp",
				email: "",
				phone: "555-0101",
				rating: "Hot",
			};

			const violations = evaluateRules([row], LEAD_QUALIFICATION_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			const contactViolation = rowViolations?.find((v) => v.ruleId === "missing-contact-info");
			expect(contactViolation).toBeUndefined();
		});

		it("does not flag a row with both Email and Phone set", () => {
			const row: QualifiableLead = {
				recordId: "test8",
				company: "Acme Corp",
				email: "test@example.com",
				phone: "555-0101",
				rating: "Hot",
			};

			const violations = evaluateRules([row], LEAD_QUALIFICATION_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			const contactViolation = rowViolations?.find((v) => v.ruleId === "missing-contact-info");
			expect(contactViolation).toBeUndefined();
		});
	});

	describe("unqualifiedButNotConvertedRule", () => {
		it("flags a row with null Rating as info", () => {
			const row: QualifiableLead = {
				recordId: "test9",
				company: "Acme Corp",
				email: "test@example.com",
				phone: "555-0101",
				rating: null,
			};

			const violations = evaluateRules([row], LEAD_QUALIFICATION_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			const ratingViolation = rowViolations?.find((v) => v.ruleId === "unqualified-not-converted");
			expect(ratingViolation).toBeDefined();
			expect(ratingViolation?.severity).toBe("info");
		});

		it("flags a row with empty Rating as info", () => {
			const row: QualifiableLead = {
				recordId: "test10",
				company: "Acme Corp",
				email: "test@example.com",
				phone: "555-0101",
				rating: "",
			};

			const violations = evaluateRules([row], LEAD_QUALIFICATION_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			const ratingViolation = rowViolations?.find((v) => v.ruleId === "unqualified-not-converted");
			expect(ratingViolation).toBeDefined();
		});

		it("does not flag a row with a valid Rating", () => {
			const row: QualifiableLead = {
				recordId: "test11",
				company: "Acme Corp",
				email: "test@example.com",
				phone: "555-0101",
				rating: "Hot",
			};

			const violations = evaluateRules([row], LEAD_QUALIFICATION_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			const ratingViolation = rowViolations?.find((v) => v.ruleId === "unqualified-not-converted");
			expect(ratingViolation).toBeUndefined();
		});
	});

	describe("Multiple violations per row", () => {
		it("reports multiple violations when a row violates multiple rules", () => {
			const row: QualifiableLead = {
				recordId: "test12",
				company: "", // Missing Company (error)
				email: "", // Missing contact info (warning)
				phone: "",
				rating: "", // Unqualified (info)
			};

			const violations = evaluateRules([row], LEAD_QUALIFICATION_RULES, (r) => r.recordId);
			const rowViolations = violations.get(row.recordId);
			expect(rowViolations?.length).toBe(3);

			const severities = rowViolations?.map((v) => v.severity) ?? [];
			expect(severities).toContain("error");
			expect(severities).toContain("warning");
			expect(severities).toContain("info");
		});
	});

	describe("Rows with no violations", () => {
		it("are absent from the violations map (not present with empty array)", () => {
			const row: QualifiableLead = {
				recordId: "test13",
				company: "Acme Corp",
				email: "test@example.com",
				phone: "555-0101",
				rating: "Hot",
			};

			const violations = evaluateRules([row], LEAD_QUALIFICATION_RULES, (r) => r.recordId);
			expect(violations.has(row.recordId)).toBe(false);
		});
	});
});
