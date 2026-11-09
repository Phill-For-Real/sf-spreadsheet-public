# Decision record

Decision ID: DEC-001

Related FS / FL / NF / AT IDs: FS-14, SC-004, AT-023, NF-* (ABL discriminator candidates per A09)

Owner: User (business/product owner). Decided 2026-11-06.

Status: **accepted** — Option 2 (independent figures, real discriminator field). The user's direct instruction: "Go with option 2, independent figures."

Evidence and source version: `docs/financial-spreading/schema-inventory.md`, Finding 1 (full mechanism trace, code citations: `financialLineValueRegistry`, `buildFinancialLineValueMutation.ts`, deployed `Financial_Line_Item.BBC_INV_RAW.md-meta.xml` / `Financial_Line_Item.NOLV_INV_RAW.md-meta.xml`). Confirmed via direct inspection of deployed metadata and application source — not inferred.

## The problem, plainly

An Asset-Based-Lending spread has ONE shared set of periods. Both its statements — the Borrowing Base Certificate (BBC) and the ABL NOLV Waterfall — use the identical code `INV_RAW` (also `INV_WIP`, `INV_FG`) for "Raw Materials Inventory," etc. The underlying data object (`Financial_Line_Value__c`) has no column to tell which statement a value belongs to — it's keyed only by `(period, code)`.

**Right now, today, in the deployed application**: if an analyst types a raw-materials inventory figure into the BBC grid, then separately types a *different* raw-materials figure into the NOLV Waterfall grid for the same period, the second entry silently overwrites the first. No warning. No error. Both grids will show whichever number was entered last, with no indication to the user that they're sharing a cell.

This is a real, confirmed defect in currently-deployed behavior — not a hypothetical or an edge case. It affects 3 line items (`INV_RAW`, `INV_WIP`, `INV_FG`) across every existing and future ABL spread.

## Options considered

1. **These are genuinely the same physical number** (the business's raw-materials inventory IS one fact, whether you're computing a going-concern borrowing base or a liquidation scenario) — in which case the current "sharing" behavior is actually correct, and the fix is purely UI: tell the user explicitly that editing this figure on either grid affects both, so it stops being a silent surprise.

2. **These are genuinely two independent numbers** (e.g., the BBC might use a book/ledger inventory figure while the NOLV Waterfall might use an appraiser's physically-counted or adjusted figure as of a liquidation date) — in which case the schema needs a real fix: adding a `Statement_Type__c` (or equivalent) discriminator column to `Financial_Line_Value__c`, so the two statements' values are stored and retrieved independently. This is a genuine schema change affecting every existing `Financial_Line_Value__c` row for these 3 codes across every ABL spread already in the org, and needs a migration plan (whose owner, per the programme's role assignments, would be A15 in partnership with A09).

3. **A hybrid**: default to shared, but let either grid "fork" a value into an independent override when the analyst explicitly needs one to differ (adds complexity; probably excessive unless there's a real documented business case for divergence).

## What this is not

This is not an engineering question. The engineering options are already fully understood (see schema-inventory.md Finding 1). This is a credit-policy / business-definition question: *should a lender's going-concern borrowing-base inventory figure and its distressed-liquidation inventory figure ever be allowed to differ for the same period?* That's outside the scope of code review and belongs to whoever owns the actual credit policy / ABL underwriting methodology this application encodes.

## Recommendation (non-binding, superseded by decision below)

Option 2 (independent figures, real discriminator field) was recommended as more consistent with real-world ABL practice — liquidation appraisals routinely differ from book inventory precisely because they reflect different valuation bases (cost vs. forced-sale) and are often performed at different dates by different parties.

## Decision made

The user selected **Option 2**. `Financial_Line_Value__c` needs a real discriminator so `INV_RAW`, `INV_WIP`, `INV_FG` (and any future code that collides the same way) are stored independently per statement type, matching the `Financial_Line_Item__mdt.Statement_Type__c` domain already used on the template side.

**Design implication for A02 (to specify, not yet deploy — this is a Stage 2 implementation item once contracts land):** add a `Statement_Type__c`-equivalent field to `Financial_Line_Value__c`, populate it on every new write, and define a migration/backfill rule for existing rows. Since the current shared-cell behavior already overwrote whichever grid was edited last (per the mechanism above), **existing ABL spreads where both BBC and NOLV Waterfall were ever edited for the same period have already and irrecoverably lost one of the two figures** — there is no audit trail to reconstruct which statement the currently-stored value "belongs to," let alone what the lost value was. A migration can only: (a) assign the existing value to one statement type by a defined default rule (e.g., attribute it to BBC, since that's typically filled in first in the documented workflow) and leave the other statement's figure blank/to-be-re-entered, or (b) flag every affected period for manual analyst re-entry. A02/A15 must pick and document one of these — this is a real, user-facing data-quality consequence of the decision just made, not a hypothetical.

## Effect on historical versions

If Option 2 is selected: every existing ABL spread's current `INV_RAW`/`INV_WIP`/`INV_FG` values were entered under the ambiguous shared-cell behavior — meaning for any ABL spread where BOTH grids were ever edited for the same period, the currently-stored value reflects whichever grid was edited LAST, with the other grid's originally-intended figure already lost (there is no audit trail to recover it). A migration cannot invent historical data that was never distinctly captured — this must be flagged to data owners as a known, irrecoverable gap in historical records, not silently backfilled with a guess.

## Affected contracts and agents

- A02 (financial policy/contracts) — must record this decision once made.
- A09 (ABL owner) — cannot finalize NF-086 through NF-097 (ABL candidate fields) or its own FL-* field actions on `INV_RAW`/`INV_WIP`/`INV_FG` until this is resolved.
- A15 (migration) — if Option 2, owns the schema migration plan and historical-data gap disclosure.
- A14 (QA) — AT-023 cannot be verified as passing until this is resolved and implemented.

## Validation tests

AT-023 (`Edit INV_RAW in one ABL view` → `The other view changes only through the explicit shared-source design, not a key collision`) is the acceptance gate. Currently **failing** under either interpretation, because there is no "explicit shared-source design" today — it's an accidental collision.

## Approval evidence, when required

Accepted by the user via direct instruction in this session, 2026-11-06: "Go with option 2, independent figures." No further approval signature exists or is fabricated here.
