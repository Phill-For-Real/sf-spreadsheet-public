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
};

/** Mirrors Spread_Subject_Mapping__mdt's data records. */
const APPLICABLE_STATEMENT_TYPES_BY_SUBJECT: Record<string, string[]> = {
	Account: ["IncomeStatement", "BalanceSheet"],
	Contact: ["PersonalFinancialStatement"],
};

export function getMockLineItemTemplate(statementType: string): LineItemTemplateRow[] {
	return TEMPLATES_BY_STATEMENT_TYPE[statementType] ?? [];
}

export function getMockApplicableStatementTypes(subjectObjectApiName: string): string[] {
	return APPLICABLE_STATEMENT_TYPES_BY_SUBJECT[subjectObjectApiName] ?? [];
}
