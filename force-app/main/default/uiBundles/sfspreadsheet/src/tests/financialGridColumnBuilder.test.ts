import { beforeEach, describe, expect, it } from "vitest";
import { useDraftStore } from "../editing/draftStore";
import { evaluateRowForPeriod, type FinancialGridRowData, type TemplatesByStatementType } from "../components/FinancialStatementGrid/financialGridColumnBuilder";
import { FINANCIAL_LINE_VALUE_OBJECT } from "../editing/financialSaveCoordinator";
import {
	BALANCE_SHEET_TEMPLATE,
	INCOME_STATEMENT_TEMPLATE,
	KEY_RATIOS_TEMPLATE,
	PERSONAL_FINANCIAL_STATEMENT_TEMPLATE,
} from "../mocks/mockLineItemTemplates";
import type { Period } from "../types/financialSpread";

const PERIOD: Period = { periodId: "period-1", spreadId: "spread-1", label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1 };

function seedCell(code: string, value: number) {
	useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: PERIOD.periodId, fieldApiName: code }, value);
}

function findRow(code: string, template: FinancialGridRowData[] = INCOME_STATEMENT_TEMPLATE): FinancialGridRowData {
	const row = template.find((r) => r.code === code);
	if (!row) throw new Error(`No template row for ${code}`);
	return row;
}

describe("financialGridColumnBuilder: evaluateRowForPeriod", () => {
	beforeEach(() => {
		useDraftStore.setState({
			records: new Map(),
			fieldMetadata: new Map(),
			drafts: new Map(),
			rowStatus: new Map(),
			undoStack: [],
			redoStack: [],
		});
	});

	it("evaluates a subtotal (Gross Profit) directly from plain line items", () => {
		seedCell("NET_REVENUE", 1_250_000);
		seedCell("COGS", 700_000);

		const result = evaluateRowForPeriod(findRow("GROSS_PROFIT"), PERIOD, INCOME_STATEMENT_TEMPLATE);
		expect(result).toBe(550_000);
	});

	it("evaluates a total (Net Income) that references another calculated row (Gross Profit), not just plain line items — regression test for the bug where a formula referencing a subtotal silently treated it as 0", () => {
		seedCell("NET_REVENUE", 1_250_000);
		seedCell("COGS", 700_000);
		seedCell("OPEX", 320_000);
		seedCell("DandA", 45_000);

		const result = evaluateRowForPeriod(findRow("NET_INCOME"), PERIOD, INCOME_STATEMENT_TEMPLATE);

		// Gross Profit = 1,250,000 - 700,000 = 550,000
		// Net Income = 550,000 - 320,000 - 45,000 = 185,000
		expect(result).toBe(185_000);
	});

	it("recomputes live when a contributing line item changes, without re-seeding anything else", () => {
		seedCell("NET_REVENUE", 1_250_000);
		seedCell("COGS", 700_000);
		seedCell("OPEX", 320_000);
		seedCell("DandA", 45_000);
		expect(evaluateRowForPeriod(findRow("NET_INCOME"), PERIOD, INCOME_STATEMENT_TEMPLATE)).toBe(185_000);

		seedCell("COGS", 600_000);
		expect(evaluateRowForPeriod(findRow("NET_INCOME"), PERIOD, INCOME_STATEMENT_TEMPLATE)).toBe(285_000);
	});

	it("treats a row with no formula as non-calculated and returns null", () => {
		const result = evaluateRowForPeriod(findRow("NET_REVENUE"), PERIOD, INCOME_STATEMENT_TEMPLATE);
		expect(result).toBeNull();
	});

	it("evaluates a row (Net Worth) that combines TWO independent calculated subtotals (Total Assets, Total Liabilities) — regression test for a bug where evaluating one calculated sibling as part of building valuesByCode permanently marked it 'visited', causing a later legitimate reference to the same code to wrongly resolve to 0", () => {
		seedCell("PFS_CASH", 85_000);
		seedCell("PFS_REAL_ESTATE", 450_000);
		seedCell("PFS_INVESTMENTS", 120_000);
		seedCell("PFS_MORTGAGES", 280_000);
		seedCell("PFS_OTHER_LIAB", 15_000);

		const totalAssets = evaluateRowForPeriod(findRow("PFS_TOTAL_ASSETS", PERSONAL_FINANCIAL_STATEMENT_TEMPLATE), PERIOD, PERSONAL_FINANCIAL_STATEMENT_TEMPLATE);
		const totalLiabilities = evaluateRowForPeriod(findRow("PFS_TOTAL_LIAB", PERSONAL_FINANCIAL_STATEMENT_TEMPLATE), PERIOD, PERSONAL_FINANCIAL_STATEMENT_TEMPLATE);
		const netWorth = evaluateRowForPeriod(findRow("PFS_NET_WORTH", PERSONAL_FINANCIAL_STATEMENT_TEMPLATE), PERIOD, PERSONAL_FINANCIAL_STATEMENT_TEMPLATE);

		expect(totalAssets).toBe(655_000);
		expect(totalLiabilities).toBe(295_000);
		expect(netWorth).toBe(360_000);
	});
});

describe("financialGridColumnBuilder: evaluateRowForPeriod with cross-statement (PREFIX.CODE) references", () => {
	const TEMPLATES: TemplatesByStatementType = {
		IncomeStatement: INCOME_STATEMENT_TEMPLATE,
		BalanceSheet: BALANCE_SHEET_TEMPLATE,
		KeyRatios: KEY_RATIOS_TEMPLATE,
	};

	beforeEach(() => {
		useDraftStore.setState({
			records: new Map(),
			fieldMetadata: new Map(),
			drafts: new Map(),
			rowStatus: new Map(),
			undoStack: [],
			redoStack: [],
		});
	});

	it("evaluates Debt-to-Equity (BS.TOTAL_LIABILITIES / BS.EQUITY) — a ratio referencing a CALCULATED subtotal (Total Liabilities) in another statement, not a plain line item", () => {
		seedCell("AP", 120_000);
		seedCell("LT_DEBT", 230_000);
		seedCell("EQUITY", 175_000);

		const row = findRow("DEBT_TO_EQUITY", KEY_RATIOS_TEMPLATE);
		const result = evaluateRowForPeriod(row, PERIOD, KEY_RATIOS_TEMPLATE, undefined, TEMPLATES);

		// Total Liabilities = AP + LT_DEBT = 120,000 + 230,000 = 350,000
		// Debt-to-Equity = 350,000 / 175,000 = 2
		expect(result).toBe(2);
	});

	it("evaluates DSCR, mixing an Income Statement TOTAL (calculated) and a Balance Sheet plain line item across two different source statements", () => {
		seedCell("NET_REVENUE", 1_250_000);
		seedCell("COGS", 700_000);
		seedCell("OPEX", 320_000);
		seedCell("DandA", 45_000);
		seedCell("LT_DEBT", 230_000);

		const row = findRow("DSCR", KEY_RATIOS_TEMPLATE);
		const result = evaluateRowForPeriod(row, PERIOD, KEY_RATIOS_TEMPLATE, undefined, TEMPLATES);

		// Net Income = (1,250,000 - 700,000) - 320,000 - 45,000 = 185,000
		// DSCR = (185,000 + 45,000) / 230,000 = 1
		expect(result).toBe(1);
	});

	it("returns null for Debt-to-Equity when Equity is zero, rather than NaN/Infinity (safe division)", () => {
		seedCell("AP", 120_000);
		seedCell("LT_DEBT", 230_000);
		seedCell("EQUITY", 0);

		const row = findRow("DEBT_TO_EQUITY", KEY_RATIOS_TEMPLATE);
		const result = evaluateRowForPeriod(row, PERIOD, KEY_RATIOS_TEMPLATE, undefined, TEMPLATES);

		expect(result).toBeNull();
	});

	it("resolves correctly across statements without a visiting-set leak — a prior cross-statement lookup of BS.TOTAL_LIABILITIES must not block a later, legitimate lookup of the same code (regression for the same class of bug as the Net Worth test above, now across statement boundaries)", () => {
		seedCell("AP", 120_000);
		seedCell("LT_DEBT", 230_000);
		seedCell("EQUITY", 175_000);

		// Evaluate Debt-to-Equity (resolves BS.TOTAL_LIABILITIES once) ...
		const debtToEquity = evaluateRowForPeriod(findRow("DEBT_TO_EQUITY", KEY_RATIOS_TEMPLATE), PERIOD, KEY_RATIOS_TEMPLATE, undefined, TEMPLATES);
		// ... then evaluate the Balance Sheet's own Total Liabilities + Equity total directly — a fresh
		// evaluation call (fresh `visiting` set, matching how the grid invokes evaluateRowForPeriod per
		// cell), which must still resolve TOTAL_LIABILITIES correctly rather than treating it as "visited".
		const totalLiabEquity = evaluateRowForPeriod(findRow("TOTAL_LIAB_EQUITY", BALANCE_SHEET_TEMPLATE), PERIOD, BALANCE_SHEET_TEMPLATE, undefined, TEMPLATES);

		expect(debtToEquity).toBe(2);
		expect(totalLiabEquity).toBe(525_000); // (120,000 + 230,000) + 175,000
	});

	it("treats an unrecognized statement prefix as an unresolvable (0-valued) reference rather than throwing", () => {
		const badRow: FinancialGridRowData = {
			statementType: "KeyRatios",
			code: "BOGUS",
			label: "Bogus Ratio",
			sortOrder: 99,
			indentLevel: 0,
			rowType: "LineItem",
			isCalculated: true,
			isEditable: false,
			formula: "ZZ.SOMETHING / BS.EQUITY",
		};
		seedCell("EQUITY", 175_000);

		const result = evaluateRowForPeriod(badRow, PERIOD, [badRow], undefined, TEMPLATES);
		expect(result).toBe(0);
	});
});
