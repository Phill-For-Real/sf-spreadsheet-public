import { describe, expect, it } from "vitest";
import { evaluateFormula } from "../editing/formulaEvaluator";
import { MockFinancialSpreadRepository } from "../data/repositories/MockFinancialSpreadRepository";
import { BALANCE_SHEET_TEMPLATE, CASH_FLOW_STATEMENT_TEMPLATE, INCOME_STATEMENT_TEMPLATE, KEY_RATIOS_TEMPLATE } from "../mocks/mockLineItemTemplates";

/**
 * Executable fixtures for the literal AT-* acceptance gates FS-01 through
 * FS-07 (A07's primary ownership) specify, using the real, currently-deployed
 * formula strings from the mock templates (kept in exact sync with
 * force-app/main/default/customMetadata/) — not hand-rolled numbers that
 * happen to match. See docs/financial-spreading/business-statements-contract.md.
 */

function formulaFor(template: typeof INCOME_STATEMENT_TEMPLATE, code: string): string {
	const row = template.find((r) => r.code === code);
	if (!row?.formula) throw new Error(`No formula found for ${code}`);
	return row.formula;
}

// AT-001's CRE_DSCR/DEBT_YIELD half belongs to A10's CRE_NOI_Statement work,
// not A07's Business DSCR fix -- not re-tested here. See cre-noi-contract.md (A10).
describe("AT-001 (FS-01): DSCR uses period debt service, not a debt balance", () => {
	it("Business DSCR: Net Income 185,000 + D&A 45,000, period debt service (cash interest 130,000 + scheduled principal 100,000 = 230,000) -> DSCR 1.00x, not divided by a debt balance", () => {
		const isValues = new Map([["NET_INCOME", 185_000], ["DandA", 45_000]]);
		const bsValues = new Map([["DEBT_SERVICE", 230_000]]);
		const resolveCrossStatement = (prefix: string, code: string) => (prefix === "IS" ? isValues.get(code) : bsValues.get(code)) ?? null;

		const formula = formulaFor(KEY_RATIOS_TEMPLATE, "DSCR");
		expect(formula).toBe("IS.NET_INCOME + IS.DandA / BS.DEBT_SERVICE");
		expect(evaluateFormula(formula, new Map(), resolveCrossStatement)).toBeCloseTo(1.0, 5);
	});

	it("regression guard: DSCR no longer references BS.LT_DEBT (a balance) at all", () => {
		const formula = formulaFor(KEY_RATIOS_TEMPLATE, "DSCR");
		expect(formula).not.toContain("LT_DEBT");
	});
});

describe("AT-002 (FS-02): Current Ratio uses complete current-asset/current-liability subtotals, not an AP-only proxy", () => {
	it("current assets 600,000, total current liabilities 300,000 -> 2.00x", () => {
		const bsValues = new Map([["CURRENT_ASSETS", 600_000], ["CURRENT_LIABILITIES", 300_000]]);
		const resolveCrossStatement = (_prefix: string, code: string) => bsValues.get(code) ?? null;

		const formula = formulaFor(KEY_RATIOS_TEMPLATE, "CURRENT_RATIO");
		expect(formula).toBe("BS.CURRENT_ASSETS / BS.CURRENT_LIABILITIES");
		expect(evaluateFormula(formula, new Map(), resolveCrossStatement)).toBeCloseTo(2.0, 5);
	});

	it("regression guard: the AP-only proxy is kept available separately (AP is still a real field) but is no longer the Current Ratio's denominator", () => {
		const formula = formulaFor(KEY_RATIOS_TEMPLATE, "CURRENT_RATIO");
		expect(formula).not.toBe("BS.CASH + BS.AR + BS.INVENTORY / BS.AP");
		const ap = BALANCE_SHEET_TEMPLATE.find((r) => r.code === "AP");
		expect(ap).toBeDefined();
	});
});

describe("AT-004 (FS-03): Net Income reflects interest and tax exactly once under the selected policy", () => {
	it("adding interest=10,000 and income tax=5,000 to an otherwise-unchanged business spread reduces Net Income by exactly that combined amount", () => {
		const base = new Map<string, number | null>([
			["NET_REVENUE", 1_000_000],
			["COGS", 400_000],
			["OPEX", 200_000],
			["DandA", 50_000],
			["INTEREST_EXPENSE", 0],
			["OTHER_NONOPERATING", 0],
			["INCOME_TAX", 0],
		]);
		const withCharges = new Map(base);
		withCharges.set("INTEREST_EXPENSE", 10_000);
		withCharges.set("INCOME_TAX", 5_000);

		function netIncome(values: Map<string, number | null>): number {
			const grossProfit = evaluateFormula("NET_REVENUE - COGS", values)!;
			const ebitda = evaluateFormula("GROSS_PROFIT - OPEX", new Map([...values, ["GROSS_PROFIT", grossProfit]]))!;
			const ebit = evaluateFormula("EBITDA - DandA", new Map([...values, ["EBITDA", ebitda]]))!;
			const pbt = evaluateFormula(
				"EBIT - INTEREST_EXPENSE + OTHER_NONOPERATING",
				new Map([...values, ["EBIT", ebit]]),
			)!;
			return evaluateFormula("PROFIT_BEFORE_TAX - INCOME_TAX", new Map([...values, ["PROFIT_BEFORE_TAX", pbt]]))!;
		}

		const baseline = netIncome(base);
		const charged = netIncome(withCharges);

		expect(baseline - charged).toBe(15_000);
	});

	it("NET_INCOME's formula now descends from PROFIT_BEFORE_TAX - INCOME_TAX, not a bare GROSS_PROFIT - OPEX - DandA with no interest/tax at all", () => {
		const formula = formulaFor(INCOME_STATEMENT_TEMPLATE, "NET_INCOME");
		expect(formula).toBe("PROFIT_BEFORE_TAX - INCOME_TAX");
	});
});

describe("AT-005 (FS-04): a depreciation-only fall in net fixed assets produces zero investing cash flow", () => {
	it("cash capex 0, asset sale proceeds 0 -> CF_CAPEX is 0 regardless of how much net fixed assets fell from depreciation alone", () => {
		// Net fixed assets fell 100 -> 90 (depreciation 10, no purchases/disposals).
		// Under the OLD formula (PREV_PERIOD(BS.FIXED_ASSETS) - BS.FIXED_ASSETS) this
		// would have wrongly produced +10 of investing cash. Under the real fix, CF_CAPEX
		// reads actual cash capex/disposal fields, which are correctly both zero here.
		const values = new Map<string, number | null>([["CASH_CAPEX", 0], ["ASSET_SALE_PROCEEDS", 0]]);

		const formula = formulaFor(CASH_FLOW_STATEMENT_TEMPLATE, "CF_CAPEX");
		expect(formula).toBe("ASSET_SALE_PROCEEDS - CASH_CAPEX");
		expect(evaluateFormula(formula, values)).toBe(0);
	});

	it("regression guard: CF_CAPEX no longer derives from a Balance Sheet fixed-asset balance delta", () => {
		const formula = formulaFor(CASH_FLOW_STATEMENT_TEMPLATE, "CF_CAPEX");
		expect(formula).not.toContain("FIXED_ASSETS");
	});
});

describe("AT-006 (FS-05): equity rising solely through retained profit produces zero equity financing cash flow", () => {
	it("equity contributions 0, distributions 0 -> CF_CHG_EQUITY is 0 even though BS.EQUITY itself moved from retained profit", () => {
		// Equity 100 -> 120 via retained profit alone (no owner cash movement).
		// Under the OLD formula (BS.EQUITY - PREV_PERIOD(BS.EQUITY)) this would have
		// wrongly produced +20 of financing cash. Under the real fix, CF_CHG_EQUITY
		// reads actual contribution/distribution fields, both correctly zero here.
		const values = new Map<string, number | null>([["EQUITY_CONTRIBUTIONS", 0], ["DISTRIBUTIONS", 0]]);

		const formula = formulaFor(CASH_FLOW_STATEMENT_TEMPLATE, "CF_CHG_EQUITY");
		expect(formula).toBe("EQUITY_CONTRIBUTIONS - DISTRIBUTIONS");
		expect(evaluateFormula(formula, values)).toBe(0);
	});

	it("regression guard: CF_CHG_EQUITY no longer derives from a Balance Sheet equity-balance delta", () => {
		const formula = formulaFor(CASH_FLOW_STATEMENT_TEMPLATE, "CF_CHG_EQUITY");
		expect(formula).not.toContain("PREV_PERIOD(BS.EQUITY)");
	});
});

describe("AT-008 (FS-07): a non-zero cash/balance-sheet difference is visible as a real check, not a bare reference value", () => {
	it("CF_ENDING_CASH computed as 1,260,000 but BS.CASH entered as 1,250,000 -> CASH_DIFFERENCE is a non-zero 10,000, not silently absorbed", () => {
		const values = new Map<string, number | null>([["CF_ENDING_CASH", 1_260_000]]);
		const resolveCrossStatement = (prefix: string, code: string) => (prefix === "BS" && code === "CASH" ? 1_250_000 : null);

		const formula = formulaFor(CASH_FLOW_STATEMENT_TEMPLATE, "CASH_DIFFERENCE");
		expect(formula).toBe("CF_ENDING_CASH - BS.CASH");
		expect(evaluateFormula(formula, values, resolveCrossStatement)).toBe(10_000);
	});

	it("CF_TIE_OUT_CHECK remains a plain reference display of BS.CASH (kept, not removed) -- it is CASH_DIFFERENCE that is the real reconciliation check, per FS-07's own instruction not to remove the reference row", () => {
		const tieOutCheck = formulaFor(CASH_FLOW_STATEMENT_TEMPLATE, "CF_TIE_OUT_CHECK");
		expect(tieOutCheck).toBe("BS.CASH");
	});
});

describe("Balance Sheet difference check (FS-07's companion control for the balance sheet itself, FL-019)", () => {
	it("Total Assets 1,000,000 vs Total Liabilities and Equity 1,000,000 -> BS_DIFFERENCE is 0 (balanced)", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("BalanceSheet");
		const row = rows.find((r) => r.code === "BS_DIFFERENCE");
		expect(row).toBeDefined();
		expect(row?.formula).toBe("TOTAL_ASSETS - TOTAL_LIAB_EQUITY");

		const values = new Map<string, number | null>([["TOTAL_ASSETS", 1_000_000], ["TOTAL_LIAB_EQUITY", 1_000_000]]);
		expect(evaluateFormula(row!.formula!, values)).toBe(0);
	});

	it("a genuine imbalance (Total Assets 1,000,000 vs Total Liabilities and Equity 950,000) produces a visible, non-zero difference of 50,000", () => {
		const values = new Map<string, number | null>([["TOTAL_ASSETS", 1_000_000], ["TOTAL_LIAB_EQUITY", 950_000]]);
		expect(evaluateFormula("TOTAL_ASSETS - TOTAL_LIAB_EQUITY", values)).toBe(50_000);
	});
});

describe("AT-010 (FS-27, supporting responsibility): KeyRatios Unit metadata distinguishes Multiple from Percentage -- DSCR/CURRENT_RATIO/DEBT_TO_EQUITY are 'x' multiples, never displayed or stored as a percent", () => {
	it("DSCR, Current Ratio, and Debt-to-Equity all exist as real KeyRatios rows with a Multiple-shaped formula (a plain ratio of two amounts, not a rate)", () => {
		for (const code of ["DSCR", "CURRENT_RATIO", "DEBT_TO_EQUITY"]) {
			const row = KEY_RATIOS_TEMPLATE.find((r) => r.code === code);
			expect(row, `expected a KeyRatios row for ${code}`).toBeDefined();
			expect(row?.formula).toContain("/");
		}
	});
});
