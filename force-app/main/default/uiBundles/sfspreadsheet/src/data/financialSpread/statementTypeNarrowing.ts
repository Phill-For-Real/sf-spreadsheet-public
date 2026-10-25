/**
 * Narrows the full set of statement types a subject object CAN have
 * (returned by FinancialSpreadRepository.getApplicableStatementTypes, which
 * is keyed only on objectApiName — see Spread_Subject_Mapping__mdt, which has
 * no category field) down to the ones actually relevant to a given spread's
 * own statementCategory. Applied once, client-side, after the repository
 * call resolves — identically for both the mock and real repositories, so
 * fixing this didn't require a Spread_Subject_Mapping__mdt schema change.
 *
 * Key Ratios is dropped wherever none of its formulas can resolve against
 * what's actually being shown: Asset_Based_Lending has no IS/BS codes to
 * compute DSCR/Current Ratio/Debt-to-Equity from; a spread still under
 * construction has no NOI yet for the CRE ratios; and Guarantor (Contact)
 * spreads only ever load PersonalFinancialStatement, which none of today's
 * Key Ratios formulas reference at all (they're all IS./BS./CRENOI.
 * cross-statement references) — showing it in any of these cases would
 * only ever render blank dashes.
 */

const ACCOUNT_STATEMENT_TYPES_BY_CATEGORY: Record<string, string[]> = {
	Business: ["IncomeStatement", "BalanceSheet", "CashFlowStatement", "KeyRatios"],
	Leveraged_Buyout: ["LBO_CashFlow", "LBO_DebtSchedule", "LBO_ReturnsWaterfall"],
	Asset_Based_Lending: ["BorrowingBaseCertificate", "ABL_NOLV_Waterfall"],
};

const CONTACT_STATEMENT_TYPES_BY_CATEGORY: Record<string, string[]> = {
	Guarantor: ["PersonalFinancialStatement"],
};

const LOCATION_STATEMENT_TYPES_BY_CATEGORY: Record<string, string[]> = {
	CRE_NOI: ["CRE_NOI_Statement", "KeyRatios"],
	CRE_Construction_Drawdown: ["CRE_Construction_Drawdown"],
};

const CATEGORY_MAP_BY_OBJECT: Record<string, Record<string, string[]>> = {
	Account: ACCOUNT_STATEMENT_TYPES_BY_CATEGORY,
	Contact: CONTACT_STATEMENT_TYPES_BY_CATEGORY,
	Location: LOCATION_STATEMENT_TYPES_BY_CATEGORY,
};

/** statementCategory is free-form (no schema-level enum), so an unrecognized value falls back to each object's default rather than narrowing to nothing. */
const DEFAULT_CATEGORY_BY_OBJECT: Record<string, string> = {
	Account: "Business",
	Contact: "Guarantor",
	Location: "CRE_NOI",
};

export function narrowStatementTypesByCategory(statementTypes: string[], subjectObjectApiName: string, statementCategory: string): string[] {
	const categoryMap = CATEGORY_MAP_BY_OBJECT[subjectObjectApiName];
	if (!categoryMap) return statementTypes;

	const resolvedCategory = statementCategory in categoryMap ? statementCategory : DEFAULT_CATEGORY_BY_OBJECT[subjectObjectApiName];
	const allowed = new Set(categoryMap[resolvedCategory]);
	return statementTypes.filter((t) => allowed.has(t));
}
