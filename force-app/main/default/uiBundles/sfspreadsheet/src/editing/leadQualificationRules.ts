import type { RowRule } from "./rowRules";

/**
 * A flat Lead record as loaded from the repository, used for evaluating
 * lead qualification rules. This is NOT SpreadsheetRowData — the rules are
 * pure and React/grid-free, evaluated separately from the UI.
 */
export interface QualifiableLead {
	recordId: string;
	company: unknown;
	email: unknown;
	phone: unknown;
	rating: unknown;
}

/**
 * Rule 1: Missing Company is an error when Company is empty or null.
 */
export const missingCompanyRule: RowRule<QualifiableLead> = {
	id: "missing-company",
	label: "Missing Company",
	severity: "error",
	evaluate: (row) => !row.company || String(row.company).trim() === "",
	message: () => "Company is required",
};

/**
 * Rule 2: Missing Contact Info is a warning when BOTH Email and Phone are empty or null.
 */
export const missingContactInfoRule: RowRule<QualifiableLead> = {
	id: "missing-contact-info",
	label: "Missing Contact Info",
	severity: "warning",
	evaluate: (row) => {
		const email = row.email ? String(row.email).trim() : "";
		const phone = row.phone ? String(row.phone).trim() : "";
		return email === "" && phone === "";
	},
	message: () => "At least email or phone is required",
};

/**
 * Rule 3: Unqualified but not Converted is an info flag when Rating is empty/null
 * (meaning not yet scored).
 */
export const unqualifiedButNotConvertedRule: RowRule<QualifiableLead> = {
	id: "unqualified-not-converted",
	label: "Unqualified but not Converted",
	severity: "info",
	evaluate: (row) => !row.rating || String(row.rating).trim() === "",
	message: () => "Rating not yet assigned",
};

/**
 * All lead qualification rules as a single array for evaluateRules().
 */
export const LEAD_QUALIFICATION_RULES: RowRule<QualifiableLead>[] = [
	missingCompanyRule,
	missingContactInfoRule,
	unqualifiedButNotConvertedRule,
];
