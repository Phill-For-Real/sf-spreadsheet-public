/**
 * Unit tests for ABL NOLV Waterfall statement template formulas.
 * Validates calculated rows for inventory liquidation scenarios with
 * third-party appraisal rates and deductions (auctioneer fees, carve-outs,
 * administrative expenses).
 */

import { describe, it, expect } from "vitest";
import { evaluateFormula } from "../editing/formulaEvaluator";

describe("ABL NOLV Waterfall Formulas", () => {
	/**
	 * Worked numeric example: A company in liquidation with three inventory categories.
	 * - Raw Materials: $100k at 80% OLV, 65% NOLV
	 * - WIP: $50k at 40% OLV, 25% NOLV (lower recovery in distressed sale)
	 * - Finished Goods: $150k at 85% OLV, 70% NOLV
	 *
	 * Deductions:
	 * - Auctioneer commission: 5% of gross liquidation proceeds
	 * - Carve-outs (landlord lien, mechanics lien): $15k flat
	 * - Administrative wind-down expenses: $10k flat
	 */

	function createMockValues(overrides?: Record<string, number>): Map<string, number | null> {
		const defaults = {
			INV_RAW: 100000,
			INV_WIP: 50000,
			INV_FG: 150000,
			OLV_RAW_PCT: 0.80, // Stored as decimal: 80%
			OLV_WIP_PCT: 0.40, // 40%
			OLV_FG_PCT: 0.85, // 85%
			NOLV_RAW_PCT: 0.65, // 65%
			NOLV_WIP_PCT: 0.25, // 25%
			NOLV_FG_PCT: 0.70, // 70%
			AUCTIONEER_FEE_PCT: 0.05, // 5%
			CARVEOUT_AMOUNT: 15000,
			ADMIN_EXPENSES: 10000,
			...overrides,
		};
		return new Map(Object.entries(defaults));
	}

	const resolveCrossStatement = (): null => null; // No cross-statement refs in NOLV

	it("Gross liquidation value for raw materials (INV_RAW * OLV_RAW_PCT)", () => {
		const mockValues = createMockValues();
		const result = evaluateFormula("INV_RAW * OLV_RAW_PCT", mockValues, resolveCrossStatement);
		// Expected: 100000 * 0.80 = 80000
		expect(result).toBe(80000);
	});

	it("Gross liquidation value for WIP (INV_WIP * OLV_WIP_PCT)", () => {
		const mockValues = createMockValues();
		const result = evaluateFormula("INV_WIP * OLV_WIP_PCT", mockValues, resolveCrossStatement);
		// Expected: 50000 * 0.40 = 20000
		expect(result).toBe(20000);
	});

	it("Gross liquidation value for finished goods (INV_FG * OLV_FG_PCT)", () => {
		const mockValues = createMockValues();
		const result = evaluateFormula("INV_FG * OLV_FG_PCT", mockValues, resolveCrossStatement);
		// Expected: 150000 * 0.85 = 127500
		expect(result).toBe(127500);
	});

	it("Total gross liquidation proceeds (sum of all categories via pre-computed values)", () => {
		// Since formula grammar doesn't allow mixing * and +, this test verifies
		// the final sum using pre-computed intermediate values
		const mockValues = createMockValues({
			GROSS_RAW_LIQ: 80000,
			GROSS_WIP_LIQ: 20000,
			GROSS_FG_LIQ: 127500,
		});
		const expected = 80000 + 20000 + 127500; // 227500

		const result = evaluateFormula(
			"GROSS_RAW_LIQ + GROSS_WIP_LIQ + GROSS_FG_LIQ",
			mockValues,
			resolveCrossStatement
		);
		expect(result).toBe(expected);
		expect(result).toBe(227500);
	});

	it("Auctioneer commission amount (total gross * commission rate)", () => {
		const totalGross = 227500; // From above
		const commissionRate = 0.05;
		const expected = totalGross * commissionRate; // 11375

		// First calculate total gross, then apply commission.
		// Note: Formula evaluation doesn't expose intermediate values,
		// so we construct the full expression inline.
		const mockValuesWithGross = createMockValues({ TOTAL_GROSS_LIQ: totalGross });
		const result = evaluateFormula(
			"TOTAL_GROSS_LIQ * AUCTIONEER_FEE_PCT",
			mockValuesWithGross,
			resolveCrossStatement
		);
		expect(result).toBe(expected);
		expect(result).toBe(11375);
	});

	it("Total deductions (fees + carve-outs + admin expenses)", () => {
		const auctioneerFee = 11375; // From above
		const carveout = 15000;
		const admin = 10000;
		const expected = auctioneerFee + carveout + admin; // 36375

		const mockValuesWithDeductions = createMockValues({ AUCTIONEER_FEE_AMT: auctioneerFee });
		const result = evaluateFormula(
			"AUCTIONEER_FEE_AMT + CARVEOUT_AMOUNT + ADMIN_EXPENSES",
			mockValuesWithDeductions,
			resolveCrossStatement
		);
		expect(result).toBe(expected);
		expect(result).toBe(36375);
	});

	it("Net recovery value for raw materials (INV_RAW * NOLV_RAW_PCT)", () => {
		const mockValues = createMockValues();
		const result = evaluateFormula("INV_RAW * NOLV_RAW_PCT", mockValues, resolveCrossStatement);
		// Expected: 100000 * 0.65 = 65000
		expect(result).toBe(65000);
	});

	it("Net recovery value for WIP (INV_WIP * NOLV_WIP_PCT)", () => {
		const mockValues = createMockValues();
		const result = evaluateFormula("INV_WIP * NOLV_WIP_PCT", mockValues, resolveCrossStatement);
		// Expected: 50000 * 0.25 = 12500
		expect(result).toBe(12500);
	});

	it("Net recovery value for finished goods (INV_FG * NOLV_FG_PCT)", () => {
		const mockValues = createMockValues();
		const result = evaluateFormula("INV_FG * NOLV_FG_PCT", mockValues, resolveCrossStatement);
		// Expected: 150000 * 0.70 = 105000
		expect(result).toBe(105000);
	});

	it("Total net liquidation value (sum of all NOLV-adjusted categories)", () => {
		const mockValues = createMockValues({
			NET_RAW_RECOVERY: 65000,
			NET_WIP_RECOVERY: 12500,
			NET_FG_RECOVERY: 105000,
		});
		const expected = 65000 + 12500 + 105000; // 182500

		const result = evaluateFormula(
			"NET_RAW_RECOVERY + NET_WIP_RECOVERY + NET_FG_RECOVERY",
			mockValues,
			resolveCrossStatement
		);
		expect(result).toBe(expected);
		expect(result).toBe(182500);
	});

	it("Final net collateral recovery (total NOLV less all deductions)", () => {
		const totalNetLiq = 182500; // From above test
		const totalDeductions = 36375; // Auctioneer (11375) + Carveout (15000) + Admin (10000)
		const expected = totalNetLiq - totalDeductions; // 146125

		const mockValuesWithTotals = createMockValues({
			TOTAL_NET_LIQ: totalNetLiq,
			TOTAL_DEDUCTIONS: totalDeductions,
		});
		const result = evaluateFormula(
			"TOTAL_NET_LIQ - TOTAL_DEDUCTIONS",
			mockValuesWithTotals,
			resolveCrossStatement
		);
		expect(result).toBe(expected);
		expect(result).toBe(146125);
	});

	it("Recovery ratio: Net collateral recovery / Total gross liquidation", () => {
		const totalGross = 227500;
		const netRecovery = 146125;

		const mockValuesWithRatio = createMockValues({
			TOTAL_GROSS_LIQ: totalGross,
			NET_COLLATERAL_RECOVERY: netRecovery,
		});
		const result = evaluateFormula(
			"NET_COLLATERAL_RECOVERY / TOTAL_GROSS_LIQ",
			mockValuesWithRatio,
			resolveCrossStatement
		);
		// 146125 / 227500 = 0.642307...
		expect(result).toBeCloseTo(0.6423, 4); // 64.23% recovery after all deductions
	});

	it("Edge case: Zero inventory across all categories", () => {
		const zeroValues = createMockValues({
			INV_RAW: 0,
			INV_WIP: 0,
			INV_FG: 0,
			TOTAL_NET_LIQ: 0,
			TOTAL_DEDUCTIONS: 25000, // Fees + carve-outs + admin
		});
		// With zero inventory, NOLV totals zero, but deductions remain.
		// Net recovery = 0 - 25000 = -25000 (negative, indicating shortfall).
		const result = evaluateFormula(
			"TOTAL_NET_LIQ - TOTAL_DEDUCTIONS",
			zeroValues,
			resolveCrossStatement
		);
		expect(result).toBe(-25000);
	});

	it("Edge case: High liquidation rates but significant deductions", () => {
		// Gross: (200k * 0.95) + 0 + (200k * 0.95) = 190k + 190k = 380k
		// Auctioneer: 380k * 0.10 = 38k
		// Total deductions: 38k + 50k + 30k = 118k
		// NOLV: (200k * 0.85) + 0 + (200k * 0.85) = 170k + 170k = 340k
		// Net recovery: 340k - 118k = 222k

		const highRateValues = createMockValues({
			TOTAL_NET_LIQ: 340000,
			AUCTIONEER_FEE_AMT: 38000,
			CARVEOUT_AMOUNT: 50000,
			ADMIN_EXPENSES: 30000,
		});

		const result = evaluateFormula(
			"TOTAL_NET_LIQ - AUCTIONEER_FEE_AMT - CARVEOUT_AMOUNT - ADMIN_EXPENSES",
			highRateValues,
			resolveCrossStatement
		);
		expect(result).toBe(222000);
	});
});
