/**
 * Guarantor holdings/liability calculation core — FS-21 (ownership-adjusted,
 * liquid, and eligible asset values; contingent-exposure double-counting
 * prevention). See docs/financial-spreading/guarantor-cashflow-contract.md
 * for the full policy this implements.
 *
 * Pure functions: no AG Grid, no Salesforce, no store access, matching
 * lboDebtSchedule.ts's / lboSponsorReturns.ts's convention in this
 * directory. Not yet wired into financialGridColumnBuilder.tsx or
 * DetailItemList.tsx — that requires the new Financial_Detail_Item__c
 * fields (Ownership_Share__c, Encumbered_Amount__c, Liquidity_Adjustment_
 * Percent__c, Guaranteed_Exposure__c, Outstanding_Balance__c) and the new
 * Mortgage_Detail/Guarantee_Detail Detail_Type__c values to exist in the
 * org (not yet deployed) and a UI for entering them (not yet built). This
 * module is the tested calculation core those follow-up pieces will call
 * into.
 */

/** One itemized holding (HNW_Holding row) as relevant to ownership/liquidity adjustment. Mirrors NF-061/062/063/064. */
export interface HoldingDetail {
	/** Gross asset value as entered (Financial_Detail_Item__c.Amount__c). */
	grossValue: number;
	/** This guarantor's ownership share, 0-1 (e.g. 0.5 for a 50% joint interest). Null means sole ownership (100%) -- the default every existing holding row implicitly has today. */
	ownershipShare: number | null;
	/** The portion of grossValue that is pledged/secured/restricted (Encumbered_Amount__c). Null/0 means unencumbered. */
	encumberedAmount: number | null;
	/** The haircut, 0-1, applied to net equity to reach eligible/available-liquidity value (Liquidity_Adjustment_Percent__c). Null/0 means fully liquid. */
	liquidityAdjustment: number | null;
}

/** One itemized mortgage/loan (Mortgage_Detail row) linked to a holding. Mirrors FL-052. */
export interface MortgageDetail {
	/** Annual payment (Amount__c on a Mortgage_Detail row) -- feeds PFS_DEBT_SERVICE, not the balance. */
	annualPayment: number;
	/** This guarantor's liability share, 0-1. Null means sole liability (100%), same convention as HoldingDetail.ownershipShare. */
	ownershipShare: number | null;
}

/** One contingent guarantee (Guarantee_Detail row). Mirrors NF-068. */
export interface GuaranteeDetail {
	/** The amount of this specific guarantee. */
	amount: number;
	/** A stable identifier for the exposure this guarantee backs (Guaranteed_Exposure__c, an Opportunity Id) -- used to detect a duplicate across multiple guarantor spreads, not to compute this one spread's own total. */
	guaranteedExposureId: string | null;
}

/**
 * This guarantor's ownership-adjusted share of one holding's gross value.
 * Null ownershipShare is treated as 1 (sole ownership) -- see HoldingDetail's
 * own doc comment. FL-047's "only the guarantor's applicable ownership
 * share enters adjusted available liquidity" acceptance gate.
 */
export function ownershipAdjustedValue(holding: HoldingDetail): number {
	const share = holding.ownershipShare ?? 1;
	return holding.grossValue * share;
}

/**
 * Net equity for one holding: gross value (NOT ownership-adjusted -- the
 * encumbrance is against the whole asset, regardless of this guarantor's
 * fractional share of it) less whatever portion is pledged/secured. This is
 * the gross/net distinction FL-048 asks for; it does NOT double-subtract
 * against PFS_TOTAL_LIAB -- see guarantor-cashflow-contract.md's double-
 * deduction rule and this module's `adjustedNetWorth` below.
 */
export function netEquityForHolding(holding: HoldingDetail): number {
	return holding.grossValue - (holding.encumberedAmount ?? 0);
}

/**
 * Eligible/available-liquidity value for one holding: this guarantor's
 * ownership-adjusted net equity, after the stated liquidity haircut.
 * FL-049's "pledged or restricted holdings remain visible but are excluded
 * from freely available liquidity" acceptance gate -- a fully-encumbered
 * holding (encumberedAmount >= grossValue) correctly floors at 0, not a
 * negative "available" liquidity figure.
 */
export function eligibleLiquidityForHolding(holding: HoldingDetail): number {
	const share = holding.ownershipShare ?? 1;
	const netEquity = Math.max(0, netEquityForHolding(holding)) * share;
	const haircut = holding.liquidityAdjustment ?? 0;
	return netEquity * (1 - haircut);
}

/**
 * Total annual personal debt service across every Mortgage_Detail row,
 * ownership-adjusted the same way holdings are -- feeds the new
 * PFS_DEBT_SERVICE detail-aggregated line item. A joint mortgage with a 50%
 * liability share contributes only half its annual payment to THIS
 * guarantor's own personal cash-flow statement, consistent with the single
 * declared ownership/liability policy in guarantor-cashflow-contract.md
 * (see DEC-004).
 */
export function totalPersonalDebtService(mortgages: readonly MortgageDetail[]): number {
	return mortgages.reduce((sum, m) => sum + m.annualPayment * (m.ownershipShare ?? 1), 0);
}

/**
 * Adjusted net worth: reported net worth (PFS_TOTAL_ASSETS - PFS_TOTAL_LIAB,
 * computed exactly as today, unchanged) less total contingent exposure.
 * Deliberately does NOT re-subtract any holding's Encumbered_Amount__c --
 * that encumbrance already reduced the asset's own net-equity figure
 * (see netEquityForHolding) and, separately, the secured loan itself is
 * already counted once in full within PFS_TOTAL_LIAB (via PFS_MORTGAGES or
 * the new PFS_DEBT_SERVICE-feeding Mortgage_Detail rows) -- counting it a
 * third time here would be exactly the double deduction FS-21/FL-048 warns
 * against. Reported net worth can legitimately be negative (SignedBalance,
 * per financial-policy.md SS4); this function preserves that sign, it does
 * not floor at zero.
 */
export function adjustedNetWorth(reportedNetWorth: number, totalContingentExposure: number): number {
	return reportedNetWorth - totalContingentExposure;
}

/**
 * Sums every Guarantee_Detail row's amount for THIS ONE guarantor spread --
 * the straightforward total PFS_CONTINGENT_EXPOSURE aggregates. Does not,
 * by itself, detect a cross-spread duplicate -- see
 * `findDuplicateGuaranteedExposures` for that check, which must be run
 * across every Guarantor spread in the org, not within one spread's own
 * detail rows (where a true duplicate would be unusual but not the
 * documented risk).
 */
export function totalContingentExposure(guarantees: readonly GuaranteeDetail[]): number {
	return guarantees.reduce((sum, g) => sum + g.amount, 0);
}

export interface GuaranteeRecord extends GuaranteeDetail {
	/** The guarantor (Contact) spread this guarantee row belongs to -- distinguishes "the same guarantor listed the same exposure twice" from "two different guarantors both guarantee the same exposure," which is a legitimate, non-duplicate co-guarantee arrangement, not an error. */
	guarantorSpreadId: string;
}

/**
 * FS-21/AT-026's literal "contingent guarantees remain visible without
 * automatic double counting" gate: flags every (guarantorSpreadId,
 * guaranteedExposureId) pair that appears more than once -- i.e. the SAME
 * guarantor's guarantee of the SAME borrower exposure entered twice,
 * whether by duplicate data entry on one spread or by being re-entered on
 * a second Guarantor spread for the same individual. Rows with a null
 * guaranteedExposureId are never flagged (nothing to compare), matching
 * Guaranteed_Exposure__c's own "optional, not required" field design.
 * Two DIFFERENT guarantors backing the same exposure is NOT flagged --
 * that is ordinary, legitimate co-guarantee structuring, not a duplicate.
 */
export function findDuplicateGuaranteedExposures(guarantees: readonly GuaranteeRecord[]): GuaranteeRecord[] {
	const seen = new Map<string, GuaranteeRecord>();
	const duplicates: GuaranteeRecord[] = [];

	for (const g of guarantees) {
		if (!g.guaranteedExposureId) continue;
		const key = `${g.guarantorSpreadId}:${g.guaranteedExposureId}`;
		if (seen.has(key)) {
			duplicates.push(g);
		} else {
			seen.set(key, g);
		}
	}

	return duplicates;
}
