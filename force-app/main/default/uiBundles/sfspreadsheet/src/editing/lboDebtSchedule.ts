/**
 * LBO debt-schedule calculation core — FS-18 (mandatory cash waterfall),
 * FS-19 (mezzanine cash interest). Implements the 5-step, non-circular
 * calculation order specified in
 * docs/financial-spreading/lbo-loan-schedule-contract.md §3: interest on
 * BEGINNING balance only, then mandatory amortization (capped at
 * outstanding, with a balloon override at maturity), then sweep-eligible
 * cash, then priority-ordered sweep allocation, then ending balance.
 *
 * Pure functions: no AG Grid, no Salesforce, no store access, matching the
 * existing formulaEvaluator.ts convention in this directory. Not yet wired
 * into financialGridColumnBuilder.tsx — that requires Debt_Tranche__c to
 * exist in the org (not yet deployed) and a UI for entering tranche terms
 * (not yet built). This module is the tested calculation core those two
 * follow-up pieces will call into.
 */

export type TrancheType = "Revolver" | "TermLoanA" | "TermLoanB" | "Mezzanine";
export type ReferenceRateType = "SOFR" | "Fixed" | "Prime";
export type DayCountBasis = "Actual360" | "Actual365" | "Thirty360";

/** The static contract terms for one debt tranche — maps to Debt_Tranche__c's proposed fields (lbo-loan-schedule-contract.md §2). */
export interface DebtTrancheTerms {
	trancheType: TrancheType;
	/** Revolver only; null for term loans and mezzanine. */
	facilityCommitment: number | null;
	referenceRate: ReferenceRateType;
	/** The current reference-rate print (e.g. SOFR spot). Ignored when referenceRate is "Fixed". */
	referenceRateValue: number;
	interestMargin: number;
	/** Optional rate floor applied to referenceRateValue before adding the margin. */
	interestFloor: number | null;
	dayCountBasis: DayCountBasis;
	/** Original face amount — the base for Mandatory_Amortisation_Percent__c, which is always a percent of ORIGINAL face, not current balance. Null for Revolver/Mezzanine (neither amortizes on a fixed schedule). */
	originalFace: number | null;
	/** Percent of originalFace due as mandatory principal each period. Null for Revolver/Mezzanine. */
	mandatoryAmortisationPercent: number | null;
	/** Percent of sweep-eligible cash allocated to this tranche. Null/0 means this tranche never participates in an optional sweep. */
	cashSweepPercent: number | null;
	/** Lower number = paid first by the sweep. Ignored for tranches with no cashSweepPercent. */
	repaymentPriority: number;
	/** Whether this period's end date is on/after maturity — triggers a balloon (entire remaining balance becomes due as mandatory, not swept). */
	isMaturityPeriod: boolean;
	/** Mezzanine only: true if this instrument has a cash-pay component (produces MEZZ_CASH_INTEREST); false means PIK-only (zero cash interest, confirmed EnteredZero per financial-policy.md §11 — not NotApplicable, see lbo-loan-schedule-contract.md §4). */
	mezzanineCashInterestFlag?: boolean;
}

/** One period's calculated results for one tranche. */
export interface TrancheCalculationResult {
	trancheType: TrancheType;
	beginningBalance: number;
	/** Cash interest only — zero for a PIK-only Mezzanine tranche. */
	cashInterest: number;
	/** Non-cash — zero for every tranche except PIK Mezzanine. */
	pikInterest: number;
	mandatoryAmortisation: number;
	sweepPaydown: number;
	/** Revolver only: positive = draw, negative = paydown-via-sweep (sweep is reported separately as sweepPaydown for consistency across tranche types; a revolver's "sweepPaydown" IS its draw/paydown figure, kept in this one field rather than splitting revolver into a 6th special case). */
	revolverDrawOrPaydown?: number;
	endingBalance: number;
}

const DAY_COUNT_DENOMINATOR: Record<DayCountBasis, number> = {
	Actual360: 360,
	Actual365: 365,
	Thirty360: 360,
};

/**
 * Fraction of a year this period represents, for interest accrual. Thirty360
 * treats every period as exactly 30 days per the convention's own name —
 * periodDays is still the caller's job to supply (e.g. 30 for a monthly
 * period under Thirty360, ~91 for a quarterly period under Actual360/365);
 * this function only picks the denominator, matching Day_Count_Basis__c's
 * purpose of governing accrual once periodDays is known, not of fixing a
 * universal period length no matter how periods are actually modeled.
 */
export function dayCountFraction(periodDays: number, basis: DayCountBasis): number {
	return periodDays / DAY_COUNT_DENOMINATOR[basis];
}

/** Step 1: interest on the BEGINNING balance only (never ending — this is what avoids interest/sweep circularity by construction). */
export function calculateInterest(
	beginningBalance: number,
	terms: DebtTrancheTerms,
	periodDays: number,
): { cashInterest: number; pikInterest: number } {
	if (terms.trancheType === "Mezzanine" && !terms.mezzanineCashInterestFlag) {
		// PIK-only: all accrued interest capitalizes into principal, zero cash interest.
		const rate = terms.referenceRate === "Fixed" ? terms.interestMargin : effectiveRate(terms);
		const pik = beginningBalance * rate * dayCountFraction(periodDays, terms.dayCountBasis);
		return { cashInterest: 0, pikInterest: pik };
	}

	const rate = terms.referenceRate === "Fixed" ? terms.interestMargin : effectiveRate(terms);
	const cash = beginningBalance * rate * dayCountFraction(periodDays, terms.dayCountBasis);
	return { cashInterest: cash, pikInterest: 0 };
}

function effectiveRate(terms: DebtTrancheTerms): number {
	const base = terms.interestFloor !== null ? Math.max(terms.referenceRateValue, terms.interestFloor) : terms.referenceRateValue;
	return base + terms.interestMargin;
}

/** Step 2: mandatory amortization, capped at outstanding principal; a balloon on the maturity period claims the entire remaining balance. */
export function calculateMandatoryAmortisation(beginningBalance: number, terms: DebtTrancheTerms): number {
	if (terms.isMaturityPeriod) {
		return beginningBalance;
	}
	if (terms.originalFace === null || terms.mandatoryAmortisationPercent === null) {
		return 0;
	}
	const scheduled = terms.originalFace * terms.mandatoryAmortisationPercent;
	return Math.min(scheduled, beginningBalance);
}

/** Step 3: cash available for optional sweep after mandatory uses and the minimum-cash floor. Never negative — a shortfall is a funding gap the caller must surface, not a negative sweep. */
export function calculateSweepEligibleCash(fcfPostMandatory: number, minimumCash: number): number {
	return Math.max(0, fcfPostMandatory - minimumCash);
}

export interface SweepInput {
	trancheType: TrancheType;
	beginningBalance: number;
	mandatoryAmortisation: number;
	cashSweepPercent: number | null;
	repaymentPriority: number;
}

/** Step 4: allocate sweep-eligible cash across tranches strictly in Repayment_Priority__c order, each capped at its own remaining outstanding principal after mandatory amortization. */
export function allocateSweep(sweepEligibleCash: number, tranches: SweepInput[]): Map<TrancheType, number> {
	const result = new Map<TrancheType, number>();
	const sweepable = tranches
		.filter((t) => t.cashSweepPercent !== null && t.cashSweepPercent > 0)
		.sort((a, b) => a.repaymentPriority - b.repaymentPriority);

	let remaining = sweepEligibleCash;
	for (const tranche of sweepable) {
		const outstandingAfterMandatory = tranche.beginningBalance - tranche.mandatoryAmortisation;
		const requested = remaining * (tranche.cashSweepPercent as number);
		const applied = Math.min(requested, outstandingAfterMandatory, remaining);
		result.set(tranche.trancheType, Math.max(0, applied));
		remaining -= Math.max(0, applied);
	}
	return result;
}

/** Revolver special case of step 4: a draw (positive) only when fcfPostMandatory is negative and capacity remains; a paydown (negative) otherwise, sourced from sweep-eligible cash like any other tranche's sweep. */
export function calculateRevolverDrawOrPaydown(
	fcfPostMandatory: number,
	currentBalance: number,
	facilityCommitment: number,
	sweepAllocatedToRevolver: number,
): number {
	if (fcfPostMandatory < 0) {
		const shortfall = -fcfPostMandatory;
		const availableCapacity = Math.max(0, facilityCommitment - currentBalance);
		return Math.min(shortfall, availableCapacity);
	}
	// Surplus case: sweepAllocatedToRevolver (from allocateSweep) pays the revolver down, reported as a negative movement.
	return -sweepAllocatedToRevolver;
}

/** Step 5: ending balance from the four prior steps' outputs. */
export function calculateEndingBalance(
	beginningBalance: number,
	mandatoryAmortisation: number,
	sweepPaydown: number,
	pikInterest: number,
): number {
	return beginningBalance - mandatoryAmortisation - sweepPaydown + pikInterest;
}

/**
 * Runs the full 5-step sequence for one period across every tranche of one
 * spread. periodDaysByTranche lets callers pass a uniform period length
 * (the common case) or per-tranche overrides if ever needed; the ordinary
 * caller supplies the same number for every tranche in one period.
 */
export function calculatePeriodForAllTranches(
	tranches: { terms: DebtTrancheTerms; beginningBalance: number }[],
	periodDays: number,
	fcfUnlevered: number,
	minimumCash: number,
): TrancheCalculationResult[] {
	// Step 1 + 2 for every tranche first (no circularity — both depend only on beginning balances and static terms).
	const afterInterestAndAmort = tranches.map(({ terms, beginningBalance }) => {
		const { cashInterest, pikInterest } = calculateInterest(beginningBalance, terms, periodDays);
		const mandatoryAmortisation = calculateMandatoryAmortisation(beginningBalance, terms);
		return { terms, beginningBalance, cashInterest, pikInterest, mandatoryAmortisation };
	});

	const totalMandatoryAmort = afterInterestAndAmort.reduce((sum, t) => sum + t.mandatoryAmortisation, 0);
	const totalCashInterest = afterInterestAndAmort.reduce((sum, t) => sum + t.cashInterest, 0);
	const fcfPostMandatory = fcfUnlevered - totalMandatoryAmort - totalCashInterest;

	// Step 3.
	const sweepEligibleCash = calculateSweepEligibleCash(fcfPostMandatory, minimumCash);

	// Step 4 — non-revolver tranches sweep normally; revolver is the special case.
	const nonRevolver = afterInterestAndAmort.filter((t) => t.terms.trancheType !== "Revolver");
	const sweepAllocation = allocateSweep(
		sweepEligibleCash,
		nonRevolver.map((t) => ({
			trancheType: t.terms.trancheType,
			beginningBalance: t.beginningBalance,
			mandatoryAmortisation: t.mandatoryAmortisation,
			cashSweepPercent: t.terms.cashSweepPercent,
			repaymentPriority: t.terms.repaymentPriority,
		})),
	);

	const revolver = afterInterestAndAmort.find((t) => t.terms.trancheType === "Revolver");
	let revolverDrawOrPaydown: number | undefined;
	if (revolver) {
		// Revolver's own share of sweep-eligible cash (for paydown) is whatever's left after non-revolver tranches swept, respecting the same priority ordering — the revolver participates in allocateSweep's priority sort like any other tranche when it itself is being paid down, so re-run with ALL tranches including revolver for the paydown-direction case.
		const allSweepable = allocateSweep(
			sweepEligibleCash,
			afterInterestAndAmort.map((t) => ({
				trancheType: t.terms.trancheType,
				beginningBalance: t.beginningBalance,
				mandatoryAmortisation: t.mandatoryAmortisation,
				cashSweepPercent: t.terms.cashSweepPercent,
				repaymentPriority: t.terms.repaymentPriority,
			})),
		);
		const revolverSweepShare = allSweepable.get("Revolver") ?? 0;
		revolverDrawOrPaydown = calculateRevolverDrawOrPaydown(
			fcfPostMandatory,
			revolver.beginningBalance,
			revolver.terms.facilityCommitment ?? 0,
			revolverSweepShare,
		);
	}

	return afterInterestAndAmort.map((t) => {
		const isRevolver = t.terms.trancheType === "Revolver";
		const sweepPaydown = isRevolver ? Math.max(0, revolverDrawOrPaydown !== undefined && revolverDrawOrPaydown < 0 ? -revolverDrawOrPaydown : 0) : sweepAllocation.get(t.terms.trancheType) ?? 0;
		const endingBalance = isRevolver
			? t.beginningBalance + (revolverDrawOrPaydown ?? 0)
			: calculateEndingBalance(t.beginningBalance, t.mandatoryAmortisation, sweepPaydown, t.pikInterest);

		return {
			trancheType: t.terms.trancheType,
			beginningBalance: t.beginningBalance,
			cashInterest: t.cashInterest,
			pikInterest: t.pikInterest,
			mandatoryAmortisation: t.mandatoryAmortisation,
			sweepPaydown,
			revolverDrawOrPaydown: isRevolver ? revolverDrawOrPaydown : undefined,
			endingBalance,
		};
	});
}
