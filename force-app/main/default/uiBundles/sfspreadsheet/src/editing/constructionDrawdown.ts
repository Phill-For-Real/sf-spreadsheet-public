/**
 * Construction drawdown calculation core — FS-16 (the real AT-030 fix).
 * Implements `construction-drawdown-contract.md` §2's redefinition:
 * `CUMUL_DRAW` must be the sum of actually-PAID amounts, never an
 * approved-but-unpaid request. Today's live `CRE_CUMUL_DRAW` formula
 * (`PREV_PERIOD(CUMUL_DRAW) + NET_DRAW`) chains `NET_DRAW` — an approved
 * figure — forward every period, so approval alone inflates cumulative
 * disbursements. This module replaces that chain with a direct aggregate
 * over `Construction_Draw_Item__c.Draw_Paid__c` rows.
 *
 * Pure functions: no AG Grid, no Salesforce, no draft-store access — same
 * convention as `lboDebtSchedule.ts`/`lboSponsorReturns.ts`. **Not yet
 * wired into `financialGridColumnBuilder.tsx`**, for the same reason those
 * two modules aren't: `Construction_Draw_Item__c` is real, undeployed
 * schema (A11), so there is no live GraphQL query or repository method
 * that can hand this function real rows yet. This module is the tested
 * calculation core that wiring will call into once the object is deployed
 * and a fetch path exists — see this file's companion contract doc,
 * `docs/financial-spreading/construction-drawdown-contract.md` §2, and the
 * "What this does NOT yet do" note at the bottom of this file.
 */

/** One `Construction_Draw_Item__c` row's fields relevant to the CUMUL_DRAW aggregation — not the object's full field set (see A11's contract for the complete 17-field shape; budget/retainage/evidence fields play no part in this specific calculation, which is scoped to FS-16 only, not FS-17's separate retainage fix). */
export interface ConstructionDrawItem {
	periodId: string;
	costCode: string;
	/** NF-119. The only field that may ever count as "disbursed." */
	drawPaid: number;
	/** NF-120. Required whenever drawPaid is non-zero — enforced by the deployed `Payment_Date_Required_If_Paid` validation rule, not re-validated here. */
	paymentDate: string | null;
	/** NF-118. Approval alone — must NOT feed CUMUL_DRAW. Present on this type only so a caller can assert the old approved-basis chain is gone, not because this function reads it. */
	drawApproved: number;
}

/**
 * The literal AT-030/FS-16 fix: cumulative disbursements to date is the sum
 * of every `Draw_Paid__c` across every period up to and including
 * `asOfPeriodId`, for ANY cost code (CUMUL_DRAW is a spread-level total,
 * not scoped to one cost code) — filtered to rows with a non-null
 * `paymentDate`, so an approved-but-unpaid draw item (drawPaid populated
 * with no paymentDate would itself be invalid per the validation rule, but
 * a caller passing drawPaid=0/approved-only rows is the normal case this
 * guards) never counts. `periodSequenceById`/`allPeriods` determine "up to
 * and including," matching how every other `PREV_PERIOD`-style roll-forward
 * in this app is scoped by `sequence`, not by array position.
 *
 * Replaces the old `PREV_PERIOD(CUMUL_DRAW) + NET_DRAW` formula chain
 * entirely — this function takes the full period's cumulative figure
 * directly from source rows each time, rather than compounding a running
 * total period-over-period, so there is no "first period has no prior"
 * special case and no risk of a stale chain diverging from the real
 * underlying data.
 */
export function calculateCumulativeDrawPaid(
	drawItems: ConstructionDrawItem[],
	asOfPeriodId: string,
	periodSequenceById: Map<string, number>,
): number {
	const asOfSequence = periodSequenceById.get(asOfPeriodId);
	if (asOfSequence === undefined) return 0;

	return drawItems
		.filter((item) => item.paymentDate !== null)
		.filter((item) => {
			const itemSequence = periodSequenceById.get(item.periodId);
			return itemSequence !== undefined && itemSequence <= asOfSequence;
		})
		.reduce((sum, item) => sum + item.drawPaid, 0);
}

// Deliberately scoped to FS-16/CUMUL_DRAW only. FS-17's retainage running
// balance (Retainage_Held_Closing__c = prior + withheld - released) is a
// separate fix, already fully specified in construction-drawdown-contract.md
// §3 and left there — not duplicated into this module, which exists to close
// the one specific AT-030 gap A14 flagged.

// What this does NOT yet do (see docs/financial-spreading/construction-drawdown-contract.md
// §2 and the A11-followup handover addendum for the full list):
//   - No GraphQL query or repository method exists yet for Construction_Draw_Item__c
//     (confirmed: zero references to that object anywhere else in src/ as of this
//     fix). A caller needs a real data-fetch path before this function receives
//     real rows instead of a test fixture.
//   - Not called from financialGridColumnBuilder.tsx's evaluateRowForPeriod — CUMUL_DRAW's
//     Financial_Line_Item__mdt record is updated (Formula__c cleared) to signal it is
//     no longer formula-driven, but no code path reads Construction_Draw_Item__c to
//     actually populate the cell yet. Until that wiring exists, CUMUL_DRAW will
//     render as a missing/zero value in the live grid (correctly, per Formula__c
//     being cleared — not silently reverting to the old wrong behavior), not as the
//     real paid-to-date figure.
//   - Aggregation_Method__c (A02's NF-005) still does not exist as a deployed field,
//     so CRE_CUMUL_DRAW's metadata cannot be formally tagged `AggregationMethod =
//     DetailSum` yet, same constraint A11 already disclosed.
