# Candidate field decisions (A02)

Two parts: (1) formal Decision Records closing A02's own 11 primary source IDs, using the `templates/DECISION_TEMPLATE.md` structure; (2) A02's required review of all 126 `NF-*` proposals, layering a recommended disposition onto A01's existing reuse-map (`architecture-map.md` §6) using the required vocabulary (`reuse_existing`, `add_field`, `add_relation`, `derive_only`, `merge_with_other_proposal`, `not_applicable`, `defer_with_approval`). Part 2 does not override each domain owner's authority to make the final call on their own primary NF items — it is A02's recommendation, citing schema facts, for them to accept, adjust, or override with their own domain rationale.

---

## Part 1 — Decision Records for A02's primary ownership

### DEC-A02-01 — FS-27 (Input states and units)

Related IDs: FS-27, NF-001 through NF-009, NF-026, AT-009, AT-010, AT-011.
Owner: A02.
Status: **accepted**.
Evidence and source version: `schema-inventory.md` SC-004, SC-011; `architecture-map.md` §1.
Existing implementation: no unit/scale/sign/precision metadata exists today on `Financial_Line_Item__mdt`; `Value__c` is a bare Currency field with no explicit precision override.
Options considered: (a) a single generic "format" field; (b) fully decomposed per-concern fields (unit, scale, sign, precision as separate enums/fields). 
Selected treatment: (b) — decomposed, per `financial-policy.md` §1-§4, §10.
Reason: a single generic field cannot express that `Unit=Multiple` and `Unit=Percentage` require different sign/rounding treatment, or that `Scale` only applies to `Unit=Currency`. Decomposition is what lets the zero-floor and sign-convention anti-patterns be prevented per-field rather than globally.
Effect on historical versions: none — this is new metadata, existing rows unaffected until domain owners populate it for their own codes.
Affected contracts and agents: A03 (formula engine must respect `SignConvention`/`ValueStatus`), A04 (approval completeness checks use `RequiredForApproval`), A06-A11 (populate these fields on their own codes).
Validation tests: AT-009, AT-010, AT-011 (not yet executable — fields don't exist yet; A14 to build once A03/A04 implement).
Approval evidence: none required — this is a technical contract, not a credit-policy threshold.

### DEC-A02-02 — NF-001 (Unit)

Related IDs: NF-001, FS-08, FS-27.
Owner: A02. Status: **accepted**. Disposition: **add_field** (`Unit__c` on `Financial_Line_Item__mdt`).
Evidence: `schema-inventory.md` SC-005 — confirmed no equivalent field exists among the 10 deployed `Financial_Line_Item__mdt` fields.
Selected treatment: 6-value restricted Picklist per `financial-policy.md` §1, plus a companion `Area_Unit__c` for the Area case.
Rationale: no existing field distinguishes currency/percentage/multiple/count/days/area today — confirmed gap, not reuse.

### DEC-A02-03 — NF-002 (Scale)

Related IDs: NF-002, FS-08, FS-27, AT-011.
Owner: A02. Status: **accepted**. Disposition: **add_field** (`Scale__c` on `Financial_Line_Item__mdt`).
Rationale: no existing scale metadata; per `financial-policy.md` §2, this is an input-time conversion flag, not a display format — genuinely new, not derivable from `Unit__c` alone.

### DEC-A02-04 — NF-003 (SignConvention)

Related IDs: NF-003, FS-08, FS-27.
Owner: A02. Status: **accepted**. Disposition: **add_field** (`Sign_Convention__c` on `Financial_Line_Item__mdt`).
Rationale: confirmed no existing field distinguishes positive-expense-input vs. signed-movement vs. signed-balance treatment; this is the direct mechanism preventing the "general zero floor" anti-pattern `SHARED_RULES.md` warns against.

### DEC-A02-05 — NF-004 (ApplicableUseCases)

Related IDs: NF-004, FS-08, FS-27.
Owner: A02. Status: **accepted**. Disposition: **add_field, narrowly scoped** (`Applicable_Use_Cases__c` on `Financial_Line_Item__mdt`, populated on the 7 shared `KeyRatios` rows only — `FL-039` through `FL-045`).
Rationale: `architecture-map.md` §6 flagged this as having "a weak partial analog" via `Statement_Type__c` + `STATEMENT_PREFIXES`. Confirmed on full review: for 202 of 209 rows this would be fully redundant with the existing `Statement_Type__c` → `Spread_Subject_Mapping__mdt` chain. Only the 7 KeyRatios rows carry genuinely non-redundant per-use-case applicability (per `FINANCIAL_SPREADING_FIELDS.md`'s own "Ratios surfaced for this use case" notes for Business vs. CRE_NOI). **Do not populate the other 202 rows** — this avoids inventing duplicate data the pack explicitly cautions against ("check and reuse the existing schema first").

### DEC-A02-06 — NF-005 (AggregationMethod)

Related IDs: NF-005, FS-08, FS-27.
Owner: A02. Status: **accepted**. Disposition: **add_field, additive** (`Aggregation_Method__c` on `Financial_Line_Item__mdt`).
Rationale: documents (does not replace) the existing `Is_Calculated__c`/`Is_Detail_Aggregated__c` booleans, which application code already branches on (confirmed, `schema-inventory.md` SC-007) — changing that branching logic is out of scope here. New value `WeightedAverage` has zero current users; included for A06/A10's future extension, not populated on any existing row today.

### DEC-A02-07 — NF-006 (FormulaVersion)

Related IDs: NF-006, FS-08, FS-12, FS-25.
Owner: A02. Status: **accepted**. Disposition: **add_field** (`Formula_Version__c` on `Financial_Line_Item__mdt`) **plus derive_only** (the approval-snapshot binding mechanism itself is A04's engine work, not a field A02 can fully specify).
Rationale: `schema-inventory.md` SC-006 confirms zero version-tracking exists today — a formula change currently applies retroactively to history with no record. This is a confirmed, not hypothetical, gap directly blocking FS-12/FS-25's approval-snapshot requirements.

### DEC-A02-08 — NF-007 (RequiredForApproval)

Related IDs: NF-007, FS-08, FS-27.
Owner: A02. Status: **accepted**. Disposition: **add_field** (`Required_For_Approval__c` Checkbox on `Financial_Line_Item__mdt`, default `false`).
Rationale: genuinely new; A02 explicitly declines to set this `true` for any specific code (that is a domain-owner credit-policy judgment, not A02's to make — see `financial-policy.md` §8).

### DEC-A02-09 — NF-008 (ValidationRule)

Related IDs: NF-008, FS-08, FS-27.
Owner: A02. Status: **accepted, split disposition**. Range-bound half: **add_field** (`Min_Value__c`, `Max_Value__c`). Denominator/conditional-rule half: **derive_only** (formula-engine logic, A03's domain — not representable as a static field).
Rationale: the proposal as written conflates a storable config value with engine-level logic; splitting it is more honest than forcing one disposition on both halves.

### DEC-A02-10 — NF-009 (DecimalPrecision)

Related IDs: NF-009, FS-08, FS-27.
Owner: A02. Status: **accepted**. Disposition: **add_field, decomposed into two fields** (`Calculation_Precision__c`, `Display_Precision__c` on `Financial_Line_Item__mdt`).
Rationale: `Value__c`'s Currency type has no explicit precision override (confirmed SC-011, inherits ~2-decimal org default) — concretely insufficient for a DSCR multiple or decimal-fraction percentage, which need more internal precision than they display. One field cannot serve both purposes; `SHARED_RULES.md` explicitly asks for them to be kept separate.

### DEC-A02-11 — NF-026 (ValueStatus)

Related IDs: NF-026, FS-12, FS-25, FS-27, AT-008, AT-009.
Owner: A02. Status: **accepted**. Disposition: **add_field** (`Value_Status__c` on `Financial_Line_Value__c`) **plus derive_only** (the propagation rules in `financial-policy.md` §11 are formula-engine behavior, A03's to implement).
Rationale: builds on an existing partial foundation (`financialSpreadMapper.ts` already distinguishes null-field from no-row, per `architecture-map.md` §6) rather than starting from nothing — but the 4-state enum and its propagation rules are new. This is the direct mechanism closing "a missing input must not produce a passed reconciliation or covenant check," and it requires a real behavior change to today's formula engine (which currently treats every missing code as `0` — confirmed, `architecture-map.md` §1), not just a documentation label.

### DEC-A02-12 — DEC-001 implementation (Financial_Line_Value__c.Statement_Type__c)

Related IDs: FS-14, SC-004, AT-023, DEC-001.
Owner: A02 (specification); A09/A05 (implementation); A15 (migration execution).
Status: **accepted** — this is A02's required concrete follow-through on the user's DEC-001 decision, not a new open decision.
Disposition: **add_field** (`Statement_Type__c`, restricted Picklist, on `Financial_Line_Value__c`).
Full specification, rationale, and the required historical-data migration/disclosure rule: `financial-policy.md` §12.

---

## Part 2 — Disposition layer over all 126 NF-* proposals

Legend: **Rec.** = A02's recommended disposition (required vocabulary). Domain owners retain final authority to accept or override with documented domain rationale per `MASTER_PROMPT.md`'s ownership model — this is not a unilateral close-out of another agent's primary record.

### NF-001 through NF-026 (A02's own primary items)

See Part 1 above — all resolved with full Decision Records, not repeated here.

### NF-010 through NF-019 (A04 primary — Spread/version lifecycle)

| NF-ID | Candidate | Rec. | Rationale |
|---|---|---|---|
| NF-010 | Status (5-state) | `add_field` | Confirmed only a 3-state `SpreadStatus` enum exists (`architecture-map.md` §2) — missing "Approved" (distinct from "Finalized"?) and "Superseded"/"Archived". **A04 must explicitly decide whether `Finalized` IS the new `Approved`, or both coexist** — do not silently rename. |
| NF-011 | Analyst | `add_field` | No preparer-identity field exists on `Financial_Spread__c` today (confirmed, SC-009's full field list). |
| NF-012 | Reviewer | `add_field` | Same — no reviewer role exists in schema today. |
| NF-013 | ApprovalRecord | `add_relation` | A real approval event (approver, date, decision, conditions) is multi-valued over a spread's life — a child object/relation, not a flat field. |
| NF-014 | TemplateVersion | `add_field` | Depends on NF-006 (`Formula_Version__c`) existing first — pin a spread's approved snapshot to the metadata version in effect at approval time. |
| NF-015 | ReportingCurrency | `add_field` | Confirmed no `CurrencyIsoCode` reference exists anywhere in Financial Spreading objects (SC-009) — org is presumably single-currency today; this is forward-looking new scope, not a current gap. |
| NF-016 | AccountingBasis | `add_field` | Genuinely new; explicitly "no automatic compliance claim" per the proposal's own text — A04 must not let this field's existence imply certification. |
| NF-017 | SourceStatementType | `add_field` | Genuinely new evidence-class field. |
| NF-018 | ApprovedSnapshot | `add_relation` | An immutable snapshot of inputs/outputs/assumptions/versions is a child record, not a flat field — same reasoning as NF-013. |
| NF-019 | RecordVersion | `add_field` | Confirmed zero optimistic-locking/version-check mechanism exists anywhere in the save path today (`architecture-map.md` §3) — a genuine from-scratch build for A05, not hardening something partial. |

### NF-020 through NF-025 (A03 primary — Period semantics)

| NF-ID | Candidate | Rec. | Rationale |
|---|---|---|---|
| NF-020 | PeriodStart | `add_field` | `Period` type has `endDate` only (confirmed, `architecture-map.md` §6) — no period-start concept exists. |
| NF-021 | PeriodEnd | `reuse_existing` | Near-exact match to the existing `endDate`/`Period_End_Date__c` (confirmed both in code and schema, SC-010) — A03 should rename/formalize, not add a parallel field. |
| NF-022 | PeriodBasis | `add_field`, partial overlap | `Period_Type__c` already covers Historical/Interim/Projected (SC-010) — A03 must check whether that's extended to cover annual/quarter/month/YTD/trailing, or whether a second, orthogonal field is needed (period-basis and actual/forecast-class may be two different axes being conflated in the proposal). |
| NF-023 | ActualForecastClass | `merge_with_other_proposal` | Likely the same axis as `Period_Type__c`'s existing Historical/Interim/Projected values, or a genuine duplicate of part of NF-022 — A03 should resolve whether this is one field or two before adding anything. |
| NF-024 | OpeningPeriodReference | `add_field` | No explicit opening-period-reference field exists; `PREV_PERIOD` resolution today walks array position, not an explicit stored reference (confirmed, `architecture-map.md` §1). |
| NF-025 | ScenarioVersion | `add_field` | No frozen-version-reference field exists; scenario isolation today is achieved procedurally (caller pre-filters by scenario, confirmed `architecture-map.md` §1/`schema-inventory.md` SC-002) — a real version-freeze field is still a genuine gap for distinguishing two edits to the same scenario's assumptions after the fact. |

### NF-027 through NF-034 (A04 primary — Line value evidence)

| NF-ID | Candidate | Rec. | Rationale |
|---|---|---|---|
| NF-027 | SourceDocument | `add_relation` | File/evidence reference — genuinely new, no equivalent exists on `Financial_Line_Value__c` (confirmed, `LineValue` type has only `lineValueId`, `periodId`, `lineItemCode`, `value`). |
| NF-028 | SourceLocation | `add_field` | Text reference — new. |
| NF-029 | ReportedValue | `add_field` | New — preserves as-reported figure distinct from any analyst adjustment. |
| NF-030 | AdjustmentValue | `add_field` | New — see NF-031. |
| NF-031 | AdjustmentReason | `add_field` | New. NF-029/030/031 together form one coherent "reported vs. adjusted with reason" triad — consider as one design unit, not three independent adds, when A04 implements. |
| NF-032 | OverrideApproval | `add_relation` | References an approval event — depends on NF-013 existing. |
| NF-033 | InputCurrency | `add_field` | New — relevant once multi-currency (NF-015) is in scope; `defer_with_approval` is also defensible if multi-currency itself is deferred — A04's call. |
| NF-034 | FXRateReference | `add_relation` | Same dependency as NF-033 — likely `defer_with_approval` bundled with it. |

### NF-035 through NF-038 (A12 primary — Forecast assumption)

| NF-ID | Candidate | Rec. | Rationale |
|---|---|---|---|
| NF-035 | DriverMethod | `add_field`, partial | `Financial_Assumption__c` has exactly 3 fixed-percentage-growth fields today (confirmed SC-013) — these remain valid as the `Growth`/percentage-of-revenue case; the other 4 methods (fixed-amount, days-based, schedule-linked, etc.) are new. |
| NF-036 | DriverSource | `add_field` | New. |
| NF-037 | EffectivePeriodRange | `add_field` | New — today's 3 drivers apply to every Projected period in a scenario uniformly, no per-range scoping exists. |
| NF-038 | ScenarioAssumptionSet | `add_field` or `add_relation` | Confirmed gap (SC-013): one `Financial_Assumption__c` per spread today, NOT per scenario — a Base-scenario projected period and a Stress-scenario projected period currently use identical growth assumptions. This is the real fix for that confirmed limitation; A12 should treat it as higher-priority than its "P1" label alone suggests, given the confirmed defect it resolves. |

### NF-039 through NF-060 (A07 primary — Business line items) — full cross-check as requested

**Method**: all 22 proposed codes checked against the complete deployed `Financial_Line_Item__mdt` inventory for the `Business` use case's 4 statement types (`IncomeStatement`, `BalanceSheet`, `CashFlowStatement`, `KeyRatios` — full code lists confirmed via `FINANCIAL_SPREADING_FIELDS.md`'s Business section, cross-referenced against `schema-inventory.md`'s confirmation that all 209 rows match deployed metadata exactly). **Result: zero of the 22 match an existing deployed `Code__c` in any Business statement type.** This resolves A01's explicit handoff ("could not resolve without a full enumeration") with a decisive answer, not a partial one.

| NF-ID | Candidate | Rec. | Evidence |
|---|---|---|---|
| NF-039 | INTEREST_EXPENSE | `add_field` | IncomeStatement today has only `COGS`, `OPEX`, `DandA` as expense lines (no interest line) — directly confirms FS-03's finding. |
| NF-040 | INCOME_TAX | `add_field` | No tax line exists in IncomeStatement today. |
| NF-041 | OTHER_NONOPERATING | `add_field` | No equivalent line exists. |
| NF-042 | EBITDA | `add_field` | Today's only subtotal is `GROSS_PROFIT` and `NET_INCOME` — no EBITDA subtotal exists. |
| NF-043 | EBIT | `add_field` | No EBIT subtotal exists. |
| NF-044 | PROFIT_BEFORE_TAX | `add_field` | `NET_INCOME` is the only profit figure today (`GROSS_PROFIT - OPEX - DandA`) — no pre-tax/post-tax split exists, confirming FS-03. |
| NF-045 | OTHER_CURRENT_ASSETS | `add_field` | BalanceSheet's asset lines are exactly `CASH`, `AR`, `INVENTORY`, `FIXED_ASSETS` — no "other" bucket. |
| NF-046 | SHORT_TERM_DEBT | `add_field` | BalanceSheet's only debt line is `LT_DEBT` — no short-term/current debt line exists. |
| NF-047 | CURRENT_LT_DEBT | `add_field` | Same gap — no current-portion-of-LT-debt line exists. |
| NF-048 | ACCRUED_LIABILITIES | `add_field` | BalanceSheet's only liability lines are `AP`, `LT_DEBT` — no accruals line. |
| NF-049 | TAX_PAYABLE | `add_field` | No tax-payable line exists. |
| NF-050 | CURRENT_ASSETS | `add_field` | `TOTAL_ASSETS = CASH + AR + INVENTORY + FIXED_ASSETS` conflates current and fixed assets today — no separate current-asset subtotal exists. Directly confirms FS-02's finding; this is the fix for Current Ratio's numerator. |
| NF-051 | CURRENT_LIABILITIES | `add_field` | `TOTAL_LIABILITIES = AP + LT_DEBT` similarly conflates current and long-term — no current-liability subtotal exists. Fix for FS-02's denominator. |
| NF-052 | CASH_CAPEX | `add_field` | Today `CF_CAPEX = PREV_PERIOD(BS.FIXED_ASSETS) - BS.FIXED_ASSETS` — derived from the asset-balance change, not an actual cash figure. This field is the direct fix for FS-04 (depreciation-only asset decreases are wrongly counted as investing cash today). |
| NF-053 | ASSET_SALE_PROCEEDS | `add_field` | No disposal-proceeds line exists; needed alongside NF-052 to fully fix FS-04. |
| NF-054 | EQUITY_CONTRIBUTIONS | `add_field` | Today `CF_CHG_EQUITY = BS.EQUITY - PREV_PERIOD(BS.EQUITY)` — the whole equity change is treated as cash financing. Direct fix for FS-05. |
| NF-055 | DISTRIBUTIONS | `add_field` | No distributions line exists; needed alongside NF-054 to fully fix FS-05. |
| NF-056 | CASH_INTEREST | `add_field` | No Business-statement cash-interest line exists. Note for A07: a conceptually similar `TOTAL_CASH_INTEREST` exists under the unrelated `LBO_DebtSchedule` statement type — not a reusable field (different object/statement-type context, different spread use case entirely), but worth reviewing as a naming-convention precedent for consistency. |
| NF-057 | SCHEDULED_PRINCIPAL | `add_field` | No Business-statement principal-schedule line exists. |
| NF-058 | DEBT_SERVICE | `add_field` | **High priority — this is the direct fix for FS-01.** Today `DSCR = IS.NET_INCOME + IS.DandA / BS.LT_DEBT` divides by a balance, not a period debt-service figure, which is exactly FS-01's confirmed finding. NF-056/057/058 together are the real fix for DSCR. |
| NF-059 | BS_DIFFERENCE | `add_field` | **Direct fix for FS-07.** Today `CF_TIE_OUT_CHECK` just returns `BS.CASH` — it is not a reconciliation difference check at all, confirmed. No balance-sheet-difference field exists. |
| NF-060 | CASH_DIFFERENCE | `add_field` | Companion to NF-059 for FS-07's cash-flow-vs-balance-sheet reconciliation. |

**Summary for A07**: all 22 are clean `add_field` — no reuse candidates, no ambiguity, no cross-check blocker remaining. NF-050/051 (current asset/liability subtotals) and NF-058 (debt service) are the highest-leverage adds, since they directly implement the fixes FS-01 and FS-02 already specified as required actions — A07 should treat closing those three as inseparable from closing FS-01/FS-02 themselves, not as a separate later task.

### NF-061 through NF-126 (A08/A06/A09/A10/A11 primary)

A01's existing reuse-map (`architecture-map.md` §6) already gives a sound `likely_add_field` verdict with concrete evidence for every row in this range (NF-061-068 Guarantor/PFS, NF-069-085 LBO/loan-schedule, NF-086-097 ABL/certificate, NF-098-112 CRE rent-roll/valuation, NF-113-126 construction-draw) — confirmed by this review as consistent with the schema facts in `schema-inventory.md` (no equivalent object/field exists for any of these in the deployed schema or `src/types/financialSpread.ts`). A02 endorses A01's `likely_add_field` verdicts as the working disposition for all of these (formalized here as `add_field`), with two targeted exceptions worth flagging to the respective owner:

- **NF-086 through NF-097 (ABL)**: A09 should review these specifically against **DEC-001's resolution** (§12 of `financial-policy.md`) before finalizing — some of these candidate fields (if any concern inventory identity/discrimination) may now be partially satisfied by the new `Statement_Type__c` field on `Financial_Line_Value__c`, rather than needing a separate new field. A02 did not find a specific NF-ID in this range that is a direct duplicate of the DEC-001 fix on review of the proposal list, but flags this as the specific cross-check A09 should perform first, since A09 is the one agent whose domain directly intersects DEC-001.
- **NF-038 / NF-098-112 overlap check**: `ScenarioAssumptionSet` (NF-038, A12) and any CRE-specific scenario-scoped valuation assumption among NF-098-112 (A10) should be checked against each other for overlap before both are built independently — flagged for A10/A12 coordination, not resolved here since it depends on which specific CRE fields A10 finalizes.

No row in this range is recommended for `not_applicable`, `merge_with_other_proposal` (beyond the one flagged above), or `defer_with_approval` by this review — the schema gaps A01 found are real and none appear speculative or out of scope for this program's stated aims.
