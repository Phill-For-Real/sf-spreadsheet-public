import { describe, expect, it } from "vitest";
import { evaluateFormula } from "../editing/formulaEvaluator";
import { MockFinancialSpreadRepository } from "../data/repositories/MockFinancialSpreadRepository";

describe("Key Ratios for CRE_NOI_Statement", () => {
	it("Key Ratios template includes CRE-specific ratios: DSCR, Debt Yield, Cap Rate, OER", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("KeyRatios");

		const creDscr = rows.find((r) => r.code === "CRE_DSCR");
		expect(creDscr).toBeDefined();
		expect(creDscr?.label).toBe("CRE Debt Service Coverage Ratio");
		expect(creDscr?.isCalculated).toBe(true);

		const debtYield = rows.find((r) => r.code === "DEBT_YIELD");
		expect(debtYield).toBeDefined();
		expect(debtYield?.label).toBe("Debt Yield %");

		const capRate = rows.find((r) => r.code === "CAP_RATE");
		expect(capRate).toBeDefined();
		expect(capRate?.label).toBe("Capitalization Rate %");

		const oer = rows.find((r) => r.code === "OER");
		expect(oer).toBeDefined();
		expect(oer?.label).toBe("Operating Expense Ratio");
	});

	it("CRE_DSCR formula references CRE_NOI_Statement's own explicit debt-service row, not a Business-only field (FS-10 fix — see docs/financial-spreading/cre-noi-contract.md)", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("KeyRatios");

		const creDscr = rows.find((r) => r.code === "CRE_DSCR");
		expect(creDscr?.formula).toBe("CRENOI.NOI / CRENOI.PROPERTY_DEBT_SVC");
	});

	it("OER formula references both CRENOI statements and includes division by EGI", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("KeyRatios");

		const oer = rows.find((r) => r.code === "OER");
		expect(oer?.formula).toBe("CRENOI.TOTAL_OPEX / CRENOI.EGI");
	});

	it("Cap Rate formula calculates NOI divided by the CRE statement's own explicit Property Value, not a Business-only field (FS-10 fix), displayed as a percent via PERCENT_RATE_CODES rather than a formula-level * 100", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("KeyRatios");

		const capRate = rows.find((r) => r.code === "CAP_RATE");
		expect(capRate?.formula).toBe("CRENOI.NOI / CRENOI.PROPERTY_VALUE");
	});

	it("Debt Yield formula calculates NOI divided by the CRE statement's own explicit Secured Debt Balance, not a Business-only field (FS-10 fix), displayed as a percent via PERCENT_RATE_CODES rather than a formula-level * 100", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("KeyRatios");

		const debtYield = rows.find((r) => r.code === "DEBT_YIELD");
		expect(debtYield?.formula).toBe("CRENOI.NOI / CRENOI.SECURED_DEBT_BAL");
	});

	it("Key Ratios template maintains backward compatibility with existing IS/BS ratios", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("KeyRatios");

		const dscr = rows.find((r) => r.code === "DSCR");
		expect(dscr).toBeDefined();
		// FS-01 fix: BS.DEBT_SERVICE (a real period debt-service figure), not
		// BS.LT_DEBT (a debt balance, never a period flow).
		expect(dscr?.formula).toBe("IS.NET_INCOME + IS.DandA / BS.DEBT_SERVICE");

		const currentRatio = rows.find((r) => r.code === "CURRENT_RATIO");
		expect(currentRatio).toBeDefined();

		const debtToEquity = rows.find((r) => r.code === "DEBT_TO_EQUITY");
		expect(debtToEquity).toBeDefined();
	});

	it("CRE_DSCR formula evaluates correctly with CRE_NOI_Statement's own period debt-service value (FS-10 fix — no BalanceSheet value involved)", () => {
		// Worked example: Property with NOI of $840,000 and PROPERTY_DEBT_SVC of $2,000,000
		// CRE_DSCR = $840,000 / $2,000,000 = 0.42x
		const creFliStatementValues = new Map([["NOI", 840_000], ["PROPERTY_DEBT_SVC", 2_000_000]]);

		const resolveCrossStatement = (prefix: string, code: string) => (prefix === "CRENOI" ? creFliStatementValues.get(code) ?? null : null);

		const result = evaluateFormula("CRENOI.NOI / CRENOI.PROPERTY_DEBT_SVC", new Map(), resolveCrossStatement);
		expect(result).toBeCloseTo(0.42, 2);
	});

	it("DEBT_YIELD formula (NOI / SECURED_DEBT_BAL) evaluates as 0.42 for the same CRE example (FS-10 fix — no BalanceSheet value involved)", () => {
		const creFliStatementValues = new Map([["NOI", 840_000], ["SECURED_DEBT_BAL", 2_000_000]]);

		const resolveCrossStatement = (prefix: string, code: string) => (prefix === "CRENOI" ? creFliStatementValues.get(code) ?? null : null);

		const result = evaluateFormula("CRENOI.NOI / CRENOI.SECURED_DEBT_BAL", new Map(), resolveCrossStatement);
		expect(result).toBeCloseTo(0.42, 2);
	});

	it("CAP_RATE formula (NOI / PROPERTY_VALUE) evaluates correctly (FS-10 fix — no BalanceSheet value involved)", () => {
		// Property with NOI of $840,000 and PROPERTY_VALUE of $15,000,000
		// CAP_RATE = $840,000 / $15,000,000 = 0.056 = 5.6%
		const creFliStatementValues = new Map([["NOI", 840_000], ["PROPERTY_VALUE", 15_000_000]]);

		const resolveCrossStatement = (prefix: string, code: string) => (prefix === "CRENOI" ? creFliStatementValues.get(code) ?? null : null);

		const result = evaluateFormula("CRENOI.NOI / CRENOI.PROPERTY_VALUE", new Map(), resolveCrossStatement);
		expect(result).toBeCloseTo(0.056, 3);
	});

	it("OER formula (TOTAL_OPEX / EGI) evaluates correctly", () => {
		// Property with total operating expenses of $200,000 and effective gross income of $840,000
		// OER = $200,000 / $840,000 ≈ 0.238 = 23.8%
		const creFliStatementValues = new Map([["TOTAL_OPEX", 200_000], ["EGI", 840_000]]);

		const resolveCrossStatement = (prefix: string, code: string) => (prefix === "CRENOI" ? creFliStatementValues.get(code) ?? null : null);

		const result = evaluateFormula("CRENOI.TOTAL_OPEX / CRENOI.EGI", new Map(), resolveCrossStatement);
		expect(result).toBeCloseTo(0.238, 2);
	});
});
