import { describe, expect, it } from "vitest";
import { evaluateFormula, parseFormula } from "../editing/formulaEvaluator";

describe("formulaEvaluator: parseFormula", () => {
	it("parses a simple addition", () => {
		expect(parseFormula("NET_REVENUE + COGS")).toEqual([
			{ code: "NET_REVENUE", sign: 1 },
			{ code: "COGS", sign: 1 },
		]);
	});

	it("parses mixed addition and subtraction left-to-right", () => {
		expect(parseFormula("GROSS_PROFIT - OPEX - DandA")).toEqual([
			{ code: "GROSS_PROFIT", sign: 1 },
			{ code: "OPEX", sign: -1 },
			{ code: "DandA", sign: -1 },
		]);
	});

	it("treats a single leading code with no operator as positive", () => {
		expect(parseFormula("CASH")).toEqual([{ code: "CASH", sign: 1 }]);
	});

	it("rejects parentheses", () => {
		expect(() => parseFormula("(A + B)")).toThrow(/unsupported syntax/);
	});

	it("rejects multiplication and division", () => {
		expect(() => parseFormula("A * B")).toThrow(/unsupported syntax/);
		expect(() => parseFormula("A / B")).toThrow(/unsupported syntax/);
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
