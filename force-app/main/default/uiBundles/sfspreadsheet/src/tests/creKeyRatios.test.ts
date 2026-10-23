import { describe, expect, it } from "vitest";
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

	it("CRE_DSCR formula references CRE_NOI_Statement via CRENOI prefix", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("KeyRatios");

		const creDscr = rows.find((r) => r.code === "CRE_DSCR");
		expect(creDscr?.formula).toBe("CRENOI.NOI / BS.LT_DEBT");
	});

	it("OER formula references both CRENOI statements and includes division by EGI", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("KeyRatios");

		const oer = rows.find((r) => r.code === "OER");
		expect(oer?.formula).toBe("CRENOI.TOTAL_OPEX / CRENOI.EGI");
	});

	it("Cap Rate formula calculates NOI divided by property value (as proxy FIXED_ASSETS), displayed as a percent via PERCENT_RATE_CODES rather than a formula-level * 100", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("KeyRatios");

		const capRate = rows.find((r) => r.code === "CAP_RATE");
		expect(capRate?.formula).toBe("CRENOI.NOI / BS.FIXED_ASSETS");
	});

	it("Debt Yield formula calculates NOI divided by loan amount (as proxy BS.LT_DEBT), displayed as a percent via PERCENT_RATE_CODES rather than a formula-level * 100", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("KeyRatios");

		const debtYield = rows.find((r) => r.code === "DEBT_YIELD");
		expect(debtYield?.formula).toBe("CRENOI.NOI / BS.LT_DEBT");
	});

	it("Key Ratios template maintains backward compatibility with existing IS/BS ratios", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("KeyRatios");

		const dscr = rows.find((r) => r.code === "DSCR");
		expect(dscr).toBeDefined();
		expect(dscr?.formula).toBe("IS.NET_INCOME + IS.DandA / BS.LT_DEBT");

		const currentRatio = rows.find((r) => r.code === "CURRENT_RATIO");
		expect(currentRatio).toBeDefined();

		const debtToEquity = rows.find((r) => r.code === "DEBT_TO_EQUITY");
		expect(debtToEquity).toBeDefined();
	});
});
