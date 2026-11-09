/**
 * LBO sponsor-returns calculation core — FS-23 (ownership-aware sponsor
 * proceeds, replacing the 100%-to-sponsor default) and FS-09 (dated
 * sponsor cash flows as an alternative to the existing two-point
 * annualized IRR mode). See
 * docs/financial-spreading/lbo-returns-contract.md for the full policy
 * this implements.
 *
 * Pure functions, no AG Grid/Salesforce/store access, matching
 * formulaEvaluator.ts's and lboDebtSchedule.ts's convention. Not yet wired
 * into the live grid — see lbo-returns-contract.md "What this does NOT yet
 * do."
 */

/** One dated sponsor cash flow: negative = contribution (money out of the sponsor's pocket), positive = distribution or exit proceeds (money into it). Mirrors NF-080/NF-081 (CashFlowDate/CashFlowAmount). */
export interface DatedCashFlow {
	date: string; // ISO date
	amount: number;
}

/**
 * Splits total exit equity proceeds between the sponsor and other equity
 * holders by ownership percentage, replacing the old `ENDING_EQUITY`
 * formula's implicit 100%-to-sponsor assumption. Exit transaction costs are
 * deducted from total equity value BEFORE the ownership split (costs are
 * a transaction-level deduction, not a sponsor-specific one) — this is the
 * concrete mechanism behind FS-23's "a sponsor with 60% ownership does not
 * receive 100% of residual equity" acceptance gate.
 */
export function calculateSponsorProceeds(totalEquityValue: number, exitTransactionCosts: number, sponsorOwnershipPercent: number): number {
	const netEquityAfterCosts = totalEquityValue - exitTransactionCosts;
	return netEquityAfterCosts * sponsorOwnershipPercent;
}

/**
 * MOIC defined from ALL sponsor capital flows, not just entry and exit —
 * FL-104's "an interim distribution changes total-return MOIC and is not
 * omitted" gate. Contributions (negative amounts) sum to total paid-in
 * capital; distributions and exit proceeds (positive amounts) sum to total
 * returned. Returns null when there was no paid-in capital to divide by
 * (an Invalid/undefined ratio, per financial-policy.md §11 rule 5 — the
 * caller is responsible for mapping this null to the ValueStatus.Invalid
 * state, this function stays a plain pure calculation).
 */
export function calculateMoic(cashFlows: DatedCashFlow[]): number | null {
	const contributed = cashFlows.filter((cf) => cf.amount < 0).reduce((sum, cf) => sum + -cf.amount, 0);
	const returned = cashFlows.filter((cf) => cf.amount > 0).reduce((sum, cf) => sum + cf.amount, 0);
	if (contributed === 0) return null;
	return returned / contributed;
}

/**
 * Dated-cashflow IRR via Newton's method on the XNPV function, mirroring
 * Excel's XIRR semantics (actual/365 day-count between each flow and the
 * first flow's date) — the real alternative to the existing two-point
 * annualized mode, per FS-09's "add dated sponsor cash flows" instruction.
 * Returns null (not a guessed number) when there are fewer than 2 cash
 * flows, when every flow has the same sign (no valid IRR — an all-negative
 * or all-positive series has no rate that zeroes the NPV), or when Newton's
 * method fails to converge within the iteration budget (an ill-conditioned
 * or multi-root series — reporting "no unique solution" honestly rather
 * than returning whichever root the iteration happened to land near).
 */
export function calculateDatedIrr(cashFlows: DatedCashFlow[]): number | null {
	if (cashFlows.length < 2) return null;
	const hasPositive = cashFlows.some((cf) => cf.amount > 0);
	const hasNegative = cashFlows.some((cf) => cf.amount < 0);
	if (!hasPositive || !hasNegative) return null;

	const sorted = [...cashFlows].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
	const t0 = new Date(sorted[0].date).getTime();
	const yearsFromStart = sorted.map((cf) => (new Date(cf.date).getTime() - t0) / (365 * 24 * 60 * 60 * 1000));

	const xnpv = (rate: number): number => sorted.reduce((sum, cf, i) => sum + cf.amount / Math.pow(1 + rate, yearsFromStart[i]), 0);
	const xnpvDerivative = (rate: number): number =>
		sorted.reduce((sum, cf, i) => sum + (-yearsFromStart[i] * cf.amount) / Math.pow(1 + rate, yearsFromStart[i] + 1), 0);

	let rate = 0.1; // starting guess, standard for XIRR-style solvers
	const maxIterations = 100;
	const tolerance = 1e-7;

	for (let i = 0; i < maxIterations; i++) {
		const npv = xnpv(rate);
		if (Math.abs(npv) < tolerance) return rate;
		const derivative = xnpvDerivative(rate);
		if (derivative === 0) return null; // flat derivative — Newton's method can't proceed, no unique solution found
		const nextRate = rate - npv / derivative;
		if (!Number.isFinite(nextRate) || nextRate <= -1) return null; // diverged past the -100% floor — no unique solution found
		if (Math.abs(nextRate - rate) < tolerance) return nextRate;
		rate = nextRate;
	}
	return null; // did not converge within the iteration budget — report as no unique solution, never guess
}

/**
 * The existing two-point annualized mode (ENDING_EQUITY/ENTRY_EQUITY)^(1/N) - 1,
 * kept exactly as FS-09 instructs ("keep a two-point annualised return only
 * as an explicitly limited mode") — not removed, just no longer the ONLY
 * mode available. Identical math to formulaEvaluator.ts's existing IRR(expr)
 * handling; duplicated here (not imported) because this module's contract
 * is to be a standalone, Salesforce-shape-agnostic calculation core that
 * doesn't depend on formulaEvaluator.ts's Formula__c-string-parsing
 * machinery — the two serve different callers (a live grid cell's formula
 * string vs. a dedicated sponsor-returns calculation), and the one existing
 * caller of formulaEvaluator.ts's version is left completely untouched.
 */
export function calculateTwoPointAnnualizedReturn(multiple: number, holdingPeriodYears: number): number | null {
	if (holdingPeriodYears <= 0 || multiple < 0) return null;
	return Math.pow(multiple, 1 / holdingPeriodYears) - 1;
}

/** One tier of an optional distribution waterfall (NF-084). Applied in array order: tier 0 first, remaining proceeds cascade to tier 1, etc. */
export interface DistributionTier {
	/** "PreferredReturn" pays up to a hurdle rate on contributed capital before anything else; "Catchup" gives the GP a catch-up share until a target split is reached; "Residual" splits whatever remains by a fixed percent. */
	tierType: "PreferredReturn" | "Catchup" | "Residual";
	/** For PreferredReturn: the annual hurdle rate. For Catchup/Residual: the GP's (sponsor's, in a single-sponsor model) share of this tier. */
	rate: number;
}

/**
 * Applies a simple sequential waterfall to one period's distributable
 * proceeds. This is a deliberately minimal reference implementation (a
 * single preferred-return hurdle computed as a simple, non-compounding
 * rate on contributed capital, one catch-up tier, one residual split) —
 * real fund waterfalls can be far more elaborate (compounding hurdles,
 * multiple LP classes, clawbacks). Flagging this honestly as a starting
 * model, not a claim of full generality; a real deal with a nonstandard
 * waterfall structure needs its own extension, not a silent assumption
 * that this function already covers it.
 */
export function applyDistributionWaterfall(
	distributableProceeds: number,
	contributedCapital: number,
	tiers: DistributionTier[],
): { sponsorProceeds: number; otherProceeds: number } {
	let remaining = distributableProceeds;
	let sponsorProceeds = 0;
	let otherProceeds = 0;

	for (const tier of tiers) {
		if (remaining <= 0) break;
		if (tier.tierType === "PreferredReturn") {
			const hurdleAmount = Math.min(remaining, contributedCapital * tier.rate);
			otherProceeds += hurdleAmount;
			remaining -= hurdleAmount;
		} else if (tier.tierType === "Catchup") {
			const catchupAmount = Math.min(remaining, remaining * tier.rate);
			sponsorProceeds += catchupAmount;
			remaining -= catchupAmount;
		} else {
			// Residual: split whatever's left by rate (sponsor share) vs. (1 - rate) (other holders).
			sponsorProceeds += remaining * tier.rate;
			otherProceeds += remaining * (1 - tier.rate);
			remaining = 0;
		}
	}
	// Anything left after all tiers (no Residual tier supplied) falls to "other" by default — never silently vanishes.
	otherProceeds += remaining;

	return { sponsorProceeds, otherProceeds };
}
