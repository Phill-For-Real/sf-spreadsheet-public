# Decision record

Decision ID: DEC-004

Related FS / FL / NF / AT IDs: FS-21, FL-048, FL-052, NF-061, AT-026

Owner: User (business/product owner). Decided 2026-11-07.

Status: **accepted** — Option 1 (proportional by ownership share). The user's direct instruction: "resolve dec-004: proportional by ownership share." This matches what A08 already shipped as the default (`ownershipShare ?? 1`) — no code change required.

Evidence and source version: `docs/financial-spreading/guarantor-cashflow-contract.md`; `force-app/main/default/uiBundles/sfspreadsheet/src/editing/guarantorHoldings.ts` (`totalPersonalDebtService`, `ownershipAdjustedValue`).

## The problem, plainly

A joint mortgage has (at least) two names on the note. When computing ONE guarantor's personal cash flow and net worth, how much of that mortgage's annual payment and balance belongs to THIS guarantor?

Two real possibilities that arise constantly in real lending, and have different numeric answers:

1. **Proportional (several, not joint)**: each co-borrower is liable for their stated ownership share only — a 50%-owner with a $24,000/year mortgage payment contributes $12,000 to their own personal debt service. This is what A08 implemented as the default behavior (`ownershipShare ?? 1`, i.e. unset = 100%, explicit share = that fraction).
2. **Joint and several**: under many real mortgage notes, EACH co-borrower is independently liable for the FULL $24,000, regardless of their ownership percentage — the lender can pursue either party for 100% of the debt if the other defaults. Under this reading, "ownership share" (an asset-side concept) should NOT reduce the liability-side debt-service figure at all; a guarantor's personal cash-flow statement should show the full payment as a potential draw on their own cash, because that is their actual legal exposure.

These produce materially different DSCR-adjacent numbers for the same underlying fact pattern, and the "right" answer depends on how the specific note is actually structured — not on a general rule this application can safely assume.

## What this is not

Not an engineering question. The code already supports either policy — `ownershipShare` is a plain per-row input, not a baked-in assumption, specifically so this decision doesn't block implementation. This is a question of what the real loan documents say, and what the credit team's standard practice is for underwriting a joint borrower's personal capacity.

## Options considered

1. **Proportional by ownership share (current default in the shipped code)** — simpler, intuitive, matches how the asset side is already allocated (a 50% owner's real estate value is also halved). Risk: understates a guarantor's true personal cash-flow exposure if the actual note is joint-and-several, which is common for residential/commercial co-borrower mortgages.
2. **Joint-and-several by default (100% to every named co-borrower, ownership share not applied to the liability side at all)** — more conservative, arguably the legally correct default for most mortgage notes. Risk: double-counts the SAME debt-service dollar against two different guarantors' personal cash-flow statements if both are evaluated for the same deal, which could make a lender's aggregate "how much personal cash flow backs this loan" view misleadingly large if summed naively across guarantors.
3. **Per-mortgage declared policy** (a new field recording which allocation rule applies to THIS specific loan, read from the actual note) — most accurate, but requires an analyst to know and correctly record the real legal structure for every mortgage entered, and adds a field this pass did not build (would need a `Liability_Basis__c` picklist on the `Mortgage_Detail` row, e.g. `Proportional` / `JointAndSeveral`).

## Recommendation (superseded by decision below)

Option 3 was flagged as the most correct long-term answer but out of scope for this pass. The user chose Option 1 instead — the policy A08 already shipped as the default.

## Decision made

Joint-mortgage liability is allocated **proportionally by ownership share**, matching how the asset side is already allocated (a 50% owner's real estate value is also halved). A guarantor's personal debt-service figure for a joint mortgage equals `payment × ownershipShare` (where an unset `ownershipShare` defaults to `1`, i.e. full liability, per the existing code). This is a deliberate, now-explicit business choice, not an engineering default left unexamined — the business accepts that this does NOT model joint-and-several liability (where each co-borrower could be pursued for the full amount regardless of ownership %). If a future deal structure requires joint-and-several treatment, that needs a new decision, not a silent exception to this one.

**Consequence for implementation**: none. `totalPersonalDebtService`/`ownershipAdjustedValue` in `guarantorHoldings.ts` already implement this exactly as decided — no code change, no migration, no further work needed to close this item.

## Effect on historical versions

No historical data exists yet for this feature (it has not been deployed). Whichever policy is chosen applies uniformly going forward with no migration needed.

## Affected contracts and agents

- A08 (this agent) — implemented Option 1 as the default; would need to extend `MortgageDetail`/`totalPersonalDebtService` with a `liabilityBasis` field if Option 3 is chosen.
- A14 (QA) — AT-026 cannot be marked `verified` without knowing which policy is the intended one to test against.

## Validation tests

AT-026 ("joint property and its joint mortgage with an ownership allocation... apply a consistent policy without duplicate deductions") is satisfied by Option 1 as shipped, but "consistent policy" assumes Option 1 IS the intended policy — this decision confirms or overrides that assumption.

## Approval evidence, when required

Accepted by the user via direct instruction in this session, 2026-11-07: "resolve dec-004: proportional by ownership share." No further approval signature exists or is fabricated here.
