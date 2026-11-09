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
	{ statementType: "IncomeStatement", code: "IS_REVENUE_HEADER", label: "Turnover", sortOrder: 10, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "IncomeStatement", code: "NET_REVENUE", label: "Net Turnover", sortOrder: 20, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "IncomeStatement", code: "COGS", label: "Cost of Goods Sold", sortOrder: 30, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "IncomeStatement", code: "GROSS_PROFIT", label: "Gross Profit", sortOrder: 40, indentLevel: 0, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "NET_REVENUE - COGS" },
	{ statementType: "IncomeStatement", code: "OPEX", label: "Operating Expenses", sortOrder: 50, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "IncomeStatement", code: "EBITDA", label: "EBITDA", sortOrder: 55, indentLevel: 0, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "GROSS_PROFIT - OPEX" },
	{ statementType: "IncomeStatement", code: "DandA", label: "Depreciation and Amortization", sortOrder: 60, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "IncomeStatement", code: "EBIT", label: "EBIT", sortOrder: 63, indentLevel: 0, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "EBITDA - DandA" },
	{ statementType: "IncomeStatement", code: "INTEREST_EXPENSE", label: "Interest Expense", sortOrder: 65, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "IncomeStatement", code: "OTHER_NONOPERATING", label: "Other Non-Operating Income/(Expense)", sortOrder: 67, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "IncomeStatement", code: "PROFIT_BEFORE_TAX", label: "Profit Before Tax", sortOrder: 68, indentLevel: 0, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "EBIT - INTEREST_EXPENSE + OTHER_NONOPERATING" },
	{ statementType: "IncomeStatement", code: "INCOME_TAX", label: "Income Tax", sortOrder: 69, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "IncomeStatement", code: "NET_INCOME", label: "Profit for the Year", sortOrder: 70, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "PROFIT_BEFORE_TAX - INCOME_TAX" },
];

export const BALANCE_SHEET_TEMPLATE: LineItemTemplateRow[] = [
	{ statementType: "BalanceSheet", code: "BS_ASSETS_HEADER", label: "Assets", sortOrder: 10, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "BalanceSheet", code: "CASH", label: "Cash and Cash Equivalents", sortOrder: 20, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "AR", label: "Trade Debtors", sortOrder: 30, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "INVENTORY", label: "Stock", sortOrder: 40, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "OTHER_CURRENT_ASSETS", label: "Other Current Assets", sortOrder: 45, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "CURRENT_ASSETS", label: "Total Current Assets", sortOrder: 47, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "CASH + AR + INVENTORY + OTHER_CURRENT_ASSETS" },
	{ statementType: "BalanceSheet", code: "FIXED_ASSETS", label: "Net Fixed Assets", sortOrder: 50, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "TOTAL_ASSETS", label: "Total Assets", sortOrder: 60, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "CASH + AR + INVENTORY + OTHER_CURRENT_ASSETS + FIXED_ASSETS" },
	{ statementType: "BalanceSheet", code: "BS_LIABILITIES_HEADER", label: "Liabilities", sortOrder: 70, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "BalanceSheet", code: "AP", label: "Trade Creditors", sortOrder: 80, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "SHORT_TERM_DEBT", label: "Short-Term Debt", sortOrder: 82, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "CURRENT_LT_DEBT", label: "Current Portion of Long-Term Debt", sortOrder: 84, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "ACCRUED_LIABILITIES", label: "Accrued Liabilities", sortOrder: 86, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "TAX_PAYABLE", label: "Tax Payable", sortOrder: 88, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "CURRENT_LIABILITIES", label: "Total Current Liabilities", sortOrder: 89, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "AP + SHORT_TERM_DEBT + CURRENT_LT_DEBT + ACCRUED_LIABILITIES + TAX_PAYABLE" },
	{ statementType: "BalanceSheet", code: "LT_DEBT", label: "Long Term Debt", sortOrder: 90, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "TOTAL_LIABILITIES", label: "Total Liabilities", sortOrder: 100, indentLevel: 0, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "CURRENT_LIABILITIES + LT_DEBT" },
	{ statementType: "BalanceSheet", code: "EQUITY", label: "Shareholders' Funds", sortOrder: 110, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "TOTAL_LIAB_EQUITY", label: "Total Liabilities and Equity", sortOrder: 120, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "TOTAL_LIABILITIES + EQUITY" },
	{ statementType: "BalanceSheet", code: "BS_DIFFERENCE", label: "Balance Sheet Difference Check", sortOrder: 125, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "TOTAL_ASSETS - TOTAL_LIAB_EQUITY" },
	{ statementType: "BalanceSheet", code: "CASH_INTEREST", label: "Cash Interest (Period)", sortOrder: 130, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "SCHEDULED_PRINCIPAL", label: "Scheduled Principal (Period)", sortOrder: 140, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BalanceSheet", code: "DEBT_SERVICE", label: "Total Debt Service (Period)", sortOrder: 150, indentLevel: 0, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "CASH_INTEREST + SCHEDULED_PRINCIPAL" },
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
 * DSCR (Debt Service Coverage Ratio) is Net Income + D&A, divided by
 * BS.DEBT_SERVICE — a real period debt-service figure (BS.CASH_INTEREST +
 * BS.SCHEDULED_PRINCIPAL for that period), not a debt BALANCE — see FS-01
 * and docs/financial-spreading/business-statements-contract.md section 5.
 * (An earlier version of this ratio divided by BS.LT_DEBT, a balance, as a
 * stand-in for period debt service; that was the confirmed FS-01 defect.)
 *
 * CURRENT_RATIO uses BS.CURRENT_ASSETS / BS.CURRENT_LIABILITIES — both real
 * subtotals now that the Balance Sheet has a complete current-asset and
 * current-liability section (FS-02), not the former AP-only proxy.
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
		formula: "IS.NET_INCOME + IS.DandA / BS.DEBT_SERVICE",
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
		formula: "BS.CURRENT_ASSETS / BS.CURRENT_LIABILITIES",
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
		// FS-01 fix: debt-only numerator (interest-bearing debt), not
		// BS.TOTAL_LIABILITIES (which also included trade payables/accruals,
		// not a "debt" figure despite the ratio's own name).
		formula: "BS.LT_DEBT + BS.SHORT_TERM_DEBT + BS.CURRENT_LT_DEBT / BS.EQUITY",
	},
	{
		statementType: "KeyRatios",
		code: "CRE_DSCR",
		label: "CRE Debt Service Coverage Ratio",
		sortOrder: 40,
		indentLevel: 0,
		rowType: "LineItem",
		isCalculated: true,
		isEditable: false,
		// FS-10 fix (A10): CRENOI.PROPERTY_DEBT_SVC replaces BS.LT_DEBT (a Business-only
		// balance, never populated for a Location subject) — see cre-noi-contract.md section 1.
		formula: "CRENOI.NOI / CRENOI.PROPERTY_DEBT_SVC",
	},
	{
		statementType: "KeyRatios",
		code: "DEBT_YIELD",
		label: "Debt Yield %",
		sortOrder: 50,
		indentLevel: 0,
		rowType: "LineItem",
		isCalculated: true,
		isEditable: false,
		formula: "CRENOI.NOI / CRENOI.SECURED_DEBT_BAL",
	},
	{
		statementType: "KeyRatios",
		code: "CAP_RATE",
		label: "Capitalization Rate %",
		sortOrder: 60,
		indentLevel: 0,
		rowType: "LineItem",
		isCalculated: true,
		isEditable: false,
		formula: "CRENOI.NOI / CRENOI.PROPERTY_VALUE",
	},
	{
		statementType: "KeyRatios",
		code: "OER",
		label: "Operating Expense Ratio",
		sortOrder: 70,
		indentLevel: 0,
		rowType: "LineItem",
		isCalculated: true,
		isEditable: false,
		formula: "CRENOI.TOTAL_OPEX / CRENOI.EGI",
	},
];

/**
 * CRE_NOI_Statement: Commercial Real Estate Net Operating Income statement
 * template with Revenue, Operating Expenses, NOI, and Capital Costs sections.
 * Used for property/location underwriting with rent roll aggregation and
 * consolidation across building hierarchies.
 */
export const CRE_NOI_STATEMENT_TEMPLATE: LineItemTemplateRow[] = [
	{ statementType: "CRE_NOI_Statement", code: "SEC_REV", label: "Operating Revenues", sortOrder: 10, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "REV_GPR", label: "Gross Potential Rent (GPR)", sortOrder: 20, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: null, isDetailAggregated: true },
	{ statementType: "CRE_NOI_Statement", code: "REV_REIMB", label: "Tenant Expense Reimbursements (NNN)", sortOrder: 30, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "REV_OTHER", label: "Other Income (Parking, Storage)", sortOrder: 40, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "REV_GROSS", label: "Total Potential Gross Income", sortOrder: 50, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "REV_GPR + REV_REIMB + REV_OTHER" },
	{ statementType: "CRE_NOI_Statement", code: "VAC_CREDIT", label: "Less: Vacancy & Credit Loss", sortOrder: 60, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "CONCESS", label: "Less: Concessions & Free Rent", sortOrder: 70, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "EGI", label: "Effective Gross Income (EGI)", sortOrder: 80, indentLevel: 0, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "REV_GROSS - VAC_CREDIT - CONCESS" },
	{ statementType: "CRE_NOI_Statement", code: "SEC_OPEX", label: "Operating Expenses", sortOrder: 90, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "EXP_TAX", label: "Real Estate Taxes", sortOrder: 100, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "EXP_INS", label: "Property Insurance", sortOrder: 110, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "EXP_UTIL", label: "Utilities (Electric, Water, Gas)", sortOrder: 120, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "EXP_MAINT", label: "Repairs, Maintenance & Janitorial", sortOrder: 130, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "EXP_MGMT", label: "Property Management Fees", sortOrder: 140, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "EXP_GA", label: "General & Administrative", sortOrder: 150, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "TOTAL_OPEX", label: "Total Operating Expenses", sortOrder: 160, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "EXP_TAX + EXP_INS + EXP_UTIL + EXP_MAINT + EXP_MGMT + EXP_GA" },
	{ statementType: "CRE_NOI_Statement", code: "NOI", label: "Net Operating Income (NOI)", sortOrder: 170, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "EGI - TOTAL_OPEX" },
	{ statementType: "CRE_NOI_Statement", code: "SEC_CAP", label: "Capital Costs & Reserves", sortOrder: 180, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "CAP_REPLACE", label: "Replacement Reserves", sortOrder: 190, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "CAP_TI", label: "Tenant Improvements (TI)", sortOrder: 200, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "CAP_LC", label: "Leasing Commissions (LC)", sortOrder: 210, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "CAP_EX", label: "Capital Additions & Replacements", sortOrder: 220, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "TOTAL_CAP", label: "Total Capital Costs", sortOrder: 230, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "CAP_REPLACE + CAP_TI + CAP_LC + CAP_EX" },
	{ statementType: "CRE_NOI_Statement", code: "NCF", label: "Net Cash Flow (NCF / Below-the-line)", sortOrder: 240, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "NOI - TOTAL_CAP" },
	// FS-10 fix (A10): explicit, visible CRE funding/valuation panel, replacing the
	// hidden dependency on BS.LT_DEBT/BS.FIXED_ASSETS (Business-only fields a
	// Location subject never populates) — see docs/financial-spreading/cre-noi-contract.md.
	{ statementType: "CRE_NOI_Statement", code: "SEC_FUNDING", label: "Funding and Valuation", sortOrder: 250, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "PROPERTY_VALUE", label: "Property Value", sortOrder: 260, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "SECURED_DEBT_BAL", label: "Secured Debt Balance", sortOrder: 270, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_NOI_Statement", code: "PROPERTY_DEBT_SVC", label: "Period Debt Service (Principal + Interest)", sortOrder: 280, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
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
	{ statementType: "CRE_Construction_Drawdown", code: "TOTAL_COST", label: "Gross Project Costs Incurred", sortOrder: 200, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "HC_TOTAL + SC_TOTAL" },
	{ statementType: "CRE_Construction_Drawdown", code: "RETAIN_RATE", label: "Retainage Withholding Rate (%)", sortOrder: 210, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CRE_Construction_Drawdown", code: "RETAIN_HOLD", label: "Retainage Amount Withheld", sortOrder: 220, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "TOTAL_COST * RETAIN_RATE" },
	{ statementType: "CRE_Construction_Drawdown", code: "NET_DRAW", label: "Net Approved Draw Request", sortOrder: 230, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "TOTAL_COST - RETAIN_HOLD" },
	// FS-16 fix: no longer PREV_PERIOD(CUMUL_DRAW) + NET_DRAW (that chained an
	// APPROVED figure forward every period, so approval alone inflated
	// cumulative disbursements — AT-030's exact defect). formula is now null
	// because the real fix is Construction_Draw_Item__c.Draw_Paid__c summed
	// across paid periods (see src/editing/constructionDrawdown.ts's
	// calculateCumulativeDrawPaid, and construction-drawdown-contract.md §2) —
	// NOT isDetailAggregated, since that flag's one existing meaning
	// (evaluateRowForPeriod's detail-aggregation branch) sums
	// Financial_Detail_Item__c rows specifically, a different object than
	// Construction_Draw_Item__c; setting it here would make the live grid read
	// the wrong source. isCalculated stays true (this is still a read-only,
	// non-editable Total row) but there is no wiring yet that populates its
	// value from Construction_Draw_Item__c — no GraphQL query or repository
	// method for that object exists in this codebase yet (confirmed via
	// grep — zero references outside its own schema files and this fix's new
	// test). Until that data-fetch layer is built, this cell renders blank in
	// the live grid, which is correct: a cleared formula with no replacement
	// wiring is an honest "not yet computed," not a silent revert to the old
	// wrong number.
	{ statementType: "CRE_Construction_Drawdown", code: "CUMUL_DRAW", label: "Cumulative Disbursements to Date", sortOrder: 240, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: null },
];

export const PERSONAL_FINANCIAL_STATEMENT_TEMPLATE: LineItemTemplateRow[] = [
	{ statementType: "PersonalFinancialStatement", code: "PFS_ASSETS_HEADER", label: "Assets", sortOrder: 10, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "PersonalFinancialStatement", code: "PFS_CASH", label: "Cash at Bank and in Hand", sortOrder: 20, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "PersonalFinancialStatement", code: "PFS_REAL_ESTATE", label: "Real Estate Owned", sortOrder: 30, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: null, isDetailAggregated: true },
	{ statementType: "PersonalFinancialStatement", code: "PFS_INVESTMENTS", label: "Stocks, Bonds, and Other Investments", sortOrder: 40, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: null, isDetailAggregated: true },
	{ statementType: "PersonalFinancialStatement", code: "PFS_TOTAL_ASSETS", label: "Total Assets", sortOrder: 50, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "PFS_CASH + PFS_REAL_ESTATE + PFS_INVESTMENTS" },
	{ statementType: "PersonalFinancialStatement", code: "PFS_LIABILITIES_HEADER", label: "Liabilities", sortOrder: 60, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "PersonalFinancialStatement", code: "PFS_MORTGAGES", label: "Mortgages Payable", sortOrder: 70, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "PersonalFinancialStatement", code: "PFS_OTHER_LIAB", label: "Other Liabilities", sortOrder: 80, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "PersonalFinancialStatement", code: "PFS_TOTAL_LIAB", label: "Total Liabilities", sortOrder: 90, indentLevel: 0, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "PFS_MORTGAGES + PFS_OTHER_LIAB" },
	{ statementType: "PersonalFinancialStatement", code: "PFS_NET_WORTH", label: "Net Worth", sortOrder: 100, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "PFS_TOTAL_ASSETS - PFS_TOTAL_LIAB" },
];

/**
 * LBO Cash Flow Statement: Free cash flow available for debt service (FCFADS)
 */
export const LBO_CASH_FLOW_TEMPLATE: LineItemTemplateRow[] = [
	{ statementType: "LBO_CashFlow", code: "LBO_CF_REVENUE_HEADER", label: "Revenue", sortOrder: 10, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "LBO_CashFlow", code: "REV", label: "Total Revenue", sortOrder: 20, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_CashFlow", code: "LBO_CF_EBITDA_HEADER", label: "EBITDA", sortOrder: 30, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "LBO_CashFlow", code: "EBITDA", label: "Adjusted EBITDA", sortOrder: 40, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_CashFlow", code: "LBO_CF_DEDUCTIONS_HEADER", label: "Deductions from EBITDA", sortOrder: 50, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "LBO_CashFlow", code: "LESS_CAPEX", label: "Less: Capital Expenditures", sortOrder: 60, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_CashFlow", code: "LESS_NWC", label: "Less: Net Working Capital Investment", sortOrder: 70, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_CashFlow", code: "LESS_TAXES", label: "Less: Cash Taxes Paid", sortOrder: 80, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_CashFlow", code: "FCF_UNLEVERED", label: "Free Cash Flow Available for Debt Service (FCFADS)", sortOrder: 90, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "EBITDA - LESS_CAPEX - LESS_NWC - LESS_TAXES" },
];

/**
 * LBO Debt Schedule & Paydown Waterfall: Multi-tranche debt paydown and interest tracking
 */
export const LBO_DEBT_SCHEDULE_TEMPLATE: LineItemTemplateRow[] = [
	{ statementType: "LBO_DebtSchedule", code: "LBO_DS_REVOLVER_HEADER", label: "Revolving Credit Facility", sortOrder: 10, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "LBO_DebtSchedule", code: "REVOLVER_BEG_BAL", label: "Beginning Balance", sortOrder: 20, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_DebtSchedule", code: "REVOLVER_DRAW_PAYDOWN", label: "Draw/(Paydown)", sortOrder: 30, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_DebtSchedule", code: "REVOLVER_END_BAL", label: "Ending Balance", sortOrder: 40, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "REVOLVER_BEG_BAL + REVOLVER_DRAW_PAYDOWN" },
	{ statementType: "LBO_DebtSchedule", code: "REVOLVER_INTEREST", label: "Interest Expense", sortOrder: 50, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },

	{ statementType: "LBO_DebtSchedule", code: "LBO_DS_TLA_HEADER", label: "Senior Term Loan A (TLA)", sortOrder: 60, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "LBO_DebtSchedule", code: "TLA_BEG_BAL", label: "Beginning Balance", sortOrder: 70, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_DebtSchedule", code: "TLA_MANDATORY_AMORT", label: "Mandatory Amortization", sortOrder: 80, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_DebtSchedule", code: "TLA_SWEEP_PAYDOWN", label: "Excess Cash Sweep Paydown", sortOrder: 90, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_DebtSchedule", code: "TLA_END_BAL", label: "Ending Balance", sortOrder: 100, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "TLA_BEG_BAL - TLA_MANDATORY_AMORT - TLA_SWEEP_PAYDOWN" },
	{ statementType: "LBO_DebtSchedule", code: "TLA_INTEREST", label: "Interest Expense", sortOrder: 110, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },

	{ statementType: "LBO_DebtSchedule", code: "LBO_DS_TLB_HEADER", label: "Term Loan B (TLB)", sortOrder: 120, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "LBO_DebtSchedule", code: "TLB_BEG_BAL", label: "Beginning Balance", sortOrder: 130, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_DebtSchedule", code: "TLB_MANDATORY_AMORT", label: "Mandatory Amortization", sortOrder: 140, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_DebtSchedule", code: "TLB_SWEEP_PAYDOWN", label: "Cash Sweep Paydown", sortOrder: 150, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_DebtSchedule", code: "TLB_END_BAL", label: "Ending Balance", sortOrder: 160, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "TLB_BEG_BAL - TLB_MANDATORY_AMORT - TLB_SWEEP_PAYDOWN" },
	{ statementType: "LBO_DebtSchedule", code: "TLB_INTEREST", label: "Interest Expense", sortOrder: 170, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },

	{ statementType: "LBO_DebtSchedule", code: "LBO_DS_MEZZ_HEADER", label: "Subordinated / Mezzanine Notes", sortOrder: 180, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "LBO_DebtSchedule", code: "MEZZ_BEG_BAL", label: "Beginning Balance", sortOrder: 190, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_DebtSchedule", code: "MEZZ_PIK_INTEREST", label: "Payment-in-Kind (PIK) Interest", sortOrder: 200, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_DebtSchedule", code: "MEZZ_CASH_PAYDOWN", label: "Cash Paydown", sortOrder: 210, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_DebtSchedule", code: "MEZZ_END_BAL", label: "Ending Balance", sortOrder: 220, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "MEZZ_BEG_BAL + MEZZ_PIK_INTEREST - MEZZ_CASH_PAYDOWN" },

	{ statementType: "LBO_DebtSchedule", code: "LBO_DS_SUMMARY_HEADER", label: "Summary", sortOrder: 230, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "LBO_DebtSchedule", code: "TOTAL_MANDATORY_AMORT", label: "Total Mandatory Amortization", sortOrder: 240, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "TLA_MANDATORY_AMORT + TLB_MANDATORY_AMORT" },
	{ statementType: "LBO_DebtSchedule", code: "TOTAL_CASH_INTEREST", label: "Total Cash Interest Expense", sortOrder: 250, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "REVOLVER_INTEREST + TLA_INTEREST + TLB_INTEREST" },
	{ statementType: "LBO_DebtSchedule", code: "FCF_POST_MANDATORY", label: "FCF After Mandatory Amort & Interest", sortOrder: 260, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "LBO.FCF_UNLEVERED - TOTAL_MANDATORY_AMORT - TOTAL_CASH_INTEREST" },
	{ statementType: "LBO_DebtSchedule", code: "TOTAL_DEBT_ENDING", label: "Total Debt Ending Balance", sortOrder: 270, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "REVOLVER_END_BAL + TLA_END_BAL + TLB_END_BAL + MEZZ_END_BAL" },
];

/**
 * LBO Returns Waterfall: Exit valuation and sponsor returns (MOIC, IRR)
 */
export const LBO_RETURNS_WATERFALL_TEMPLATE: LineItemTemplateRow[] = [
	{ statementType: "LBO_ReturnsWaterfall", code: "LBO_RW_EXIT_HEADER", label: "Exit Valuation", sortOrder: 10, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "LBO_ReturnsWaterfall", code: "EXIT_EBITDA", label: "Final Period EBITDA", sortOrder: 20, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_ReturnsWaterfall", code: "EXIT_MULTIPLE", label: "Exit EV/EBITDA Multiple", sortOrder: 30, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_ReturnsWaterfall", code: "ENTERPRISE_VAL", label: "Enterprise Value", sortOrder: 40, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "EXIT_EBITDA * EXIT_MULTIPLE" },

	{ statementType: "LBO_ReturnsWaterfall", code: "LBO_RW_NETDEBT_HEADER", label: "Less: Net Debt at Exit", sortOrder: 50, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "LBO_ReturnsWaterfall", code: "LESS_TOTAL_DEBT", label: "Total Debt at Exit", sortOrder: 60, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "LBO_DS.TOTAL_DEBT_ENDING" },
	{ statementType: "LBO_ReturnsWaterfall", code: "PLUS_CASH", label: "Plus: Cash Balance at Exit", sortOrder: 70, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "LBO_ReturnsWaterfall", code: "NET_DEBT", label: "Net Debt", sortOrder: 80, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "LESS_TOTAL_DEBT - PLUS_CASH" },

	{ statementType: "LBO_ReturnsWaterfall", code: "LBO_RW_EQUITY_HEADER", label: "Sponsor Equity Value", sortOrder: 90, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "LBO_ReturnsWaterfall", code: "ENDING_EQUITY", label: "Ending Sponsor Equity Value", sortOrder: 100, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "ENTERPRISE_VAL - NET_DEBT" },
	{ statementType: "LBO_ReturnsWaterfall", code: "ENTRY_EQUITY", label: "Entry Sponsor Equity Invested (Period 0)", sortOrder: 110, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },

	{ statementType: "LBO_ReturnsWaterfall", code: "LBO_RW_METRICS_HEADER", label: "Investment Returns", sortOrder: 120, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "LBO_ReturnsWaterfall", code: "MOIC", label: "Multiple on Invested Capital (MOIC)", sortOrder: 130, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "ENDING_EQUITY / ENTRY_EQUITY" },
	{ statementType: "LBO_ReturnsWaterfall", code: "SPONSOR_IRR", label: "Sponsor IRR (%)", sortOrder: 140, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "IRR(MOIC)" },
];

/**
 * Borrowing Base Certificate: Asset-Based Lending (ABL) collateral
 * availability monitoring (Accounts Receivable + Inventory collateral,
 * advance rates, facility reconciliation).
 */
/**
 * Statement of Cash Flows (indirect method): automatically derived from the
 * Income Statement and Balance Sheet for the same periods. No user entry —
 * every row is calculated from period-over-period Balance Sheet deltas plus
 * Income Statement figures, using the indirect method structure:
 * CFO (Net Income + D&A + working capital changes) + CFI (CapEx) + CFF (debt/equity changes)
 * = Net Change in Cash, which ties to the Balance Sheet's cash tie-out.
 */
export const CASH_FLOW_STATEMENT_TEMPLATE: LineItemTemplateRow[] = [
	{ statementType: "CashFlowStatement", code: "CF_OPERATING_HEADER", label: "Cash Flow from Operations", sortOrder: 10, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "CashFlowStatement", code: "CF_NET_INCOME", label: "Net Income", sortOrder: 20, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "IS.NET_INCOME" },
	{ statementType: "CashFlowStatement", code: "CF_ADD_DandA", label: "Add: Depreciation & Amortization", sortOrder: 30, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "IS.DandA" },
	{ statementType: "CashFlowStatement", code: "CF_CHG_AR", label: "Less: Increase/(Decrease) in AR", sortOrder: 40, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "PREV_PERIOD(BS.AR) - BS.AR" },
	{ statementType: "CashFlowStatement", code: "CF_CHG_INV", label: "Less: Increase/(Decrease) in Inventory", sortOrder: 50, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "PREV_PERIOD(BS.INVENTORY) - BS.INVENTORY" },
	{ statementType: "CashFlowStatement", code: "CF_CHG_AP", label: "Add: Increase/(Decrease) in AP", sortOrder: 60, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "BS.AP - PREV_PERIOD(BS.AP)" },
	{ statementType: "CashFlowStatement", code: "CF_OPERATING", label: "Net Cash from Operations", sortOrder: 70, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "CF_NET_INCOME + CF_ADD_DandA + CF_CHG_AR + CF_CHG_INV + CF_CHG_AP" },
	{ statementType: "CashFlowStatement", code: "CF_INVESTING_HEADER", label: "Cash Flow from Investing", sortOrder: 80, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	// FS-04 fix: actual cash capex/disposal proceeds, not a derived net-fixed-asset
	// balance delta (which wrongly counted a depreciation-only decrease as investing cash).
	{ statementType: "CashFlowStatement", code: "CASH_CAPEX", label: "Cash Capital Expenditures", sortOrder: 81, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CashFlowStatement", code: "ASSET_SALE_PROCEEDS", label: "Proceeds from Asset Disposals", sortOrder: 83, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CashFlowStatement", code: "CF_CAPEX", label: "Capital Expenditures (Fixed Assets)", sortOrder: 90, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "ASSET_SALE_PROCEEDS - CASH_CAPEX" },
	{ statementType: "CashFlowStatement", code: "CF_INVESTING", label: "Net Cash from Investing", sortOrder: 100, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "CF_CAPEX" },
	{ statementType: "CashFlowStatement", code: "CF_FINANCING_HEADER", label: "Cash Flow from Financing", sortOrder: 110, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "CashFlowStatement", code: "CF_CHG_LT_DEBT", label: "Proceeds/(Repayment) of Long-Term Debt", sortOrder: 120, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "BS.LT_DEBT - PREV_PERIOD(BS.LT_DEBT)" },
	// FS-05 fix: actual owner cash contributions/distributions, not the whole
	// equity-balance delta (which wrongly counted retained-earnings movement as financing cash).
	{ statementType: "CashFlowStatement", code: "EQUITY_CONTRIBUTIONS", label: "Owner Cash Contributions", sortOrder: 125, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CashFlowStatement", code: "DISTRIBUTIONS", label: "Distributions to Owners", sortOrder: 127, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "CashFlowStatement", code: "CF_CHG_EQUITY", label: "Equity Contributions/(Distributions)", sortOrder: 130, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "EQUITY_CONTRIBUTIONS - DISTRIBUTIONS" },
	{ statementType: "CashFlowStatement", code: "CF_FINANCING", label: "Net Cash from Financing", sortOrder: 140, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "CF_CHG_LT_DEBT + CF_CHG_EQUITY" },
	{ statementType: "CashFlowStatement", code: "CF_NET_CHANGE_HEADER", label: "Cash Reconciliation", sortOrder: 150, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "CashFlowStatement", code: "CF_BEGINNING_CASH", label: "Cash at Beginning of Period", sortOrder: 160, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "PREV_PERIOD(BS.CASH)" },
	{ statementType: "CashFlowStatement", code: "CF_NET_CHANGE", label: "Net Change in Cash", sortOrder: 170, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "CF_OPERATING + CF_INVESTING + CF_FINANCING" },
	{ statementType: "CashFlowStatement", code: "CF_ENDING_CASH", label: "Cash at End of Period", sortOrder: 180, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "CF_BEGINNING_CASH + CF_NET_CHANGE" },
	{ statementType: "CashFlowStatement", code: "CF_TIE_OUT_CHECK", label: "Tie-Out: Balance Sheet Cash (check)", sortOrder: 190, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "BS.CASH" },
	// FS-07 fix: CF_TIE_OUT_CHECK above is kept as a reference display (it was
	// never a real reconciliation, just BS.CASH echoed back) — this is the
	// actual difference check, with an explicit pass/fail state a scale-aware
	// tolerance can gate approval on, instead of a bare reference value being
	// silently treated as a passed tie-out.
	{ statementType: "CashFlowStatement", code: "CASH_DIFFERENCE", label: "Cash Difference Check", sortOrder: 195, indentLevel: 1, rowType: "LineItem", isCalculated: true, isEditable: false, formula: "CF_ENDING_CASH - BS.CASH" },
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
	{ statementType: "BorrowingBaseCertificate", code: "AR_AVAIL", label: "AR Borrowing Base Availability", sortOrder: 100, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "AR_ELIG * AR_ADV_RATE" },
	{ statementType: "BorrowingBaseCertificate", code: "SEC_INV", label: "Inventory Collateral", sortOrder: 110, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "INV_RAW", label: "Raw Materials Inventory", sortOrder: 120, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "INV_WIP", label: "Work-in-Progress (Ineligible)", sortOrder: 130, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "INV_FG", label: "Finished Goods Inventory", sortOrder: 140, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "INV_ELIG", label: "Net Eligible Inventory", sortOrder: 150, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "INV_RAW + INV_FG" },
	{ statementType: "BorrowingBaseCertificate", code: "INV_ADV_RATE", label: "Inventory Advance Rate (%)", sortOrder: 160, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "INV_CAP", label: "Inventory Availability Sub-Limit", sortOrder: 170, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "BorrowingBaseCertificate", code: "INV_AVAIL", label: "Inventory Availability", sortOrder: 180, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "MIN(INV_ELIG * INV_ADV_RATE, INV_CAP)" },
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

/**
 * ABL_NOLV_Waterfall: Asset-Based Lending Dilution & Liquidation Value Waterfall.
 * Models distressed liquidation scenarios with inventory-based collateral recovery
 * net of auctioneer fees, carve-outs, and administrative wind-down expenses.
 * Complements BorrowingBaseCertificate (going-concern borrowing base) with
 * stressed recovery analysis.
 */
export const ABL_NOLV_WATERFALL_TEMPLATE: LineItemTemplateRow[] = [
	{ statementType: "ABL_NOLV_Waterfall", code: "SEC_INV_SOURCE", label: "Inventory Sources", sortOrder: 10, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "ABL_NOLV_Waterfall", code: "INV_RAW", label: "Raw Materials Inventory", sortOrder: 20, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "ABL_NOLV_Waterfall", code: "INV_WIP", label: "Work-in-Progress (Ineligible)", sortOrder: 30, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "ABL_NOLV_Waterfall", code: "INV_FG", label: "Finished Goods Inventory", sortOrder: 40, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },

	{ statementType: "ABL_NOLV_Waterfall", code: "SEC_LIQ_RATES", label: "Liquidation Value Rates (%)", sortOrder: 50, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "ABL_NOLV_Waterfall", code: "OLV_RAW_PCT", label: "Raw Materials OLV Rate (%)", sortOrder: 60, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "ABL_NOLV_Waterfall", code: "OLV_WIP_PCT", label: "WIP OLV Rate (%)", sortOrder: 70, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "ABL_NOLV_Waterfall", code: "OLV_FG_PCT", label: "Finished Goods OLV Rate (%)", sortOrder: 80, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "ABL_NOLV_Waterfall", code: "NOLV_RAW_PCT", label: "Raw Materials NOLV Rate (%)", sortOrder: 90, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "ABL_NOLV_Waterfall", code: "NOLV_WIP_PCT", label: "WIP NOLV Rate (%)", sortOrder: 100, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "ABL_NOLV_Waterfall", code: "NOLV_FG_PCT", label: "Finished Goods NOLV Rate (%)", sortOrder: 110, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },

	{ statementType: "ABL_NOLV_Waterfall", code: "SEC_GROSS_LIQ", label: "Gross Liquidation Value", sortOrder: 120, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "ABL_NOLV_Waterfall", code: "GROSS_RAW_LIQ", label: "Raw Materials Gross Liquidation Value", sortOrder: 130, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "INV_RAW * OLV_RAW_PCT" },
	{ statementType: "ABL_NOLV_Waterfall", code: "GROSS_WIP_LIQ", label: "WIP Gross Liquidation Value", sortOrder: 140, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "INV_WIP * OLV_WIP_PCT" },
	{ statementType: "ABL_NOLV_Waterfall", code: "GROSS_FG_LIQ", label: "Finished Goods Gross Liquidation Value", sortOrder: 150, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "INV_FG * OLV_FG_PCT" },
	{ statementType: "ABL_NOLV_Waterfall", code: "TOTAL_GROSS_LIQ", label: "Total Gross Liquidation Proceeds", sortOrder: 160, indentLevel: 0, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "GROSS_RAW_LIQ + GROSS_WIP_LIQ + GROSS_FG_LIQ" },

	{ statementType: "ABL_NOLV_Waterfall", code: "SEC_FEES_DEDUCTS", label: "Less: Fees, Carve-outs & Administrative Expenses", sortOrder: 170, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "ABL_NOLV_Waterfall", code: "AUCTIONEER_FEE_PCT", label: "Auctioneer Commission Rate (%)", sortOrder: 180, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "ABL_NOLV_Waterfall", code: "AUCTIONEER_FEE_AMT", label: "Auctioneer Commission Amount", sortOrder: 190, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "TOTAL_GROSS_LIQ * AUCTIONEER_FEE_PCT" },
	{ statementType: "ABL_NOLV_Waterfall", code: "CARVEOUT_AMOUNT", label: "Carve-outs / Liens (Landlord, Mechanics, etc.)", sortOrder: 200, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "ABL_NOLV_Waterfall", code: "ADMIN_EXPENSES", label: "Administrative & Wind-down Expenses", sortOrder: 210, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
	{ statementType: "ABL_NOLV_Waterfall", code: "TOTAL_DEDUCTIONS", label: "Total Deductions", sortOrder: 220, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "AUCTIONEER_FEE_AMT + CARVEOUT_AMOUNT + ADMIN_EXPENSES" },

	{ statementType: "ABL_NOLV_Waterfall", code: "SEC_NET_COLLATERAL", label: "Net Collateral Recovery by Category", sortOrder: 230, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "ABL_NOLV_Waterfall", code: "NET_RAW_RECOVERY", label: "Raw Materials Net Recovery Value", sortOrder: 240, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "INV_RAW * NOLV_RAW_PCT" },
	{ statementType: "ABL_NOLV_Waterfall", code: "NET_WIP_RECOVERY", label: "WIP Net Recovery Value", sortOrder: 250, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "INV_WIP * NOLV_WIP_PCT" },
	{ statementType: "ABL_NOLV_Waterfall", code: "NET_FG_RECOVERY", label: "Finished Goods Net Recovery Value", sortOrder: 260, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "INV_FG * NOLV_FG_PCT" },
	{ statementType: "ABL_NOLV_Waterfall", code: "TOTAL_NET_LIQ", label: "Total Net Liquidation Value (Before Deductions)", sortOrder: 270, indentLevel: 0, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "NET_RAW_RECOVERY + NET_WIP_RECOVERY + NET_FG_RECOVERY" },

	{ statementType: "ABL_NOLV_Waterfall", code: "SEC_FINAL_RECOVERY", label: "Final Recovery Summary", sortOrder: 280, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
	{ statementType: "ABL_NOLV_Waterfall", code: "NET_COLLATERAL_RECOVERY", label: "Net Collateral Recovery Amount", sortOrder: 290, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "TOTAL_NET_LIQ - TOTAL_DEDUCTIONS" },
];

const TEMPLATES_BY_STATEMENT_TYPE: Record<string, LineItemTemplateRow[]> = {
	IncomeStatement: INCOME_STATEMENT_TEMPLATE,
	BalanceSheet: BALANCE_SHEET_TEMPLATE,
	PersonalFinancialStatement: PERSONAL_FINANCIAL_STATEMENT_TEMPLATE,
	CRE_NOI_Statement: CRE_NOI_STATEMENT_TEMPLATE,
	KeyRatios: KEY_RATIOS_TEMPLATE,
	CashFlowStatement: CASH_FLOW_STATEMENT_TEMPLATE,
	LBO_CashFlow: LBO_CASH_FLOW_TEMPLATE,
	LBO_DebtSchedule: LBO_DEBT_SCHEDULE_TEMPLATE,
	LBO_ReturnsWaterfall: LBO_RETURNS_WATERFALL_TEMPLATE,
	BorrowingBaseCertificate: BORROWING_BASE_CERTIFICATE_TEMPLATE,
	CRE_Construction_Drawdown: CRE_CONSTRUCTION_DRAWDOWN_TEMPLATE,
	ABL_NOLV_Waterfall: ABL_NOLV_WATERFALL_TEMPLATE,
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
 * For Accounts, we include the traditional statements (IncomeStatement,
 * BalanceSheet) plus every category-specific statement type
 * (LBO_CashFlow/LBO_DebtSchedule/LBO_ReturnsWaterfall for Leveraged_Buyout
 * spreads, BorrowingBaseCertificate for Asset_Based_Lending spreads). This
 * list is the full superset of what COULD apply to an Account; the actual
 * per-category narrowing happens in MockFinancialSpreadRepository's
 * getApplicableStatementTypes (keyed off the loaded spread's
 * statementCategory), mirroring how the real Salesforce repository would
 * narrow via Spread_Subject_Mapping__mdt's Statement_Category__c field at
 * query time.
 *
 * Location (CRE properties) is mapped to CRE_NOI_Statement for property-level
 * rent roll and NOI analysis, plus KeyRatios for debt metrics (DSCR, Cap
 * Rate), and to CRE_Construction_Drawdown for construction-loan drawdown
 * tracking. Like Account's superset above, both statement types are listed
 * here unconditionally — there is currently no per-category narrowing for
 * Location the way Account spreads narrow by statementCategory (every
 * Location spread sees both grids). Narrowing this (e.g. a
 * Construction_Drawdown vs. a stabilized-property category) is a known gap,
 * not yet needed by either feature's seeded demo data.
 */
const APPLICABLE_STATEMENT_TYPES_BY_SUBJECT: Record<string, string[]> = {
	Account: [
		"IncomeStatement",
		"BalanceSheet",
		"KeyRatios",
		"CashFlowStatement",
		"LBO_CashFlow",
		"LBO_DebtSchedule",
		"LBO_ReturnsWaterfall",
		"BorrowingBaseCertificate",
		"ABL_NOLV_Waterfall",
	],
	Contact: ["PersonalFinancialStatement", "KeyRatios"],
	Location: ["CRE_NOI_Statement", "KeyRatios", "CRE_Construction_Drawdown"],
};

export function getMockLineItemTemplate(statementType: string): LineItemTemplateRow[] {
	return TEMPLATES_BY_STATEMENT_TYPE[statementType] ?? [];
}

export function getMockApplicableStatementTypes(subjectObjectApiName: string): string[] {
	return APPLICABLE_STATEMENT_TYPES_BY_SUBJECT[subjectObjectApiName] ?? [];
}
