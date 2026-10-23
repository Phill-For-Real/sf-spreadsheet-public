import type { LineItemTemplateRow } from "../types/financialSpread";

/**
 * Hand-authored copy of the Financial_Line_Item__mdt and
 * Spread_Subject_Mapping__mdt data records (see
 * force-app/main/default/customMetadata/) for mock mode, so the
 * "statement type determines which rows render" behavior can be tested and
 * demonstrated without an org. Kept in exact sync with the deployed CMT
 * records' codes/formulas — if one changes, update both.
 */

export const INCOME_STATEMENT_TEMPLATE: LineItemTemplateRow[] = [
	{ statementType: "IncomeStatement", code: "IS_REVENUE_HEADER", label: "Revenue", sortOrder: 10, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "IncomeStatement", code: "NET_REVENUE", label: "Net Revenue", sortOrder: 20, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "IncomeStatement", code: "COGS", label: "Cost of Goods Sold", sortOrder: 30, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "IncomeStatement", code: "GROSS_PROFIT", label: "Gross Profit", sortOrder: 40, indentLevel: 0, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "NET_REVENUE - COGS" },
	{ statementType: "IncomeStatement", code: "OPEX", label: "Operating Expenses", sortOrder: 50, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "IncomeStatement", code: "DandA", label: "Depreciation and Amortization", sortOrder: 60, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "IncomeStatement", code: "NET_INCOME", label: "Net Income", sortOrder: 70, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "GROSS_PROFIT - OPEX - DandA" },
];

export const BALANCE_SHEET_TEMPLATE: LineItemTemplateRow[] = [
	{ statementType: "BalanceSheet", code: "BS_ASSETS_HEADER", label: "Assets", sortOrder: 10, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "BalanceSheet", code: "CASH", label: "Cash and Cash Equivalents", sortOrder: 20, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "AR", label: "Accounts Receivable", sortOrder: 30, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "INVENTORY", label: "Inventory", sortOrder: 40, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "FIXED_ASSETS", label: "Net Fixed Assets", sortOrder: 50, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "TOTAL_ASSETS", label: "Total Assets", sortOrder: 60, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "CASH + AR + INVENTORY + FIXED_ASSETS" },
	{ statementType: "BalanceSheet", code: "BS_LIABILITIES_HEADER", label: "Liabilities", sortOrder: 70, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "BalanceSheet", code: "AP", label: "Accounts Payable", sortOrder: 80, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "LT_DEBT", label: "Long Term Debt", sortOrder: 90, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "TOTAL_LIABILITIES", label: "Total Liabilities", sortOrder: 100, indentLevel: 0, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "AP + LT_DEBT" },
	{ statementType: "BalanceSheet", code: "EQUITY", label: "Owners Equity", sortOrder: 110, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "TOTAL_LIAB_EQUITY", label: "Total Liabilities and Equity", sortOrder: 120, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "TOTAL_LIABILITIES + EQUITY" },
];

/**
 * Key Ratios: a read-only, calculation-only statement whose rows pull from
 * BOTH the Income Statement and Balance Sheet for the same period, using
 * the `PREFIX.CODE` cross-statement formula syntax (see
 * editing/formulaEvaluator.ts's header comment and
 * financialGridColumnBuilder.ts's STATEMENT_PREFIXES). Every row here is a
 * ratio (Is_Calculated__c = true, Is_Editable__c = false) — there is no
 * plain LineItem row to enter, unlike every other statement template, since
 * nothing on this statement is ever directly keyed in.
 *
 * DSCR (Debt Service Coverage Ratio) approximates "cash available to
 * service debt" as Net Income + D&A, divided by the balance sheet's
 * long-term debt as a stand-in for annual debt service (this app has no
 * separate "current portion of long-term debt" or "interest expense" line
 * item yet, so LT_DEBT is the best available proxy — a real lender
 * underwriting model would use scheduled principal + interest instead).
 */
export const KEY_RATIOS_TEMPLATE: LineItemTemplateRow[] = [
	{
		statementType: "KeyRatios",
		code: "DSCR",
		label: "Debt Service Coverage Ratio",
		sortOrder: 10,
		indentLevel: 0,
		rowType: "LineItem",
		isCalculated: true,
		isEditable: false,
		formula: "IS.NET_INCOME + IS.DandA / BS.LT_DEBT",
	},
	{
		statementType: "KeyRatios",
		code: "CURRENT_RATIO",
		label: "Current Ratio",
		sortOrder: 20,
		indentLevel: 0,
		rowType: "LineItem",
		isCalculated: true,
		isEditable: false,
		formula: "BS.CASH + BS.AR + BS.INVENTORY / BS.AP",
	},
	{
		statementType: "KeyRatios",
		code: "DEBT_TO_EQUITY",
		label: "Debt-to-Equity",
		sortOrder: 30,
		indentLevel: 0,
		rowType: "LineItem",
		isCalculated: true,
		isEditable: false,
		formula: "BS.TOTAL_LIABILITIES / BS.EQUITY",
	},
];

export const CRE_CONSTRUCTION_DRAWDOWN_TEMPLATE: LineItemTemplateRow[] = [
	{ statementType: "CRE_Construction_Drawdown", code: "SEC_HARD", label: "Hard Costs (Construction)", sortOrder: 10, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "HC_SITE", label: "02 - Existing Conditions & Site Work", sortOrder: 20, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "HC_CONC", label: "03 - Concrete & Foundations", sortOrder: 30, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "HC_MASON", label: "04 - Masonry & Structural Steel", sortOrder: 40, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "HC_MEP", label: "21-26 - MEP (Mechanical, Electrical, Plumbing)", sortOrder: 50, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "HC_FIN", label: "09 - Interior Finishes", sortOrder: 60, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "HC_TOTAL", label: "Total Hard Costs", sortOrder: 70, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "HC_SITE + HC_CONC + HC_MASON + HC_MEP + HC_FIN" },
	{ statementType: "CRE_Construction_Drawdown", code: "SEC_SOFT", label: "Soft Costs & Professional Fees", sortOrder: 80, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "SC_ARCH", label: "Architectural & Engineering", sortOrder: 90, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "SC_PERMIT", label: "Permits, Licenses & Impact Fees", sortOrder: 100, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "SC_LEGAL", label: "Legal, Title & Insurance", sortOrder: 110, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "SC_DEV", label: "Developer Management Fee", sortOrder: 120, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "SC_TOTAL", label: "Total Soft Costs", sortOrder: 130, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "SC_ARCH + SC_PERMIT + SC_LEGAL + SC_DEV" },
	{ statementType: "CRE_Construction_Drawdown", code: "SEC_CONT", label: "Contingency & Financing Reserves", sortOrder: 140, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "RES_HARD", label: "Hard Cost Contingency", sortOrder: 150, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "RES_SOFT", label: "Soft Cost Contingency", sortOrder: 160, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "RES_INT", label: "Interest Reserve", sortOrder: 170, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "RES_TOTAL", label: "Total Contingency & Reserves", sortOrder: 180, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "RES_HARD + RES_SOFT + RES_INT" },
	{ statementType: "CRE_Construction_Drawdown", code: "SEC_TOTALS", label: "Drawdown Reconciliation", sortOrder: 190, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "TOTAL_COST", label: "Gross Project Costs Incurred", sortOrder: 200, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "HC_TOTAL + SC_TOTAL + RES_TOTAL" },
	{ statementType: "CRE_Construction_Drawdown", code: "RETAIN_RATE", label: "Retainage Withholding Rate (%)", sortOrder: 210, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "RETAIN_HOLD", label: "Retainage Amount Withheld", sortOrder: 220, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "TOTAL_COST * RETAIN_RATE / 100" },
	{ statementType: "CRE_Construction_Drawdown", code: "NET_DRAW", label: "Net Approved Draw Request", sortOrder: 230, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "TOTAL_COST - RETAIN_HOLD" },
	{ statementType: "CRE_Construction_Drawdown", code: "CUMUL_DRAW", label: "Cumulative Disbursements to Date", sortOrder: 240, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "PREV_PERIOD(CUMUL_DRAW) + NET_DRAW" },
];

export const PERSONAL_FINANCIAL_STATEMENT_TEMPLATE: LineItemTemplateRow[] = [
	{ statementType: "PersonalFinancialStatement", code: "PFS_ASSETS_HEADER", label: "Assets", sortOrder: 10, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "PersonalFinancialStatement", code: "PFS_CASH", label: "Cash on Hand and in Banks", sortOrder: 20, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "PersonalFinancialStatement", code: "PFS_REAL_ESTATE", label: "Real Estate Owned", sortOrder: 30, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "PersonalFinancialStatement", code: "PFS_INVESTMENTS", label: "Stocks, Bonds, and Other Investments", sortOrder: 40, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "PersonalFinancialStatement", code: "PFS_TOTAL_ASSETS", label: "Total Assets", sortOrder: 50, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "PFS_CASH + PFS_REAL_ESTATE + PFS_INVESTMENTS" },
	{ statementType: "PersonalFinancialStatement", code: "PFS_LIABILITIES_HEADER", label: "Liabilities", sortOrder: 60, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "PersonalFinancialStatement", code: "PFS_MORTGAGES", label: "Mortgages Payable", sortOrder: 70, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "PersonalFinancialStatement", code: "PFS_OTHER_LIAB", label: "Other Liabilities", sortOrder: 80, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "PersonalFinancialStatement", code: "PFS_TOTAL_LIAB", label: "Total Liabilities", sortOrder: 90, indentLevel: 0, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "PFS_MORTGAGES + PFS_OTHER_LIAB" },
	{ statementType: "PersonalFinancialStatement", code: "PFS_NET_WORTH", label: "Net Worth", sortOrder: 100, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "PFS_TOTAL_ASSETS - PFS_TOTAL_LIAB" },
];

const TEMPLATES_BY_STATEMENT_TYPE: Record<string, LineItemTemplateRow[]> = {
	IncomeStatement: INCOME_STATEMENT_TEMPLATE,
	BalanceSheet: BALANCE_SHEET_TEMPLATE,
	PersonalFinancialStatement: PERSONAL_FINANCIAL_STATEMENT_TEMPLATE,
	KeyRatios: KEY_RATIOS_TEMPLATE,
	CRE_Construction_Drawdown: CRE_CONSTRUCTION_DRAWDOWN_TEMPLATE,
};

/**
 * Mirrors Spread_Subject_Mapping__mdt's data records. KeyRatios is mapped
 * to both subjects (per the feature spec), even though its formulas today
 * only reference IncomeStatement/BalanceSheet codes (via IS./BS. prefixes)
 * — codes that aren't loaded for a Contact spread (which only loads
 * PersonalFinancialStatement). That's handled safely, not silently wrong:
 * an unresolvable cross-statement reference (no matching loaded template)
 * resolves to 0 on both sides of a ratio's "/", so
 * editing/formulaEvaluator.ts's safe-division returns `null` (rendered as
 * "—") rather than a misleading number — see financialGridColumnBuilder.ts.
 */
const APPLICABLE_STATEMENT_TYPES_BY_SUBJECT: Record<string, string[]> = {
	Account: ["IncomeStatement", "BalanceSheet", "KeyRatios"],
	Contact: ["PersonalFinancialStatement", "KeyRatios"],
	Location: ["CRE_Construction_Drawdown"],
};

export function getMockLineItemTemplate(statementType: string): LineItemTemplateRow[] {
	return TEMPLATES_BY_STATEMENT_TYPE[statementType] ?? [];
}

export function getMockApplicableStatementTypes(subjectObjectApiName: string): string[] {
	return APPLICABLE_STATEMENT_TYPES_BY_SUBJECT[subjectObjectApiName] ?? [];
}
