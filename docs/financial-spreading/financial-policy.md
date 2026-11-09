# Financial policy (A02)

Owner: A02. Status: policy defined and documented; **not yet implemented or tested** (`implemented_unverified` — see `implementation-trace.md`). This document is binding on A03 (formula engine), A04 (approvals), A06-A11 (domain owners) once accepted — they implement against this, they do not redefine it. Where this document could not respon­sibly fix a value without business authority, it says so explicitly and defers to the user, following the same discipline as `decisions/DEC-001-inventory-identity.md`.

Closes primary ownership of: FS-27, NF-001, NF-002, NF-003, NF-004, NF-005, NF-006, NF-007, NF-008, NF-009, NF-026. Formal dispositions for each are in `candidate-field-decisions.md`; this document is the policy content itself.

Grounded in `schema-inventory.md` and `architecture-map.md` (A01's findings) — every claim about current behavior cites those documents, not assumption.

---

## 1. Unit (NF-001)

Enum on `Financial_Line_Item__mdt`. Declares what kind of number a line item or ratio is, independent of its formula.

| Value | Meaning | Storage |
|---|---|---|
| `Currency` | A monetary amount in the spread's reporting currency | Matches existing `Value__c` Currency type |
| `Percentage` | A ratio or rate, stored as a decimal fraction (see §3) | Numeric, e.g. `0.85` |
| `Multiple` | A ratio expressed as an "x" multiple (DSCR 1.5x, MOIC 2.0x) | Plain decimal, e.g. `1.5` — never written as `150%` |
| `Count` | A dimensionless integer (tenant count, draw count) | Integer |
| `Days` | A day count (DSO, aging buckets) | Integer or decimal |
| `Area` | A physical area (CRE rentable square footage) | Decimal; **requires a paired area-unit** (sq ft vs. sq m) — this is a separate attribute A10 must carry alongside NF-098-112's rent-roll fields, not resolved by `Unit=Area` alone. Flagged as an open dependency for A10, not solved here. |

`Multiple` and `Percentage` are deliberately distinct values, even though both are "ratios" — this is exactly what prevents a DSCR of `1.5` from ever being displayed or stored as `150%`, and vice versa.

## 2. Scale (NF-002)

Enum on `Financial_Line_Item__mdt`, applies only to `Unit = Currency` fields (must be null/not-applicable for every other Unit).

| Value | Meaning |
|---|---|
| `Units` | Stored value is the actual face amount |
| `Thousands` | Source was expressed in thousands |
| `Millions` | Source was expressed in millions |

**Scale is an input-time conversion, not a display-time format.** Per the mandate ("convert once at input"): when `Scale` is anything other than `Units`, the UI converts the entered number to actual face value (multiplying by 1,000 or 1,000,000) *before* it is stored in `Value__c`, and `Value__c` always holds the true face amount afterward. `Scale` metadata exists to tell the input UI how to interpret what the analyst types, not to re-scale a number every time it's displayed. This directly resolves AT-011 (pasting a GBP-thousands schedule into a GBP-units spread): the import/paste preview must show the detected/declared scale and require confirmation before converting, per the explicit instruction to "reject ambiguous scale input or require confirmation" — silent, unconfirmed scale conversion is not acceptable.

## 3. Percentage storage convention (FS-27, AT-010)

**One convention, chosen here, binding on every percentage field:** a percentage is always stored as a decimal fraction (`85%` is stored as `0.85`), matching `Financial_Assumption__c`'s existing `Percent` type fields (confirmed in `schema-inventory.md` SC-013) — this is reuse of an existing, already-correct pattern, not a new invention.

Input-shape handling (AT-010's exact test: 85%, 0.85, and 85 typed into the same field):
- `85%` (with an explicit `%` sign in the input) → stored as `0.85`. Unambiguous, auto-convert.
- `0.85` → stored as `0.85`. Unambiguous, no conversion needed.
- Bare `85` with no `%` sign, in a field whose `Unit = Percentage` → **ambiguous**. The UI must not silently guess. Two acceptable behaviors, either is compliant with this policy, and the choice between them is a UX decision for A13 to make once, consistently, everywhere — not per-field: (a) reject with an inline message asking for `%` or a decimal fraction, or (b) show a confirmation ("Did you mean 85%?") before converting. **Do not silently store bare `85` as `0.85` without confirmation, and do not silently store it as `85` (8500%)** — both are silent misinterpretation of a real financial input, which is exactly what FS-27/AT-010 exists to prevent.

## 4. SignConvention (NF-003)

Enum on `Financial_Line_Item__mdt`. Per the explicit caution that "negative working-capital investment can be a cash release" and "negative net debt and negative net worth can be valid" — one universal non-negative rule is wrong, so this enum carries the distinction per field:

| Value | Meaning | Example |
|---|---|---|
| `PositiveExpense` | Entered and stored as a positive number representing an outflow/reduction; the consuming formula applies the subtraction | `OPEX`, `COGS` — `GROSS_PROFIT - OPEX` |
| `SignedMovement` | Entered/derived with its natural mathematical sign representing a period-over-period change (positive = increase, negative = decrease) | `CF_CHG_AR`, `CF_CHG_EQUITY` |
| `SignedBalance` | Entered/derived with its natural sign; the figure can legitimately be negative as a balance, not an error | `NET_AVAIL` (can be negative — overadvance), `NET_DEBT`, any net-worth figure |

A validation rule that rejects a negative number outright must only ever be attached to a `PositiveExpense` field. Attaching a blanket non-negative check to a `SignedBalance` field is a policy violation of this document — this is the concrete guardrail against the "general zero floor" anti-pattern the shared rules warn about.

## 5. ApplicableUseCases (NF-004)

A multi-select field on `Financial_Line_Item__mdt`, domain = the 6 `Statement_Category__c` values (`Business`, `Guarantor`, `Leveraged_Buyout`, `Asset_Based_Lending`, `CRE_NOI`, `CRE_Construction_Drawdown`).

**Scoped disposition, not a blanket 209-row change**: today, use-case-to-statement-type narrowing lives entirely in client-side `statementTypeNarrowing.ts` (confirmed, `schema-inventory.md` SC-014) — a real gap, since changing which use cases see which statement type requires a code deploy, not a config change. But for 202 of 209 `Financial_Line_Item__mdt` rows, `ApplicableUseCases` would be fully redundant with what `Statement_Type__c` → `Spread_Subject_Mapping__mdt` already implies (each statement type already maps to exactly the use case(s) that can ever show it). The **only** rows where this field adds real, non-redundant information are the 7 shared `KeyRatios` rows (`FL-039` through `FL-045`), because `FINANCIAL_SPREADING_FIELDS.md`'s own documentation shows each of those 7 codes is only meaningfully "surfaced" for a subset of the use cases that can render the `KeyRatios` statement type at all (e.g. `CRE_DSCR`/`DEBT_YIELD`/`CAP_RATE`/`OER` are only meaningful for `CRE_NOI`, not `Business`, even though both use cases render the same `KeyRatios` grid). **Disposition: `add_field`, scoped to the 7 KeyRatios rows only.** Populating it on the other 202 rows is unnecessary duplication of data already derivable from existing relationships — do not do it, per the pack's own instruction to "check and reuse the existing schema first."

## 6. AggregationMethod (NF-005)

Enum on `Financial_Line_Item__mdt`, documenting (not changing) how a line item's displayed value is actually produced:

| Value | Meaning | Maps to existing mechanism |
|---|---|---|
| `Formula` | Value is computed by evaluating `Formula__c` against other line items at render time | Existing `Is_Calculated__c = true` + non-blank `Formula__c` |
| `DetailSum` | Value is the sum of child `Financial_Detail_Item__c` records filtered to this code | Existing `Is_Detail_Aggregated__c = true` (today exactly 3 rows: `REV_GPR`, `PFS_REAL_ESTATE`, `PFS_INVESTMENTS`) |
| `ClosingBalance` | Value represents a point-in-time balance, not a period flow, and is not summed across anything | Default implicit behavior for ordinary editable balance-sheet-style codes today (e.g. `CASH`, `LT_DEBT`) — not currently tagged anywhere, this value makes that implicit assumption explicit |
| `WeightedAverage` | Value is a weighted measure across multiple records (e.g. weighted-average lease term) | **No current line item uses this.** Included for A10/A06's future extension; not populated on any of the 209 existing rows today. |

This enum is additive documentation layered alongside the existing `Is_Calculated__c`/`Is_Detail_Aggregated__c` booleans — it does **not** replace them, since application code already branches on those two flags and changing that is out of scope for a metadata-labeling exercise.

## 7. FormulaVersion (NF-006)

**Confirmed gap, not just a proposal**: `schema-inventory.md` SC-006 confirms there is no version field anywhere on `Financial_Line_Item__mdt` today — a formula change currently applies retroactively to every historical period that references that code, silently, with no migration mechanism.

Policy requirement (implementation detail deferred to A03/A04, who own the formula engine and approval snapshot mechanism respectively): every `Financial_Line_Item__mdt` row must carry a monotonically increasing version marker that increments whenever `Formula__c` changes, and every approved snapshot (NF-018, `ApprovedSnapshot`) **must** record the exact `FormulaVersion` in effect at the moment of approval — not merely a reference to the current (possibly since-changed) metadata record. This is the concrete mechanism that satisfies "do not overwrite historical approved results when templates or formulas change."

The exact storage shape (an incrementing integer plus a separate version-history child object, vs. some other mechanism) is an A03/A04 implementation decision once they build the formula engine's versioning and the approval snapshot mechanism — A02's job here is the policy requirement (immutable binding, no retroactive silent change to an approved result), not the object model for it.

## 8. RequiredForApproval (NF-007)

Boolean on `Financial_Line_Item__mdt`, scoped per `(Statement_Type__c, Code__c)` — not global. Governs whether a null/`Missing` value for this specific code blocks spread approval submission.

Default `false` for every row. **A02 does not set this to `true` for any specific code in this document** — doing so would mean selecting which inputs are credit-decision-critical, which is exactly the kind of "financial threshold... without a documented basis" the shared rules forbid A02 from inventing. Each domain owner (A06 for LBO, A07 for Business, A09 for ABL, A10 for CRE, A11 for Construction) must set this flag on their own codes as part of closing their own FL-*/NF-* items, informed by whichever of the P0 ratios in their domain (DSCR, Current Ratio, MOIC, NET_AVAIL, etc.) that code feeds into — and must record the rationale in their own handover, not silently default every ratio-feeding field to required.

## 9. ValidationRule (NF-008)

Split disposition, not a single field — the proposal bundles two genuinely different mechanisms:

- **Range bounds** (e.g., an advance rate must be between 0% and 100%): two new optional `Decimal` fields on `Financial_Line_Item__mdt` — `Min_Value__c` and `Max_Value__c`. This part is a straightforward `add_field`.
- **Denominator and conditional rules** (e.g., "this code can never be used as a denominator if it resolves to a `SignedBalance` of exactly zero"): these are formula-engine-level rules, not per-record configuration values representable in today's schema shape — this part is `derive_only` / engine logic owned by A03, not a stored field.

Record this as a **split disposition** in `candidate-field-decisions.md` rather than forcing NF-008 into one bucket — the proposal as written conflates two different kinds of validation.

## 10. DecimalPrecision (NF-009)

**Two separate new `Integer` fields on `Financial_Line_Item__mdt`, not one** — this directly implements "keep internal calculation precision separate from display rounding":

- `Calculation_Precision__c` — decimal places retained internally during formula evaluation chains. Recommend a minimum of 6 for any `Percentage`- or `Multiple`-unit field, to avoid compounding rounding error across multi-step cross-statement formula chains (e.g. MOIC → SPONSOR_IRR). `Value__c`'s underlying Currency type (confirmed in SC-011, no explicit scale/precision override, inherits org default ~2 decimals) is **not sufficient** for this on its own — a DSCR multiple or decimal-fraction percentage routinely needs more precision than 2 decimal places, which is a concrete, evidence-based reason this field is needed, not a generic ask.
- `Display_Precision__c` — decimal places actually rendered in the grid. Recommend 2 for `Currency`, 1-2 for `Multiple` (e.g. "1.52x"), 1 for a `Percentage` rendered in percent form (e.g. "85.0%" even though the underlying stored value is `0.850000`).

## 11. ValueStatus (NF-026) and its effect on calculations (FS-27, FS-12, FS-25)

Enum on `Financial_Line_Value__c` (new field; the existing `financialSpreadMapper.ts` code already distinguishes "field is null" from "no row exists," per `architecture-map.md` §6 — this builds on that existing foundation, it is not starting from nothing).

| Value | Meaning |
|---|---|
| `EnteredZero` | Analyst explicitly entered/confirmed a real value of `0`. A row exists; `Value__c = 0`. Flows into calculations as a genuine zero. |
| `Missing` | No meaningful figure has been entered yet. A dependent formula must itself report `Missing` — it must **never** silently substitute `0` and return a clean-looking number. |
| `NotApplicable` | This code does not apply to this subject/period/use case (e.g. a CRE-only ratio for a Business spread) — distinct from `Missing`, which implies a value *should* exist but doesn't. A formula depending only on `NotApplicable` inputs reports `NotApplicable`, not `Missing` and not a blank cell with no explanation. |
| `Invalid` | A value exists but fails a `ValidationRule` (§9) or violates its declared `SignConvention` (§4). A dependent formula must propagate `Invalid`. |

**Propagation rules for dependent calculations (this is the concrete mechanism satisfying "a missing input must not produce a passed reconciliation or covenant check" — not a restated goal, an actual rule):**

1. If **any** input to a formula is `Invalid`, the formula's result is `Invalid`. (`Invalid` takes precedence over `Missing` if a formula has both kinds of problem inputs.)
2. Else if **any** input is `Missing`, the formula's result is `Missing`.
3. Else if **every** input relevant to the formula is `NotApplicable`, the formula's result is `NotApplicable`.
4. Else (every input is `EnteredZero` or a normal resolved value), the formula evaluates normally — `EnteredZero` participates in arithmetic as a real `0`.
5. **Zero-denominator rule**: if a ratio's denominator resolves specifically to `EnteredZero` (a real, confirmed zero — e.g. debt genuinely paid off to `0`), the ratio's result is `Invalid` (mathematically undefined), **not** a silently-returned `0`, `Infinity`, or a passed covenant check. This is distinct from a `Missing` denominator, which makes the ratio `Missing` for a different reason (incompleteness, not mathematical undefinedness).

**This is a required behavior change, not documentation of existing behavior.** `architecture-map.md` §1 confirms the currently-deployed formula engine resolves any missing/unresolvable code to `0` by design (`sumChain`/`productChain`), and returns `null` (not `Invalid`) on exact-zero division. Rule 2 above directly reverses today's "missing means 0" behavior. **A03 must implement this as a real code change to the formula engine**, not treat it as already satisfied — flagging this explicitly so A03 does not mistake today's behavior for compliance.

---

## 12. DEC-001 resolution: `Financial_Line_Value__c` statement-type discriminator

The user accepted Option 2 (independent figures) for the `INV_RAW`/`INV_WIP`/`INV_FG` collision between `BorrowingBaseCertificate` and `ABL_NOLV_Waterfall` (see `decisions/DEC-001-inventory-identity.md`). This section is A02's required concrete specification of that fix.

**Field**: `Statement_Type__c` on `Financial_Line_Value__c` — a **restricted Picklist**, not a free-text field. Domain: the same 12 statement-type values already used on `Financial_Line_Item__mdt.Statement_Type__c` (`IncomeStatement`, `BalanceSheet`, `CashFlowStatement`, `KeyRatios`, `PersonalFinancialStatement`, `LBO_CashFlow`, `LBO_DebtSchedule`, `LBO_ReturnsWaterfall`, `BorrowingBaseCertificate`, `ABL_NOLV_Waterfall`, `CRE_NOI_Statement`, `CRE_Construction_Drawdown`).

**Why a restricted Picklist, not Text**: `Statement_Category__c` (SC-001) is a cautionary example of a free-text field with no schema-level value enforcement, relying entirely on code discipline. This new field exists specifically to close a bug caused by an under-constrained key space — it should not repeat that same weak-constraint pattern. A real restricted Picklist, matching `Scenario__c`'s pattern (SC-002, a genuinely schema-enforced field), is the stronger and directly comparable precedent already in this schema.

**Scope of population — all new rows, not just ABL's**: confirmed by direct review of all 209 `FL-*` rows (via `FINANCIAL_SPREADING_FIELDS.md`'s full per-use-case code listing) that `INV_RAW`/`INV_WIP`/`INV_FG` across `BorrowingBaseCertificate`/`ABL_NOLV_Waterfall` is the **only** code collision across all 12 statement types today — every other use case's statement types use entirely disjoint code sets. Despite that, this policy requires `Statement_Type__c` to be populated on **every** new `Financial_Line_Value__c` row going forward, across all six use cases, not just ABL's. Rationale: it costs nothing on non-colliding rows, and it protects against a *future* metadata addition accidentally introducing a new collision elsewhere without anyone noticing (the exact failure mode that produced this defect in the first place). This makes `(Financial_Period__c, Statement_Type__c, Line_Item_Code__c)` the uniform real key everywhere, rather than a special case carved out only for ABL.

**Population mechanism**: the calling application code already knows which statement type it is rendering at write time (confirmed, `architecture-map.md`: `statementTypesToFetch` iterates per statement type) — this is a matter of threading that already-known value into the existing mutation builder (`buildFinancialLineValueMutation.ts`), not inferring it from nothing. This is implementation work for whichever agent owns that file going forward (A09 for the immediate ABL fix; the broader six-use-case rollout is shared infrastructure, likely A05's save-path remit).

**Uniqueness enforcement — honest caveat, not an overclaim**: Salesforce does not support a native composite-unique database constraint across three fields the way a relational `UNIQUE(a,b,c)` index would. The realistic options — (a) a trigger/flow-populated single Text field concatenating `Financial_Period__c + Statement_Type__c + Line_Item_Code__c`, marked `unique`/external ID, or (b) continuing to enforce the composite key at the application layer only (as today, per the existing documented limitation in `buildFinancialLineValueMutation.ts`) — are both viable, but choosing between them requires verifying exact Salesforce platform behavior this document cannot certify from policy alone. **This is handed to A04/A05 as an explicit open implementation question, not resolved here** — do not assume either mechanism works until it's been verified against the actual platform.

**Migration / backfill rule for existing rows (required by DEC-001, not optional)**: for the 3 affected codes (`INV_RAW`, `INV_WIP`, `INV_FG`) on every existing `Asset_Based_Lending` spread:

1. Backfill the existing single stored row's `Statement_Type__c = "BorrowingBaseCertificate"`. Rationale, using evidence already discovered rather than an arbitrary pick: `Spread_Subject_Mapping__mdt`'s own `Sort_Order__c` (confirmed in `schema-inventory.md` SC-014) lists `BorrowingBaseCertificate` ahead of `ABL_NOLV_Waterfall` for the `Account` subject — i.e., the application's own existing ordering already treats BBC as the primary/first statement an analyst encounters for this use case, making it the more defensible default attribution than an arbitrary coin-flip.
2. The corresponding `ABL_NOLV_Waterfall` figure for that period and code is **not** backfilled with a copy of the same number — it is explicitly set to `ValueStatus = Missing` and flagged for mandatory analyst re-entry. **The original NOLV-specific figure, if it ever genuinely differed from the BBC figure before the silent-overwrite bug ran, is unrecoverable — there is no audit trail to reconstruct it.** This must be disclosed to data owners as a known, permanent gap in historical records for any ABL spread where both grids were ever edited for the same period and code, not silently backfilled with a guess. This exact disclosure requirement is binding on whichever agent (A09 and/or A15) executes the migration.
3. Every other `(Statement_Type__c, Code__c)` pair across all 209 `FL-*` rows is unambiguous (confirmed, no other collision exists) and can be backfilled with its one obvious, correct `Statement_Type__c` with zero data loss and zero ambiguity.

---

## 13. Open items requiring the user's decision (same bar as DEC-001 — not engineering details)

None generated new by this document beyond what's already logged. Everywhere this document needed a genuine financial-policy judgment call with no existing basis (e.g., which specific codes should be `RequiredForApproval`, exact denominator policy per ratio family), it deferred to the relevant domain owner (A06/A07/A09/A10/A11) rather than fabricating a universal rule or escalating prematurely — those owners have the domain context to make a documented, defensible call when they close their own FL-*/NF-* items, and SHARED_RULES.md's instruction to not "select financial thresholds... without a documented basis" applies to them too, not just to A02.
