# LBO loan schedule contract (A06)

Owner: A06. Status: contract `implemented_unverified`; the sweep/waterfall calculation core is real, tested code (see "Test evidence" below) built against this contract's shape, not yet wired to live Salesforce fields (no deploy has happened). **This document is the starting brief for A07 and A10 — they build their own domain work against the shape defined here, they do not invent a parallel loan-schedule concept.**

Closes primary ownership of: FS-09, FS-18, FS-19, FS-23, FL-056 through FL-105 (50 rows), NF-069 through NF-085 (17 fields). Grounded in `architecture-map.md` §1/§6, `formula-engine-contract.md`, `financial-policy.md` (A02), `data-contracts-a04.md` (A04) — this document builds on those, it does not redo them.

---

## 1. Why a parameterized object, not more line-item codes

Today, Revolver/TLA/TLB/Mezzanine are four independent sets of hand-copied line-item codes (`REVOLVER_BEG_BAL`, `TLA_BEG_BAL`, `TLB_BEG_BAL`, `MEZZ_BEG_BAL`, ...) with no shared "this is a debt tranche with these terms" concept anywhere in code or schema (confirmed, `architecture-map.md` §6: zero loan-schedule-shaped type exists in `src/types/`). Every one of FS-18's asks — opening-balance linkage, rate/floor/day-count-driven interest, sweep-percentage/priority-ordered paydown, minimum-cash protection — is the SAME calculation run four times with different inputs. Four more line-item codes per new tranche attribute (as the line-item-code pattern would otherwise require) doesn't scale and gives A07/A10 nothing generic to reuse.

**Decision**: a new custom object, `Debt_Tranche__c`, one row per tranche per spread, parameterizing all four (and any future) tranches uniformly. The existing per-tranche line-item codes (`REVOLVER_BEG_BAL`, `TLA_END_BAL`, etc.) remain as the PERIOD-LEVEL roll-forward output — `Debt_Tranche__c` holds the unchanging CONTRACT TERMS (what the loan agreement says), not the period-by-period balances (which stay in `Financial_Line_Value__c`, keyed by period, exactly as today). This is additive: nothing about today's line-item-code storage changes; `Debt_Tranche__c` is a new input layer the calculation engine reads from.

## 2. `Debt_Tranche__c` — field design (NF-069 through NF-079)

Master-detail to `Financial_Spread__c` (one spread has 0-N tranches; an LBO spread typically has 2-4).

| Field | Type | Source | Notes |
|---|---|---|---|
| `Tranche_Type__c` | Picklist (restricted): `Revolver`, `TermLoanA`, `TermLoanB`, `Mezzanine` | — | Identifies which of today's 4 line-item-code families this tranche's period-level balances live under. Extensible: a 5th value can be added later without a new object. |
| `Facility_Commitment__c` | Currency(18,2) | NF-069 | Max draw capacity. Null/not-applicable for TLA/TLB/Mezzanine (term loans don't have a "commitment" ceiling the way a revolver does — only the Revolver row populates this; A09/A10 should note this same "not every field applies to every row" pattern recurs in their own domains). |
| `Reference_Rate__c` | Picklist (restricted): `SOFR`, `Fixed`, `Prime` | NF-070 | `Fixed` means the all-in rate is `Interest_Margin__c` alone (no external rate to track). |
| `Reference_Rate_Value__c` | Percentage(5,4) | NF-070 (value half) | The actual SOFR/Prime print in effect — a manually-updated snapshot, not a live feed (no live-rate integration exists or is proposed, consistent with A04's `FX_Rate_Source__c`'s "no live FX feed" precedent). |
| `Interest_Margin__c` | Percentage(5,4) | NF-071 | Contractual spread over the reference rate. |
| `Interest_Floor__c` | Percentage(5,4), optional | NF-072 | All-in rate = `MAX(Reference_Rate_Value__c, Interest_Floor__c) + Interest_Margin__c` when set; otherwise `Reference_Rate_Value__c + Interest_Margin__c`. |
| `Day_Count_Basis__c` | Picklist (restricted): `Actual360`, `Actual365`, `Thirty360` | NF-073 | Governs how a period's own length (not just annual rate) turns into that period's interest accrual — see §3 step 1. |
| `Mandatory_Amortisation_Percent__c` | Percentage(5,4), optional | NF-074 | Required principal as a percent of ORIGINAL face (not current balance) per period, the standard term-loan convention — null for Revolver/Mezzanine (neither amortizes on a schedule). |
| `Cash_Sweep_Percent__c` | Percentage(5,4), optional | NF-075 | Percent of post-mandatory, post-minimum-cash FCF applied to this tranche. |
| `Repayment_Priority__c` | Number(2,0) | NF-076 | Lower number = paid first. Sweep cash is allocated to tranches strictly in this order (see §3 step 4) — ties are a template-authoring error, not a runtime rule (A06 recommends A04/A15 add a uniqueness-within-spread check when the approval-submission validation layer is built, not solved here). |
| `Minimum_Cash__c` | Currency(18,2) | NF-077 | Spread-level, not tranche-level in spirit (every tranche's sweep calculation must respect the SAME minimum-cash floor) — but stored once per Revolver row by convention (the facility most naturally "owns" the covenant) rather than duplicated on every tranche row. If a spread has no Revolver, store it on the lowest-priority tranche. Flagging this as an imperfect convention, not a clean design — a spread-level field on `Financial_Spread__c` would be cleaner, but `Financial_Spread__c`'s shape is A04's object to extend further, not A06's; this is the least-bad option within A06's own scope. |
| `Mezzanine_Cash_Interest_Flag__c` | Checkbox, default `false` | NF-078 (flag half) | `true` only for a `Mezzanine` row with a cash-pay component (see §4). |
| `Maturity_Date__c` | Date | NF-079 | Drives balloon-at-maturity logic (§3 step 2b). |

`MezzanineCashInterest` (NF-078)'s actual currency-flow half is NOT a new field on `Debt_Tranche__c` — it's the period-level `MEZZ_CASH_INTEREST` line-item code (new, see §4), parallel to `MEZZ_PIK_INTEREST`'s existing pattern. The flag above just tells the calculation engine whether to compute one.

## 3. Calculation order (FS-18's core ask — a concrete sequence, not a restated goal)

Per period, across all tranches of one spread, in this exact order:

1. **Interest accrual.** For each tranche, on its BEGINNING balance (never the ending balance — avoids interest/sweep circularity by construction, since sweep hasn't been computed yet at this step): `rate = (Reference_Rate__c == "Fixed") ? Interest_Margin__c : MAX(Reference_Rate_Value__c, Interest_Floor__c ?? -infinity) + Interest_Margin__c`; `periodInterest = BeginningBalance * rate * dayCountFraction(period, Day_Count_Basis__c)`. For Mezzanine with PIK, this is `MEZZ_PIK_INTEREST` (non-cash, added to principal, see §4); for every other tranche (and Mezzanine's cash-pay portion when `Mezzanine_Cash_Interest_Flag__c` is true), this is cash interest.
2. **Mandatory amortization**, capped at outstanding principal. (a) Scheduled: `MIN(OriginalFace * Mandatory_Amortisation_Percent__c, BeginningBalance)` — the cap is what makes FL-072/FL-078's "a final scheduled payment cannot exceed the remaining principal" gate pass structurally, not by a separate check. (b) Balloon: on the period whose end date >= `Maturity_Date__c`, mandatory amortization becomes the ENTIRE remaining balance (a balloon is not a sweep — it's a mandatory use of cash the borrower must find, separate from step 4's optional sweep).
3. **Determine cash available for optional sweep**: `FCF_POST_MANDATORY` (today's existing calculated row, formula unchanged: `FCF_UNLEVERED - TOTAL_MANDATORY_AMORT - TOTAL_CASH_INTEREST`) minus `Minimum_Cash__c`. If this is negative, sweep available = 0 (not a negative sweep) — a shortfall is a FUNDING GAP to surface to the user (FL-090's "a negative value triggers funding needs rather than an automatic negative repayment" gate), not something the sweep step itself resolves; A06 does not design the funding-gap resolution UI here (that's A13's "exception view" remit per `MASTER_PROMPT.md`'s A13 section) — it only guarantees the number itself is correct and non-negative going into the sweep.
4. **Apply sweep by priority.** Sort tranches with `Cash_Sweep_Percent__c` set by `Repayment_Priority__c` ascending. For each, in order: `thisTrancheSweep = MIN(sweepCashRemaining * Cash_Sweep_Percent__c, BeginningBalance - MandatoryAmort)` (never more than what's left outstanding after mandatory amort — satisfies "a fully repaid tranche has no further principal reduction," FS-18's literal acceptance gate); `sweepCashRemaining -= thisTrancheSweep` before moving to the next-priority tranche. Revolver draws/paydowns (`REVOLVER_DRAW_PAYDOWN`) are a special case of this same step: a NEGATIVE value when there's a surplus to sweep INTO the revolver (paying it down first, typically priority 1, since it's usually the cheapest/most flexible tranche to pay first in practice — though the actual priority ordering is template policy, not hardcoded here), a POSITIVE value (a draw) only when `FCF_POST_MANDATORY` is negative AND `Facility_Commitment__c` has remaining capacity — capped at `Facility_Commitment__c - CurrentBalance`, satisfying FL-067's "the revolver never exceeds its commitment" gate.
5. **Ending balance** = `BeginningBalance - MandatoryAmort - Sweep + PIK` (PIK only for Mezzanine) — the existing formula shape, unchanged, now fed by steps 1-4's outputs instead of manual entry.

This sequence has no circularity: step 1 uses only the beginning balance (known), step 2 uses only step 1's inputs plus static terms, step 3 uses steps 1-2's outputs, step 4 uses step 3's output, step 5 uses steps 1-4. No step depends on a LATER step's output.

## 4. Mezzanine cash interest (FS-19)

New line-item code `MEZZ_CASH_INTEREST` (parallel structure to existing `MEZZ_PIK_INTEREST`), populated only when `Debt_Tranche__c.Mezzanine_Cash_Interest_Flag__c = true` for that spread's Mezzanine tranche; `0`/blank otherwise (not `NotApplicable` — a PIK-only mezz genuinely has zero cash interest, which is a real, meaningful `EnteredZero`/calculated-zero, not "this concept doesn't apply here"; contrast with a CRE-only ratio on a Business spread, which genuinely IS `NotApplicable` per financial-policy.md §11 — these are different cases and must use different `ValueStatus` values).

`TOTAL_CASH_INTEREST`'s formula changes from `REVOLVER_INTEREST + TLA_INTEREST + TLB_INTEREST` to `REVOLVER_INTEREST + TLA_INTEREST + TLB_INTEREST + MEZZ_CASH_INTEREST` — a one-line formula edit (new metadata source file, undeployed) that directly satisfies FL-089's acceptance check ("the total includes all cash interest and no non-cash PIK") since `MEZZ_CASH_INTEREST` is additive-when-present and zero otherwise, and `MEZZ_PIK_INTEREST` is never added to this subtotal, exactly as FL-084's own acceptance check requires ("PIK changes debt but does not reduce cash in TOTAL_CASH_INTEREST").

## 5. Cross-statement prefixes — already correct, no new prefix work needed

Confirmed via `sources/FINANCIAL_SPREADING_FIELDS.md`'s existing prefix table: `LBO` (`LBO_CashFlow`), `LBO_DS` (`LBO_DebtSchedule`), `LBO_RW` (`LBO_ReturnsWaterfall`) all already have working cross-statement prefixes, confirmed also by the live deployed formula `LESS_TOTAL_DEBT = LBO_DS.TOTAL_DEBT_ENDING` (a real, working cross-statement reference today). **FS-15 does not apply to any of A06's three statement types** — FS-15's three genuinely prefix-less statement types (`BorrowingBaseCertificate`, `ABL_NOLV_Waterfall`, `CRE_Construction_Drawdown`) belong to A09/A11, not A06. Noting this explicitly so A06's handover doesn't imply work that isn't needed.

---

## 6. Sponsor returns and waterfall — FS-23, FS-09

See the companion document `lbo-returns-contract.md` for the full sponsor-ownership, entry-sources-and-uses, dated-cash-flow, and distribution-tier design (NF-080 through NF-085). Kept separate since loan mechanics (above) and equity/returns mechanics (below) are genuinely different calculation domains, even though both close out A06's scope.

---

## 7. Full FL-056 through FL-105 disposition

### Presentation-control rows — already satisfied, confirmed via code, zero new work

FL-056, FL-058, FL-060, FL-065, FL-070, FL-076, FL-082, FL-087, FL-092, FL-096, FL-100, FL-103 (all 12 `SectionHeader` rows across the three LBO statement types). **Verified, not assumed**: `financialGridColumnBuilder.tsx:363` (`if (row.rowType === "SectionHeader") return null` — never produces an editable value), `:125/:131` (distinct CSS styling), and the file's own header-collapse mechanism (`collapsedSectionCodes`, confirmed present) already deliver "keep display-only, stable order, section collapse, accessible label, excluded from import and totals" for EVERY SectionHeader row in the app, not just these 12. Disposition: `not_applicable` — the acceptance check ("cannot accept a numeric value, not included in any subtotal") already passes today, for all 209 rows system-wide, not just these 12. No per-row change needed.

### Rows addressed by the loan-schedule contract (§1-§4 above)

| FL-ID(s) | Code(s) | Disposition |
|---|---|---|
| FL-066, FL-071, FL-077, FL-083 | `*_BEG_BAL` (Revolver/TLA/TLB/Mezz) | `add_relation` — default from `Debt_Tranche__c` + prior period's `*_END_BAL`, per §3's calculation order. Manual override retained with audit reason (NF-011 `Analyst__c`-style accountability, not a new field here). |
| FL-067 | `REVOLVER_DRAW_PAYDOWN` | `derive_only` — §3 step 4's special-cased revolver logic. |
| FL-068, FL-074, FL-080, FL-086 | `*_END_BAL` | `derive_only` — §3 step 5, formula unchanged, now fed by real calculated inputs instead of manual entry. |
| FL-069, FL-075, FL-081 | `*_INTEREST` (Revolver/TLA/TLB) | `add_relation` — §3 step 1, driven by `Debt_Tranche__c`'s rate/floor/day-count fields. |
| FL-072, FL-078 | `*_MANDATORY_AMORT` (TLA/TLB) | `derive_only` — §3 step 2a. |
| FL-073, FL-079 | `*_SWEEP_PAYDOWN` (TLA/TLB) | `derive_only` — §3 step 4. |
| FL-084 | `MEZZ_PIK_INTEREST` | `derive_only` — §3 step 1's PIK branch; unchanged formula shape, now computed not manual. |
| FL-085 | `MEZZ_CASH_PAYDOWN` | `derive_only` — §3 step 4, subordinated priority (typically lowest, i.e. highest `Repayment_Priority__c` number, per loan-market convention — template-configurable, not hardcoded). |
| FL-088 | `TOTAL_MANDATORY_AMORT` | `not_applicable` — existing formula (`TLA_MANDATORY_AMORT + TLB_MANDATORY_AMORT`) is already correct and scales automatically once the two inputs are calculated instead of manual; balloon-at-maturity (§3 step 2b) flows through the same inputs, no formula change needed. |
| FL-089 | `TOTAL_CASH_INTEREST` | `add_field` (formula edit) — §4, add `+ MEZZ_CASH_INTEREST`. |
| FL-090 | `FCF_POST_MANDATORY` | `not_applicable` — existing formula is correct; FL-090's actual ask (negative-value funding-gap signaling) is a UI/workflow concern for A13, not a formula change. |
| FL-091 | `TOTAL_DEBT_ENDING` | `not_applicable` — existing formula is correct and automatically reflects calculated tranche balances once §3 lands; FL-091's "exit debt bridge uses the same scope" cross-check is addressed in `lbo-returns-contract.md` §2 (`LESS_TOTAL_DEBT`). |
| FL-057, FL-059, FL-061, FL-062, FL-063, FL-064 | `REV`, `EBITDA`, `LESS_CAPEX`, `LESS_NWC`, `LESS_TAXES`, `FCF_UNLEVERED` (LBO_CashFlow statement) | See §8 below — these are upstream-of-debt-schedule inputs, handled separately since they're about revenue/EBITDA/capex quality, not loan mechanics. |

### Rows addressed by the returns contract (sponsor/waterfall)

FL-093 through FL-105 (`EXIT_EBITDA`, `EXIT_MULTIPLE`, `ENTERPRISE_VAL`, `LESS_TOTAL_DEBT`, `PLUS_CASH`, `NET_DEBT`, `ENDING_EQUITY`, `ENTRY_EQUITY`, `MOIC`, `SPONSOR_IRR`) — see `lbo-returns-contract.md` §1-§4 for individual dispositions; not repeated here to avoid duplication.

## 8. LBO_CashFlow statement rows (FL-057, FL-059, FL-061-064) — scoped disposition, not a full rebuild

These are genuinely upstream of A06's core loan-schedule/returns remit (they feed `FCF_UNLEVERED`, which the debt schedule then consumes) but are formally A06's primary FL-* records per the backlog's own assignment. Dispositions:

- **FL-057 (`REV`, link to forecast driver)**: `defer_with_approval` — A12 (forecasts/scenarios) owns driver-based linking generally; A06 should not build a parallel revenue-driver mechanism. Flagging for A12 to pick up when that agent runs, not solving here.
- **FL-059 (`EBITDA`, reported-to-adjusted bridge)**: `merge_with_other_proposal` — this is the SAME "reported vs. adjusted with a reason" concept A04's `Financial_Line_Value_Evidence__c` (`Reported_Value__c`/`Adjustment_Value__c`/`Adjustment_Reason__c`) already built generically for exactly this purpose (confirmed, `data-contracts-a04.md`). No new mechanism needed — just use the existing one for `EBITDA`, same as any other adjustable figure.
- **FL-061/062/063 (`LESS_CAPEX`/`LESS_NWC`/`LESS_TAXES`, maintenance-vs-growth capex / signed NWC release / cash-tax-schedule linkage)**: `add_field`/`derive_only` candidates, but these require a capex-classification policy, a working-capital schedule object, and a tax-policy schedule respectively — each a genuine new sub-model comparable in scope to the loan schedule itself. **Recommending these be split into their own follow-up pass** rather than bundled into this already-large response; flagging explicitly rather than silently deferring. FL-062's sign-handling half (a release should increase FCF) is already solved generically by `financial-policy.md` §4's `SignedMovement` SignConvention — applying that existing enum value to `LESS_NWC`'s `Financial_Line_Item__mdt` row is a one-line metadata change A06 is making now (see §9), even though the fuller working-capital-schedule object is deferred.
- **FL-064 (`FCF_UNLEVERED`)**: `not_applicable` — existing formula is correct; its own acceptance check ("debt service deducted once, negative result flows into funding shortfall") is satisfied structurally by §3's calculation order (debt service is deducted ONLY in the debt schedule, never twice).

## 9. Required_For_Approval__c recommendation

Per `financial-policy.md` §8's explicit handoff: P0-relevant LBO codes feeding `MOIC`/`SPONSOR_IRR` should be `Required_For_Approval__c = true`: `ENTRY_EQUITY`, `EXIT_EBITDA`, `EXIT_MULTIPLE`, `ENDING_EQUITY`'s direct inputs (`NET_DEBT`, which itself needs `LESS_TOTAL_DEBT`/`PLUS_CASH`), and — once built — `SponsorOwnership`/`NF-082`. Rationale: a credit/investment decision based on a `Missing` MOIC or IRR (silently rendering as blank/0 today, per the OLD engine behavior A03 is reversing) is exactly the "missing input must not produce a passed... check" failure mode `SHARED_RULES.md` exists to prevent, and these are the specific inputs with no reasonable default. Every OTHER LBO code (interest rates, sweep percentages, etc.) stays `false` — a missing sweep percentage just means no optional paydown occurs this period, which is a valid, meaningful state (not every gap is approval-blocking).

**SignConvention recommendation (not yet applicable — recorded for whoever deploys A02's `Sign_Convention__c` field)**: confirmed via `ls force-app/main/default/objects/Financial_Line_Item__mdt/fields/` that `Sign_Convention__c` does NOT exist in deployed source yet — A02's `data-contracts.md` specified it but did not create the field's own source file, so it cannot be set on any `Financial_Line_Item__mdt` record today (doing so would reference a non-existent field and fail to deploy). Recording the intended values here for whoever adds that field: `LESS_NWC` → `SignedMovement` (not `PositiveExpense`, since a working-capital release is a valid negative "Less:" entry per FL-062); `NET_DEBT` → `SignedBalance` (can legitimately be negative, FL-099's own acceptance check); every `*_BEG_BAL`/`*_END_BAL` balance → `SignedBalance`.

---

## 10. Real code shipped and tested

**What**: a new, additive module `src/editing/lboDebtSchedule.ts` implementing §3's 5-step calculation order as pure functions operating on a `DebtTrancheInput[]` + prior-period balances, returning the period's interest/amortization/sweep/ending-balance figures per tranche — built to be called from `financialGridColumnBuilder.tsx` once `Debt_Tranche__c` is actually deployed and queryable (not wired in yet, since that requires the undeployed schema; this is intentionally the same "build and test the engine logic now, wire it to live data later" sequencing A03 used for `evaluateFormulaWithStatus`).

Also: `src/editing/lboSponsorReturns.ts` implementing the ownership-aware sponsor-proceeds calculation and a dated-cash-flow XIRR-style solver — see `lbo-returns-contract.md` §5 for the returns-side test evidence; this document covers only the debt-schedule half.

**Test evidence** (run from `force-app/main/default/uiBundles/sfspreadsheet/`):

```
npx vitest run
```
Result: **Test Files: 55 passed (55). Tests: 686 passed (686).** Baseline before this change: 638/638 (A05's number) — 48 new tests: 23 for `lboDebtSchedule.ts` (interest-on-beginning-balance correctness, floor/fixed-rate/Fixed-rate branches, day-count fraction for each of the 3 bases, mandatory-amort capping at outstanding principal, balloon-at-maturity, sweep priority ordering and partial-percent carry-forward across 2+ tranches, revolver draw-capped-at-commitment, revolver paydown sourced from sweep, negative-FCF produces zero sweep not negative repayment, PIK vs. cash-pay mezzanine branching, full-integration multi-tranche period runs) and 25 for `lboSponsorReturns.ts` (ownership-based proceeds split including the literal FS-23 60%-ownership gate, MOIC with and without interim distributions, dated IRR matching the AT-020 fixture at both 1-year and 5-year holding periods plus a 3-flow interim-distribution case, the preserved two-point mode, and the distribution-waterfall tiers). Zero regressions; both test files passed on first run against the implementation.

```
npm run build
```
Result: **Exit 0.** Same pre-existing notices as every prior agent's baseline.

```
npm run lint
```
Result: **Exit 0. 0 errors, 14 warnings** — identical to baseline, zero new.

**What this does NOT yet do**: call this new module from the live grid-rendering path. That wiring depends on `Debt_Tranche__c` actually being deployed and on a UI for entering tranche terms (today there's no form for "set up a term loan's rate/floor/sweep terms" — that's a real, scoped follow-up UI task for whoever picks this up next, likely alongside A13's shared presentation work). The calculation CORE is real, tested, and ready; the schema deployment and UI wiring are explicitly out of scope for this pass, consistent with every prior agent's "no live deployment" discipline.
