import { describe, expect, it } from "vitest";
import { evaluateFormula, parseFormula } from "../editing/formulaEvaluator";

describe("formulaEvaluator: parseFormula", () => {
	it("parses a simple addition", () => {
		expect(parseFormula("NET_REVENUE + COGS")).toEqual({
			numerator: [
				{ code: "NET_REVENUE", sign: 1, statementPrefix: null },
				{ code: "COGS", sign: 1, statementPrefix: null },
			],
			denominator: null,
		});
	});

	it("parses mixed addition and subtraction left-to-right", () => {
		expect(parseFormula("GROSS_PROFIT - OPEX - DandA")).toEqual({
			numerator: [
				{ code: "GROSS_PROFIT", sign: 1, statementPrefix: null },
				{ code: "OPEX", sign: -1, statementPrefix: null },
				{ code: "DandA", sign: -1, statementPrefix: null },
			],
			denominator: null,
		});
	});

	it("treats a single leading code with no operator as positive", () => {
		expect(parseFormula("CASH")).toEqual({
			numerator: [{ code: "CASH", sign: 1, statementPrefix: null }],
			denominator: null,
		});
	});

	it("rejects parentheses", () => {
		expect(() => parseFormula("(A + B)")).toThrow(/unsupported syntax/);
	});

	it("rejects multiplication", () => {
		expect(() => parseFormula("A * B")).toThrow(/unsupported syntax/);
	});

	it("rejects an empty formula", () => {
		expect(() => parseFormula("")).toThrow(/empty/);
		expect(() => parseFormula("   ")).toThrow(/empty/);
	});

	it("rejects a token that isn't a valid code", () => {
		expect(() => parseFormula("A + 123")).toThrow(/invalid token/);
	});
});

describe("formulaEvaluator: evaluateFormula", () => {
	it("computes Gross Profit = Net Revenue - COGS", () => {
		const values = new Map([
			["NET_REVENUE", 1000],
			["COGS", 400],
		]);
		expect(evaluateFormula("NET_REVENUE - COGS", values)).toBe(600);
	});

	it("computes Total Assets as a sum of several codes", () => {
		const values = new Map([
			["CASH", 100],
			["AR", 200],
			["INVENTORY", 50],
			["FIXED_ASSETS", 650],
		]);
		expect(evaluateFormula("CASH + AR + INVENTORY + FIXED_ASSETS", values)).toBe(1000);
	});

	it("treats a referenced code with no value yet as 0, so a subtotal renders a number mid-entry", () => {
		const values = new Map([["NET_REVENUE", 1000]]);
		expect(evaluateFormula("NET_REVENUE - COGS", values)).toBe(1000);
	});

	it("treats an explicit null value as 0", () => {
		const values = new Map<string, number | null>([
			["NET_REVENUE", 1000],
			["COGS", null],
		]);
		expect(evaluateFormula("NET_REVENUE - COGS", values)).toBe(1000);
	});

	it("chains a subtotal-of-subtotals correctly (Net Income from Gross Profit)", () => {
		const values = new Map([
			["GROSS_PROFIT", 600],
			["OPEX", 320],
			["DandA", 45],
		]);
		expect(evaluateFormula("GROSS_PROFIT - OPEX - DandA", values)).toBe(235);
	});
});

describe("formulaEvaluator: parseFormula with statement prefixes and division", () => {
	it("parses a cross-statement token into its prefix and code", () => {
		expect(parseFormula("BS.TOTAL_LIABILITIES")).toEqual({
			numerator: [{ code: "TOTAL_LIABILITIES", sign: 1, statementPrefix: "BS" }],
			denominator: null,
		});
	});

	it("parses a ratio (numerator / denominator), each a +/- chain of prefixed codes", () => {
		expect(parseFormula("IS.NET_INCOME + IS.DandA / BS.LT_DEBT")).toEqual({
			numerator: [
				{ code: "NET_INCOME", sign: 1, statementPrefix: "IS" },
				{ code: "DandA", sign: 1, statementPrefix: "IS" },
			],
			denominator: [{ code: "LT_DEBT", sign: 1, statementPrefix: "BS" }],
		});
	});

	it("rejects more than one '/'", () => {
		expect(() => parseFormula("A / B / C")).toThrow(/unsupported syntax/);
	});

	it("rejects an invalid statement prefix shape", () => {
		expect(() => parseFormula("BS..CODE")).toThrow(/invalid token/);
		expect(() => parseFormula("1BS.CODE")).toThrow(/invalid token/);
	});

	it("still rejects parentheses and multiplication alongside the new grammar", () => {
		expect(() => parseFormula("(BS.CASH)")).toThrow(/unsupported syntax/);
		expect(() => parseFormula("BS.CASH * 2")).toThrow(/unsupported syntax/);
	});
});

describe("formulaEvaluator: evaluateFormula with cross-statement references and division", () => {
	it("resolves a PREFIX.CODE token via the resolveCrossStatement callback, not valuesByCode", () => {
		const resolveCrossStatement = (prefix: string, code: string) => (prefix === "BS" && code === "TOTAL_LIABILITIES" ? 400_000 : null);
		expect(evaluateFormula("BS.TOTAL_LIABILITIES", new Map(), resolveCrossStatement)).toBe(400_000);
	});

	it("computes Debt-to-Equity as a cross-statement ratio (BS.TOTAL_LIABILITIES / BS.EQUITY)", () => {
		const valuesByStatement = new Map<string, number | null>([
			["TOTAL_LIABILITIES", 400_000],
			["EQUITY", 200_000],
		]);
		const resolveCrossStatement = (_prefix: string, code: string) => valuesByStatement.get(code) ?? null;
		expect(evaluateFormula("BS.TOTAL_LIABILITIES / BS.EQUITY", new Map(), resolveCrossStatement)).toBe(2);
	});

	it("computes DSCR mixing IS and BS prefixes in numerator and denominator", () => {
		const isValues = new Map([["NET_INCOME", 185_000], ["DandA", 45_000]]);
		const bsValues = new Map([["LT_DEBT", 230_000]]);
		const resolveCrossStatement = (prefix: string, code: string) => (prefix === "IS" ? isValues.get(code) : bsValues.get(code)) ?? null;

		// numerator = 185,000 + 45,000 = 230,000; denominator = 230,000 -> 1.0
		expect(evaluateFormula("IS.NET_INCOME + IS.DandA / BS.LT_DEBT", new Map(), resolveCrossStatement)).toBe(1);
	});

	it("returns null (not NaN/Infinity) when the denominator is exactly zero", () => {
		const resolveCrossStatement = () => 0;
		expect(evaluateFormula("BS.TOTAL_LIABILITIES / BS.EQUITY", new Map(), resolveCrossStatement)).toBeNull();
	});

	it("returns null when the denominator resolves to zero because every contributing code is missing", () => {
		const resolveCrossStatement = () => null;
		expect(evaluateFormula("BS.TOTAL_LIABILITIES / BS.EQUITY", new Map(), resolveCrossStatement)).toBeNull();
	});

	it("treats an unresolvable cross-statement reference (no resolver supplied) as 0, same as a missing plain code", () => {
		expect(evaluateFormula("BS.CASH + BS.AR", new Map())).toBe(0);
	});

	it("evaluates a same-statement (unprefixed) ratio too, e.g. a hypothetical margin formula", () => {
		const values = new Map([
			["NET_INCOME", 185_000],
			["NET_REVENUE", 1_250_000],
		]);
		expect(evaluateFormula("NET_INCOME / NET_REVENUE", values)).toBeCloseTo(0.148, 3);
	});
});

describe("formulaEvaluator: parseFormula with PREV_PERIOD", () => {
	it("parses PREV_PERIOD(CODE) syntax", () => {
		const parsed = parseFormula("PREV_PERIOD(CUMUL_DRAW) + NET_DRAW");
		expect(parsed.numerator).toHaveLength(2);
		expect(parsed.numerator[0]).toEqual({ code: "CUMUL_DRAW", sign: 1, statementPrefix: null, isPrevPeriod: true });
		expect(parsed.numerator[1]).toEqual({ code: "NET_DRAW", sign: 1, statementPrefix: null });
		expect(parsed.denominator).toBeNull();
	});

	it("rejects unmatched parentheses in PREV_PERIOD", () => {
		expect(() => parseFormula("PREV_PERIOD(CODE")).toThrow(/unsupported syntax/);
	});
});

describe("formulaEvaluator: evaluateFormula with PREV_PERIOD", () => {
	it("computes cumulative draw as prior period cumulative + current net draw", () => {
		const currentValues = new Map([["NET_DRAW", 50_000]]);
		const resolvePrevPeriod = (code: string) => (code === "CUMUL_DRAW" ? 150_000 : null);
		expect(evaluateFormula("PREV_PERIOD(CUMUL_DRAW) + NET_DRAW", currentValues, undefined, resolvePrevPeriod)).toBe(200_000);
	});

	it("treats a missing prior period value as 0 (first period cumulative = current period net)", () => {
		const currentValues = new Map([["NET_DRAW", 75_000]]);
		expect(evaluateFormula("PREV_PERIOD(CUMUL_DRAW) + NET_DRAW", currentValues, undefined, undefined)).toBe(75_000);
	});
});
