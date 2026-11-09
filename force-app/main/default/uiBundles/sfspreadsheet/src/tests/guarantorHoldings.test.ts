import { describe, expect, it } from "vitest";
import {
	adjustedNetWorth,
	eligibleLiquidityForHolding,
	findDuplicateGuaranteedExposures,
	netEquityForHolding,
	ownershipAdjustedValue,
	totalContingentExposure,
	totalPersonalDebtService,
	type GuaranteeRecord,
} from "../editing/guarantorHoldings";

describe("ownershipAdjustedValue — FL-047's acceptance gate", () => {
	it("a null ownershipShare is treated as sole ownership (100%)", () => {
		expect(ownershipAdjustedValue({ grossValue: 100, ownershipShare: null, encumberedAmount: null, liquidityAdjustment: null })).toBe(100);
	});

	it("a 50% joint interest contributes only half the gross value", () => {
		expect(ownershipAdjustedValue({ grossValue: 100, ownershipShare: 0.5, encumberedAmount: null, liquidityAdjustment: null })).toBe(50);
	});
});

describe("netEquityForHolding and eligibleLiquidityForHolding — FL-048/FL-049's double-deduction and liquidity-haircut gates", () => {
	it("net equity is gross value less encumbrance, before any ownership split", () => {
		expect(netEquityForHolding({ grossValue: 500, ownershipShare: 0.5, encumberedAmount: 200, liquidityAdjustment: null })).toBe(300);
	});

	it("a fully-encumbered holding floors eligible liquidity at zero, not negative", () => {
		const result = eligibleLiquidityForHolding({ grossValue: 100, ownershipShare: 1, encumberedAmount: 150, liquidityAdjustment: null });
		expect(result).toBe(0);
	});

	it("eligible liquidity applies ownership share AND the liquidity haircut, in that order, to net equity", () => {
		// grossValue 1000, encumbered 200 -> net equity 800; ownership 50% -> 400; haircut 20% -> 320
		const result = eligibleLiquidityForHolding({ grossValue: 1000, ownershipShare: 0.5, encumberedAmount: 200, liquidityAdjustment: 0.2 });
		expect(result).toBe(320);
	});

	it("no encumbrance and no haircut: eligible liquidity equals the ownership-adjusted value", () => {
		expect(eligibleLiquidityForHolding({ grossValue: 100, ownershipShare: 0.5, encumberedAmount: null, liquidityAdjustment: null })).toBe(50);
	});
});

describe("totalPersonalDebtService — AT-026's joint-mortgage allocation gate", () => {
	it("a joint mortgage with a 50% liability share contributes only half its annual payment", () => {
		const total = totalPersonalDebtService([{ annualPayment: 24000, ownershipShare: 0.5 }]);
		expect(total).toBe(12000);
	});

	it("a null ownershipShare is treated as sole liability (100%)", () => {
		const total = totalPersonalDebtService([{ annualPayment: 24000, ownershipShare: null }]);
		expect(total).toBe(24000);
	});

	it("sums multiple mortgages, each with its own share", () => {
		const total = totalPersonalDebtService([
			{ annualPayment: 24000, ownershipShare: 0.5 },
			{ annualPayment: 12000, ownershipShare: null },
		]);
		expect(total).toBe(12000 + 12000);
	});
});

describe("adjustedNetWorth — FL-055's acceptance gate, and the no-double-deduction rule", () => {
	it("subtracts total contingent exposure from reported net worth", () => {
		expect(adjustedNetWorth(500, 100)).toBe(400);
	});

	it("preserves a negative result -- net worth and adjusted net worth can both legitimately be negative", () => {
		expect(adjustedNetWorth(-50, 100)).toBe(-150);
	});

	it("zero contingent exposure leaves net worth unchanged", () => {
		expect(adjustedNetWorth(500, 0)).toBe(500);
	});
});

describe("totalContingentExposure", () => {
	it("sums every guarantee's amount", () => {
		expect(totalContingentExposure([{ amount: 100, guaranteedExposureId: "opp-1" }, { amount: 50, guaranteedExposureId: "opp-2" }])).toBe(150);
	});

	it("empty list sums to zero", () => {
		expect(totalContingentExposure([])).toBe(0);
	});
});

describe("findDuplicateGuaranteedExposures — FS-21/AT-026's literal 'no automatic double counting' gate", () => {
	it("flags the same guarantor's guarantee of the same exposure entered twice", () => {
		const guarantees: GuaranteeRecord[] = [
			{ amount: 100, guaranteedExposureId: "opp-1", guarantorSpreadId: "guarantor-A" },
			{ amount: 100, guaranteedExposureId: "opp-1", guarantorSpreadId: "guarantor-A" },
		];
		const duplicates = findDuplicateGuaranteedExposures(guarantees);
		expect(duplicates).toHaveLength(1);
		expect(duplicates[0].guaranteedExposureId).toBe("opp-1");
	});

	it("does NOT flag two different guarantors backing the same exposure -- legitimate co-guarantee, not a duplicate", () => {
		const guarantees: GuaranteeRecord[] = [
			{ amount: 100, guaranteedExposureId: "opp-1", guarantorSpreadId: "guarantor-A" },
			{ amount: 100, guaranteedExposureId: "opp-1", guarantorSpreadId: "guarantor-B" },
		];
		expect(findDuplicateGuaranteedExposures(guarantees)).toHaveLength(0);
	});

	it("does not flag rows with no guaranteedExposureId -- nothing to compare", () => {
		const guarantees: GuaranteeRecord[] = [
			{ amount: 100, guaranteedExposureId: null, guarantorSpreadId: "guarantor-A" },
			{ amount: 100, guaranteedExposureId: null, guarantorSpreadId: "guarantor-A" },
		];
		expect(findDuplicateGuaranteedExposures(guarantees)).toHaveLength(0);
	});

	it("does not flag two different exposures from the same guarantor", () => {
		const guarantees: GuaranteeRecord[] = [
			{ amount: 100, guaranteedExposureId: "opp-1", guarantorSpreadId: "guarantor-A" },
			{ amount: 100, guaranteedExposureId: "opp-2", guarantorSpreadId: "guarantor-A" },
		];
		expect(findDuplicateGuaranteedExposures(guarantees)).toHaveLength(0);
	});
});
