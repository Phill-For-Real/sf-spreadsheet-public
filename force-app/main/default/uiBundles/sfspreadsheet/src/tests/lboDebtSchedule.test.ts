import { describe, expect, it } from "vitest";
import {
	allocateSweep,
	calculateEndingBalance,
	calculateInterest,
	calculateMandatoryAmortisation,
	calculatePeriodForAllTranches,
	calculateRevolverDrawOrPaydown,
	calculateSweepEligibleCash,
	dayCountFraction,
	type DebtTrancheTerms,
} from "../editing/lboDebtSchedule";

function baseTerms(overrides: Partial<DebtTrancheTerms> = {}): DebtTrancheTerms {
	return {
		trancheType: "TermLoanA",
		facilityCommitment: null,
		referenceRate: "SOFR",
		referenceRateValue: 0.05,
		interestMargin: 0.03,
		interestFloor: null,
		dayCountBasis: "Actual360",
		originalFace: 1000,
		mandatoryAmortisationPercent: 0.01,
		cashSweepPercent: 0.5,
		repaymentPriority: 1,
		isMaturityPeriod: false,
		...overrides,
	};
}

describe("dayCountFraction", () => {
	it("computes Actual360 correctly", () => {
		expect(dayCountFraction(90, "Actual360")).toBeCloseTo(0.25, 10);
	});
	it("computes Actual365 correctly", () => {
		expect(dayCountFraction(365, "Actual365")).toBe(1);
	});
	it("computes Thirty360 correctly", () => {
		expect(dayCountFraction(30, "Thirty360")).toBeCloseTo(1 / 12, 10);
	});
});

describe("calculateInterest", () => {
	it("computes cash interest for a floating-rate term loan at reference + margin", () => {
		const terms = baseTerms({ referenceRate: "SOFR", referenceRateValue: 0.05, interestMargin: 0.03 });
		const { cashInterest, pikInterest } = calculateInterest(1000, terms, 90);
		expect(cashInterest).toBeCloseTo(1000 * 0.08 * 0.25, 6);
		expect(pikInterest).toBe(0);
	});

	it("applies the interest floor when the reference rate is below it", () => {
		const terms = baseTerms({ referenceRate: "SOFR", referenceRateValue: 0.01, interestMargin: 0.03, interestFloor: 0.02 });
		const { cashInterest } = calculateInterest(1000, terms, 90);
		// floor(0.02) + margin(0.03) = 0.05, not referenceRateValue(0.01) + margin(0.03) = 0.04
		expect(cashInterest).toBeCloseTo(1000 * 0.05 * 0.25, 6);
	});

	it("ignores referenceRateValue entirely for a Fixed-rate tranche", () => {
		const terms = baseTerms({ referenceRate: "Fixed", referenceRateValue: 0.99, interestMargin: 0.07 });
		const { cashInterest } = calculateInterest(1000, terms, 360);
		expect(cashInterest).toBeCloseTo(1000 * 0.07 * 1, 6);
	});

	it("a PIK-only mezzanine tranche produces zero cash interest and all-PIK accrual", () => {
		const terms = baseTerms({
			trancheType: "Mezzanine",
			referenceRate: "Fixed",
			interestMargin: 0.12,
			mezzanineCashInterestFlag: false,
			originalFace: null,
			mandatoryAmortisationPercent: null,
		});
		const { cashInterest, pikInterest } = calculateInterest(500, terms, 360);
		expect(cashInterest).toBe(0);
		expect(pikInterest).toBeCloseTo(500 * 0.12, 6);
	});

	it("a cash-pay mezzanine tranche produces cash interest, not PIK", () => {
		const terms = baseTerms({
			trancheType: "Mezzanine",
			referenceRate: "Fixed",
			interestMargin: 0.1,
			mezzanineCashInterestFlag: true,
			originalFace: null,
			mandatoryAmortisationPercent: null,
		});
		const { cashInterest, pikInterest } = calculateInterest(500, terms, 360);
		expect(cashInterest).toBeCloseTo(50, 6);
		expect(pikInterest).toBe(0);
	});
});

describe("calculateMandatoryAmortisation", () => {
	it("computes scheduled amortization as a percent of ORIGINAL face, not current balance", () => {
		const terms = baseTerms({ originalFace: 1000, mandatoryAmortisationPercent: 0.05 });
		// beginning balance has already paid down to 100, but scheduled amort is still 5% of the ORIGINAL 1000 = 50
		expect(calculateMandatoryAmortisation(100, terms)).toBe(50);
	});

	it("caps scheduled amortization at the outstanding balance — FL-072's acceptance gate", () => {
		const terms = baseTerms({ originalFace: 1000, mandatoryAmortisationPercent: 0.5 });
		// 50% of 1000 = 500, but only 30 remains outstanding
		expect(calculateMandatoryAmortisation(30, terms)).toBe(30);
	});

	it("a balloon on the maturity period claims the ENTIRE remaining balance, not the scheduled percent", () => {
		const terms = baseTerms({ originalFace: 1000, mandatoryAmortisationPercent: 0.01, isMaturityPeriod: true });
		expect(calculateMandatoryAmortisation(437, terms)).toBe(437);
	});

	it("returns 0 for a tranche with no amortization schedule (Revolver/Mezzanine)", () => {
		const terms = baseTerms({ originalFace: null, mandatoryAmortisationPercent: null });
		expect(calculateMandatoryAmortisation(500, terms)).toBe(0);
	});
});

describe("calculateSweepEligibleCash", () => {
	it("is FCF after mandatory uses, minus the minimum-cash floor", () => {
		expect(calculateSweepEligibleCash(500, 100)).toBe(400);
	});

	it("never goes negative — a shortfall below minimum cash is zero sweep-eligible cash, not a negative number", () => {
		expect(calculateSweepEligibleCash(50, 100)).toBe(0);
	});

	it("a negative FCF_POST_MANDATORY also produces zero sweep-eligible cash, not a negative repayment — FL-090's gate", () => {
		expect(calculateSweepEligibleCash(-200, 100)).toBe(0);
	});
});

describe("allocateSweep", () => {
	it("allocates to the single highest-priority (lowest number) tranche first, fully, before the next", () => {
		const tranches = [
			{ trancheType: "TermLoanA" as const, beginningBalance: 1000, mandatoryAmortisation: 0, cashSweepPercent: 1, repaymentPriority: 1 },
			{ trancheType: "TermLoanB" as const, beginningBalance: 1000, mandatoryAmortisation: 0, cashSweepPercent: 1, repaymentPriority: 2 },
		];
		const result = allocateSweep(100, tranches);
		expect(result.get("TermLoanA")).toBe(100);
		expect(result.get("TermLoanB")).toBe(0);
	});

	it("caps each tranche's sweep at its own outstanding balance after mandatory amortization", () => {
		const tranches = [{ trancheType: "TermLoanA" as const, beginningBalance: 50, mandatoryAmortisation: 20, cashSweepPercent: 1, repaymentPriority: 1 }];
		// outstanding after mandatory = 30; sweep requests 100% of 1000 available cash, but caps at 30
		const result = allocateSweep(1000, tranches);
		expect(result.get("TermLoanA")).toBe(30);
	});

	it("excludes a tranche with no cashSweepPercent entirely", () => {
		const tranches = [{ trancheType: "Revolver" as const, beginningBalance: 1000, mandatoryAmortisation: 0, cashSweepPercent: null, repaymentPriority: 1 }];
		const result = allocateSweep(500, tranches);
		expect(result.has("Revolver")).toBe(false);
	});

	it("spreads partial sweep percent across remaining cash, carrying the leftover to the next priority tranche", () => {
		const tranches = [
			{ trancheType: "TermLoanA" as const, beginningBalance: 1000, mandatoryAmortisation: 0, cashSweepPercent: 0.5, repaymentPriority: 1 },
			{ trancheType: "TermLoanB" as const, beginningBalance: 1000, mandatoryAmortisation: 0, cashSweepPercent: 1, repaymentPriority: 2 },
		];
		const result = allocateSweep(100, tranches);
		expect(result.get("TermLoanA")).toBe(50);
		expect(result.get("TermLoanB")).toBe(50); // 100% of the remaining 50
	});
});

describe("calculateRevolverDrawOrPaydown", () => {
	it("draws exactly the shortfall when FCF is negative and capacity is sufficient", () => {
		expect(calculateRevolverDrawOrPaydown(-30, 0, 100, 0)).toBe(30);
	});

	it("caps the draw at remaining facility capacity — FL-067's acceptance gate", () => {
		expect(calculateRevolverDrawOrPaydown(-80, 70, 100, 0)).toBe(30); // only 30 of capacity remains (100-70)
	});

	it("reports a paydown (negative) sourced from the sweep allocation when FCF is positive", () => {
		expect(calculateRevolverDrawOrPaydown(100, 50, 200, 40)).toBe(-40);
	});
});

describe("calculateEndingBalance", () => {
	it("rolls forward: beginning - mandatory - sweep + PIK", () => {
		expect(calculateEndingBalance(1000, 50, 100, 0)).toBe(850);
	});

	it("PIK interest increases the ending balance (mezzanine)", () => {
		expect(calculateEndingBalance(500, 0, 0, 60)).toBe(560);
	});
});

describe("calculatePeriodForAllTranches — full integration, no circularity", () => {
	it("computes a consistent period across TLA + TLB with sweep priority, no manual entry needed", () => {
		const tla = baseTerms({ trancheType: "TermLoanA", originalFace: 1000, mandatoryAmortisationPercent: 0.01, cashSweepPercent: 1, repaymentPriority: 1 });
		const tlb = baseTerms({ trancheType: "TermLoanB", originalFace: 2000, mandatoryAmortisationPercent: 0.0025, cashSweepPercent: 1, repaymentPriority: 2 });

		const results = calculatePeriodForAllTranches(
			[
				{ terms: tla, beginningBalance: 1000 },
				{ terms: tlb, beginningBalance: 2000 },
			],
			90,
			200, // fcfUnlevered
			10, // minimumCash
		);

		const tlaResult = results.find((r) => r.trancheType === "TermLoanA")!;
		const tlbResult = results.find((r) => r.trancheType === "TermLoanB")!;

		// Mandatory amort: TLA = 1000*0.01=10, TLB = 2000*0.0025=5
		expect(tlaResult.mandatoryAmortisation).toBe(10);
		expect(tlbResult.mandatoryAmortisation).toBe(5);

		// TLA gets priority-1 sweep: all remaining cash after mandatory/interest/minimum goes to it first, capped at its own outstanding (1000-10=990)
		expect(tlaResult.sweepPaydown).toBeGreaterThan(0);
		expect(tlaResult.sweepPaydown).toBeLessThanOrEqual(990);

		// No tranche's ending balance exceeds its beginning balance (nothing increases principal except PIK, which neither tranche has)
		expect(tlaResult.endingBalance).toBeLessThanOrEqual(1000);
		expect(tlbResult.endingBalance).toBeLessThanOrEqual(2000);
	});

	it("a fully repaid tranche (outstanding reaches zero) receives no further sweep — FS-18's literal acceptance gate", () => {
		const almostPaidOff = baseTerms({ trancheType: "TermLoanA", originalFace: 1000, mandatoryAmortisationPercent: 1, cashSweepPercent: 1, repaymentPriority: 1 });
		// mandatory amort = 100% of original face = 1000, but beginning balance is only 5 — capped at 5, fully repaid
		const results = calculatePeriodForAllTranches([{ terms: almostPaidOff, beginningBalance: 5 }], 90, 1000, 0);
		const result = results[0];
		expect(result.mandatoryAmortisation).toBe(5); // capped, not 1000
		expect(result.sweepPaydown).toBe(0); // nothing left outstanding to sweep
		expect(result.endingBalance).toBe(0);
	});

	it("a negative FCF produces a revolver draw, not an impossible negative paydown on the term loans", () => {
		const revolver = baseTerms({ trancheType: "Revolver", facilityCommitment: 500, originalFace: null, mandatoryAmortisationPercent: null, cashSweepPercent: null, referenceRate: "Fixed", interestMargin: 0.05 });
		const tla = baseTerms({ trancheType: "TermLoanA", originalFace: 1000, mandatoryAmortisationPercent: 0.01, cashSweepPercent: 1, repaymentPriority: 1 });

		const results = calculatePeriodForAllTranches(
			[
				{ terms: revolver, beginningBalance: 0 },
				{ terms: tla, beginningBalance: 1000 },
			],
			90,
			-50, // fcfUnlevered is already negative before even interest/amort
			10,
		);

		const revolverResult = results.find((r) => r.trancheType === "Revolver")!;
		const tlaResult = results.find((r) => r.trancheType === "TermLoanA")!;

		expect(revolverResult.revolverDrawOrPaydown).toBeGreaterThan(0); // a draw, not undefined/negative
		expect(tlaResult.sweepPaydown).toBe(0); // no sweep possible when cash is already short
		expect(tlaResult.mandatoryAmortisation).toBeGreaterThan(0); // mandatory amort still due regardless of shortfall (a real funding gap, not silently skipped)
	});
});
