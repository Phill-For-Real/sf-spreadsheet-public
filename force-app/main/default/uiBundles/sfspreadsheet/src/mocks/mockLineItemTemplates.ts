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

export const BORROWING_BASE_CERTIFICATE_TEMPLATE: LineItemTemplateRow[] = [
	{ statementType: "BorrowingBaseCertificate", code: "SEC_AR", label: "Accounts Receivable Collateral", sortOrder: 10, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "AR_GROSS", label: "Gross Accounts Receivable", sortOrder: 20, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "AR_INEL_90", label: "Ineligibles: >90 Days Past Due", sortOrder: 30, indentLevel: 2, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "AR_INEL_CONC", label: "Ineligibles: Customer Concentration", sortOrder: 40, indentLevel: 2, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "AR_INEL_FOR", label: "Ineligibles: Foreign / Cross-border", sortOrder: 50, indentLevel: 2, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "AR_INEL_OTH", label: "Ineligibles: Contra / Intercompany / Other", sortOrder: 60, indentLevel: 2, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "AR_TOT_INEL", label: "Total Ineligible AR", sortOrder: 70, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "AR_INEL_90 + AR_INEL_CONC + AR_INEL_FOR + AR_INEL_OTH" },
	{ statementType: "BorrowingBaseCertificate", code: "AR_ELIG", label: "Net Eligible Accounts Receivable", sortOrder: 80, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "AR_GROSS - AR_TOT_INEL" },
	{ statementType: "BorrowingBaseCertificate", code: "AR_ADV_RATE", label: "AR Advance Rate (%)", sortOrder: 90, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "AR_AVAIL", label: "AR Borrowing Base Availability", sortOrder: 100, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "AR_ELIG + AR_ADV_RATE" },
	{ statementType: "BorrowingBaseCertificate", code: "SEC_INV", label: "Inventory Collateral", sortOrder: 110, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "INV_RAW", label: "Raw Materials Inventory", sortOrder: 120, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "INV_WIP", label: "Work-in-Progress (Ineligible)", sortOrder: 130, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "INV_FG", label: "Finished Goods Inventory", sortOrder: 140, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "INV_ELIG", label: "Net Eligible Inventory", sortOrder: 150, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "INV_RAW + INV_FG" },
	{ statementType: "BorrowingBaseCertificate", code: "INV_ADV_RATE", label: "Inventory Advance Rate (%)", sortOrder: 160, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "INV_CAP", label: "Inventory Availability Sub-Limit", sortOrder: 170, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "INV_AVAIL", label: "Inventory Availability", sortOrder: 180, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "MIN(INV_ELIG + INV_ADV_RATE, INV_CAP)" },
	{ statementType: "BorrowingBaseCertificate", code: "SEC_SUMMARY", label: "Borrowing Base & Facility Reconciliation", sortOrder: 190, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "GROSS_AVAIL", label: "Total Gross Borrowing Base", sortOrder: 200, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "AR_AVAIL + INV_AVAIL" },
	{ statementType: "BorrowingBaseCertificate", code: "FACILITY_LIMIT", label: "Committed Facility Line Limit", sortOrder: 210, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "MAX_AVAIL", label: "Maximum Allowable Availability", sortOrder: 220, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "MIN(GROSS_AVAIL, FACILITY_LIMIT)" },
	{ statementType: "BorrowingBaseCertificate", code: "REVOLVER_DRAW", label: "Less: Current Revolver Principal Drawn", sortOrder: 230, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "LC_LETTERS", label: "Less: Outstanding Letters of Credit (LCs)", sortOrder: 240, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "AVAIL_RESERVES", label: "Less: Bank Reserves / Dilution Reserves", sortOrder: 250, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "TOTAL_OBLIG", label: "Total Facility Obligations", sortOrder: 260, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "REVOLVER_DRAW + LC_LETTERS + AVAIL_RESERVES" },
	{ statementType: "BorrowingBaseCertificate", code: "NET_AVAIL", label: "Net Excess Availability / (Deficit)", sortOrder: 270, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "MAX_AVAIL - TOTAL_OBLIG" },
];

const TEMPLATES_BY_STATEMENT_TYPE: Record<string, LineItemTemplateRow[]> = {
	IncomeStatement: INCOME_STATEMENT_TEMPLATE,
	BalanceSheet: BALANCE_SHEET_TEMPLATE,
	PersonalFinancialStatement: PERSONAL_FINANCIAL_STATEMENT_TEMPLATE,
	KeyRatios: KEY_RATIOS_TEMPLATE,
	BorrowingBaseCertificate: BORROWING_BASE_CERTIFICATE_TEMPLATE,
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
 *
 * BorrowingBaseCertificate is currently mapped to Account only, for
 * Asset-Based Lending (ABL) portfolio monitoring.
 */
const APPLICABLE_STATEMENT_TYPES_BY_SUBJECT: Record<string, string[]> = {
	Account: ["IncomeStatement", "BalanceSheet", "KeyRatios", "BorrowingBaseCertificate"],
	Contact: ["PersonalFinancialStatement", "KeyRatios"],
};

export function getMockLineItemTemplate(statementType: string): LineItemTemplateRow[] {
	return TEMPLATES_BY_STATEMENT_TYPE[statementType] ?? [];
}

export function getMockApplicableStatementTypes(subjectObjectApiName: string): string[] {
	return APPLICABLE_STATEMENT_TYPES_BY_SUBJECT[subjectObjectApiName] ?? [];
}
