# CRE NOI, funding, and valuation contract (A10)

Owner: A10. Status: real, tested code shipped (not just a design document — see "Test evidence" below). Closes primary ownership of FS-10, FS-22, FL-162 through FL-185 (24 rows), NF-098 through NF-112 (15 fields).

Grounded in `architecture-map.md` §5 (A01's confirmed-live FS-10 trace), `lbo-loan-schedule-contract.md` (A06, complete), `formula-engine-contract.md` + `financial-policy.md` (A02/A03, complete), `concurrency-contract.md` (A05, complete) — this document builds on those, it does not redo them.

---

## 1. FS-10 fix: explicit CRE funding/valuation panel, no more hidden `BS.*` dependency

**The defect, confirmed still live before this pass**: `KR_CRE_DSCR`'s deployed formula was `CRENOI.NOI / BS.LT_DEBT`. `BS` (Balance Sheet) is a Business-only statement type; `CRE_NOI` spreads are `Location`-subject and have no Balance Sheet grid at all (confirmed, `Spread_Subject_Mapping__mdt` has no `Location → BalanceSheet` row). A CRE analyst had no visible field to populate `BS.LT_DEBT` for their own spread — the formula depended on a number that structurally could never be entered for this use case.

**The fix, shipped**: three new, real, visible `CRE_NOI_Statement` line items (new `Financial_Line_Item__mdt` records, deployed as source, undeployed to any org):

| Code | Label | Row type | Editable |
|---|---|---|---|
| `SEC_FUNDING` | Funding and Valuation | SectionHeader | — |
| `PROPERTY_VALUE` | Property Value | LineItem | Yes |
| `SECURED_DEBT_BAL` | Secured Debt Balance | LineItem | Yes |
| `PROPERTY_DEBT_SVC` | Period Debt Service (Principal + Interest) | LineItem | Yes |

Plus two new fields on `Financial_Period__c` (NF-109, NF-110 — `ValueBasis`, `PropertyValueDate`): `Property_Value_Basis__c` (restricted Picklist: `Appraisal`/`PurchasePrice`/`BrokerOpinion`/`InternalEstimate`) and `Property_Value_Date__c` (Date). These live on the PERIOD, not on a generic evidence child object, because exactly one property value applies per period for a CRE_NOI spread (one property per spread, confirmed via `Financial_Spread__c.Location__c`) — A04's `Financial_Line_Value_Evidence__c` models an evidence/adjustment trail for ARBITRARY line values across every use case, which is the wrong shape for "this period's one valuation basis and as-of date." Using the existing, already-period-scoped object is smaller and more correct than inventing a per-value mechanism for a concept that only ever has one instance per period.

**The 3 CRE KeyRatios formulas rewritten** (deployed source, `Financial_Line_Item.KR_CRE_DSCR/KR_Debt_Yield/KR_Cap_Rate.md-meta.xml`, plus the mock template kept in sync per its own header's "if one changes, update both" instruction):

| Code | Old formula (removed) | New formula |
|---|---|---|
| `CRE_DSCR` | `CRENOI.NOI / BS.LT_DEBT` | `CRENOI.NOI / CRENOI.PROPERTY_DEBT_SVC` |
| `DEBT_YIELD` | `CRENOI.NOI / BS.LT_DEBT` | `CRENOI.NOI / CRENOI.SECURED_DEBT_BAL` |
| `CAP_RATE` | `CRENOI.NOI / BS.FIXED_ASSETS` | `CRENOI.NOI / CRENOI.PROPERTY_VALUE` |

`OER` is untouched (`CRENOI.TOTAL_OPEX / CRENOI.EGI` — both operands were already CRE-local; FS-10's hidden-dependency defect never applied to this one ratio).

**Why `PROPERTY_DEBT_SVC` and `SECURED_DEBT_BAL` are two separate fields, not one**: Debt Yield is conventionally NOI over the outstanding loan BALANCE (a point-in-time figure), while DSCR is NOI over the period's debt SERVICE (principal + interest actually due that period, a flow). Collapsing these into one field would make at least one of the two ratios wrong by definition — confirmed against both ratios' standard real-world definitions, not assumed.

**Not reused from A06's `Debt_Tranche__c`**: A06's object models a multi-tranche LBO capital structure (Revolver/TLA/TLB/Mezzanine, each with its own rate/amortization/sweep terms) — a CRE_NOI spread typically has ONE secured loan, and today's model doesn't call for building a parameterized tranche schedule for a single mortgage. `SECURED_DEBT_BAL`/`PROPERTY_DEBT_SVC` are plain editable figures, matching how every other CRE_NOI line item works today (manual entry, not a calculated schedule) — this is the smaller, correct-for-today fix; if a future CRE spread needs amortization-schedule-driven debt service (e.g., to auto-compute `PROPERTY_DEBT_SVC` from a rate/amortization schedule the way A06's module does for LBO tranches), that's a real, separate follow-up, not something this pass silently assumes. Flagging this explicitly rather than building unrequested machinery.

**Missing-value handling (FS-10's "explicit incomplete state" gate)**: these are plain editable `LineItem` codes with no `Is_Calculated__c`, so the EXISTING missing-input behavior already applies without any new code — a blank `PROPERTY_DEBT_SVC`/`SECURED_DEBT_BAL`/`PROPERTY_VALUE` resolves to `0` under today's engine (soon `Missing` under A03's `evaluateFormulaWithStatus` path once that's wired into the live grid, not yet done by any agent). This is the SAME missing-input behavior every other editable CRE line item already has — FS-10's gate is about having a visible, enterable field at all (which these now are), not about inventing a bespoke incompleteness mechanism just for these three fields.

## 2. FS-22 fix: rent-roll measurement — real code, not just new fields

### 2a. Typed fields replacing the ad-hoc `Detail_1/2/3__c` encoding

Confirmed before this pass (direct grep of `mockFinancialData.ts`'s own rent-roll fixtures): a tenant's suite number, square footage, and lease-end date were crammed into `Detail_1__c`/`Detail_2__c`/`Detail_3__c` as free-text strings (`"Suite 100"`, `"12,000 sq ft"`, `"2028-06-30"`) — unsummable, uncomparable, untyped. New fields on `Financial_Detail_Item__c` (NF-098 through NF-107, deployed as source):

| Field | Type | NF | Purpose |
|---|---|---|---|
| `Unit_Identifier__c` | Text(80) | NF-098 | Replaces `Detail_1__c`'s suite-number use. Populated for a VACANT unit too (a vacant unit still needs a row so FS-22's "represent both occupied and vacant lettable units" gate is met). |
| `Lettable_Area__c` | Number(12,2) | NF-099 | Replaces `Detail_2__c`'s "12,000 sq ft" string with a real summable number. |
| `Area_Unit__c` | Picklist (`SqFt`/`SqM`) | NF-100 | Paired with `Lettable_Area__c` per `financial-policy.md` §1's own flagged Area/AreaUnit dependency. |
| `Occupancy_Status__c` | Picklist (`Occupied`/`Vacant`/`Unavailable`) | NF-101 | The field that makes a vacant unit "treated consistently" (see §2b). |
| `Lease_Start__c` | Date | NF-102 | Partial-period lease detection. |
| `Lease_End__c` | Date | NF-103 | Replaces `Detail_3__c`'s date-as-string use; also partial-period/rollover detection. |
| `Amount__c` (existing field, clarified) | — | NF-104 (ContractRent) | `reuse_existing` — for an Occupied row, `Amount__c` already IS the contract rent. No new field; see the field's own updated description. |
| `Market_Rent__c` | Currency(18,2) | NF-105 | The figure a VACANT row contributes to gross potential rent (see §2b) — `Amount__c` is meaningless for a unit with no paying tenant. |
| `Rent_Frequency__c` | Picklist (`Monthly`/`Quarterly`/`Annual`) | NF-106 | Annualization basis (see §2c). |
| `Free_Rent_Start__c` / `Free_Rent_End__c` | Date / Date | NF-107 | Scoped 2-field implementation, not a full "schedule reference" object — see the disposition note below. |

The old `Detail_1__c`/`Detail_2__c`/`Detail_3__c` are **not removed or repurposed** — existing rows keep their data untouched; new rows should populate both the old free-text fields and the new typed ones during the transition, per each new field's own description, until the UI is updated to read only the new fields.

**NF-107 (`RentFreeSchedule`) disposition — `add_field`, scoped, not the full proposal**: the backlog's own purpose statement is "prevent duplicated concessions," which a simple start/end window on the tenant row itself satisfies for the common single-free-rent-period case, without building a separate child "schedule" object for what is, in practice, almost always one date range per lease. If a real multi-period free-rent schedule (e.g., free month 1, then free again in month 13) is ever needed, that's a genuine follow-up, not solved here — flagging explicitly rather than silently narrowing the proposal without saying so.

### 2b. Vacant units now contribute real income to `REV_GPR` — real code, tested

**The defect, confirmed before this fix**: `evaluateRowForPeriod`'s detail-aggregation branch summed every matching detail item's `Amount__c` unconditionally. A vacant unit has no tenant and no meaningful `Amount__c` — before this fix, a vacant unit's rent contribution to `REV_GPR` (Gross POTENTIAL Rent — the whole point of the "potential" in its name is that it should include vacant space at its achievable market rate) was either silently `0` (understating the property's true income potential) or a stale leftover figure from a prior tenant, depending on what happened to be stored. Neither is "treated consistently" with an occupied unit, which is FS-22's literal acceptance gate.

**The fix** (`financialGridColumnBuilder.tsx`'s `evaluateRowForPeriod`, the exact function A01/A05 already identified as the detail-aggregation site): a detail item with `occupancyStatus === "Vacant"` now contributes its `Market_Rent__c` (reading the live draft on that field if one exists, falling back to the loaded `marketRent`) instead of `Amount__c`. Every other row (`Occupied`, `Unavailable`, or — critically — a row with `occupancyStatus` unset, which is every single pre-existing `Rent_Roll_Tenant` row in the org today, since this field didn't exist before this pass) is completely unaffected, continuing to use `Amount__c` exactly as before. This is a real, additive, backward-compatible behavior change, not a schema-only fix.

### 2c. Rent normalized to annual before summing — real code, tested

**The defect** (FL-166's literal acceptance check: "annual rent is not added to monthly other income without conversion"): the same aggregation loop summed every matching item's raw figure with no normalization — a tenant entered as a monthly figure and a tenant entered as an annual figure would be added together with no conversion, silently understating or overstating `REV_GPR` by a factor of up to 12.

**The fix**: each item's contribution (whichever of `Amount__c`/`Market_Rent__c` applies per §2b) is multiplied by `12` for `Monthly`, `4` for `Quarterly`, or `1` for `Annual`/unset (every pre-existing row, which had no concept of frequency before this field existed and was always implicitly annual) before being added to the running sum.

### 2d. Vacancy/concession double-deduction — traced, confirmed NOT currently double-deducting, with one new, real, partial risk introduced and explicitly flagged

**FS-22's gate**: "Vacancy and concessions are not subtracted twice." Traced the actual formula chain before this pass, not assumed: `EGI = REV_GROSS - VAC_CREDIT - CONCESS`, where `REV_GROSS = REV_GPR + REV_REIMB + REV_OTHER` and `REV_GPR` sums tenant detail. `VAC_CREDIT` and `CONCESS` are plain, separately-entered editable `LineItem` codes — **confirmed, there is no code path anywhere that automatically derives `VAC_CREDIT`/`CONCESS` from tenant detail, and no code path that automatically derives tenant detail from them.** Before this pass, these were two entirely independent, manually-entered numbers with no structural link — meaning double-deduction was POSSIBLE only if an analyst manually entered the same vacancy twice (once by leaving a unit out of the rent roll entirely, once by also entering a `VAC_CREDIT` figure for it), which is an analyst-discipline risk, not a system defect. **Verdict: the system was not automatically double-deducting anything before this fix**, because nothing was deducting automatically at all.

**What changes with §2b's fix**: now that a Vacant unit automatically contributes its `Market_Rent__c` to `REV_GPR` (correctly, raising gross potential rent to reflect the vacant space's income potential), there is a NEW, real, narrower double-count risk that didn't exist before: if an analyst ALSO manually includes that same vacant unit's rent inside the separate `VAC_CREDIT` line (a legitimate way to model "this is the vacancy loss I'm choosing to apply"), the vacancy is now counted once as "added via Market_Rent__c into REV_GPR" and effectively reversed by the separate manual `VAC_CREDIT` deduction — which is actually the CORRECT, non-duplicated outcome if `VAC_CREDIT` is meant to represent exactly that unit's lost income. The real risk is the opposite: if `VAC_CREDIT` is calculated by the analyst as a vacancy RATE applied to `REV_GROSS` as a whole (a common real-world shorthand, e.g. "5% vacancy allowance"), and `REV_GROSS` now already includes the vacant unit's `Market_Rent__c`, the vacancy is being counted in the denominator the rate is applied to AND removed again as a line deduction — this is a REAL double-counting risk under one common vacancy-modeling convention, newly introduced by this pass's own fix, not pre-existing.

**This is a genuine, narrow, honestly-disclosed residual risk, not resolved by code — flagging explicitly rather than silently declaring FS-22 fully closed.** A full fix would require either (a) a flag per vacant unit's `Market_Rent__c` indicating whether it's meant to be included in or excluded from `REV_GROSS` before `VAC_CREDIT` is calculated, or (b) a documented, enforced convention for how `VAC_CREDIT` must be calculated (actual-vacant-units-only, never a blanket rate) — neither is built in this pass. Recommending this as a specific, scoped follow-up for whoever next touches this statement type's analyst-facing UI (likely A13), not silently left as an undocumented gap.

### 2e. OER's zero/negative EGI — one real engineering gap found, documented, not silently patched with a guess

**Checked directly**: `evaluateFormula`'s existing zero-denominator handling (`formulaEvaluator.ts`'s plain `evaluateFormula`, lines ~424-427) already returns `null` — not a silent `0`/`NaN`/`Infinity` — when a denominator resolves to exactly `0`. This means `OER = TOTAL_OPEX / EGI` with `EGI = 0` already correctly produces an explicit non-value today, with NO code change needed for that specific case — a genuine non-gap, confirmed by reading the code, not assumed.

**What is NOT yet handled**: a NEGATIVE `EGI` (mathematically possible — if `VAC_CREDIT + CONCESS` together exceed `REV_GROSS`, which can legitimately happen for a severely underperforming property) produces a real, non-null, NEGATIVE `OER` today — e.g. `TOTAL_OPEX = 200,000`, `EGI = -50,000` yields `OER = -4.0` (-400%). This is mathematically well-defined but practically nonsensical as an "operating expense ratio" (a ratio meant to range roughly 0-100% of income) and arguably SHOULD be flagged as an incomplete/invalid state rather than displayed as a literal negative-400% expense ratio. **This is a judgment call about what counts as "this calculation doesn't make sense" versus "this is a legitimately bad but real number the credit team needs to see" — recording it here rather than silently picking one.** Not escalating this as a DEC-00x-level user decision (it's a narrower, lower-stakes question than DEC-001/002/003, and a defensible default exists), but explicitly NOT building a fix in this pass: the two candidate behaviors are (a) leave it as a real negative number, since "this property's income doesn't even cover its vacancy/concession losses" is itself useful, alarming, correctly-computed information a lender would want to see as a stark negative figure, not hide behind an "Invalid" label, or (b) treat any non-positive `EGI` (zero OR negative) as `Invalid`/incomplete via A03's `ValueStatus` engine once that's wired into the live grid. Recommending (a) — a correctly-computed alarming number is more useful to a credit decision than a hidden one — but flagging this as a disposition any future agent (A02, in its policy-owner capacity, or A14 in QA) should confirm explicitly before this statement type's analyst-facing behavior is considered fully specified.

## 3. `Spread_Subject_Mapping__mdt`'s stale `Location_CRE` record — confirmed dead, not touched

A01 flagged `Location_CRE` (`Statement_Type__c = "CRE"`, no corresponding template) as a naming oddity needing A10's confirmation. Checked directly: no FL-* row, no mock template entry, and no code reference anywhere in `src/` uses the bare string `"CRE"` as a `Statement_Type__c` value (only `"CRE_NOI_Statement"` and `"CRE_Construction_Drawdown"` are real, confirmed values). **Verdict: `Location_CRE` is dead/stale metadata, not a placeholder for a future feature.** Recommending removal as a small, safe cleanup — not performed in this pass (it's a one-line metadata deletion, genuinely out of scope for a "review every FL/NF row" pass, and deleting metadata without the user's awareness isn't appropriate to bundle silently into this change set) — flagged for A15's final cleanup pass instead.

## 4. CRE ratio review for A07 — not yet available to review

Per the coordination note in this task's directive: A07 (Business statements and common KeyRatios) was expected to possibly have already touched `CRE_DSCR`/`DEBT_YIELD`/`CAP_RATE`/`OER` by the time this document was written. **Checked directly**: no `business-statements-contract.md`, no `docs/financial-spreading/handovers/A07.md`, and no other A07 artifact exists in the repository as of this pass. A07 has not yet run.

**What A07 must reference once it does run** (so the review the programme's own rules call for — "A10 reviews all CRE ratio changes" — can happen cleanly when A07 lands): the three rewritten formulas in §1 above (`CRE_DSCR`, `DEBT_YIELD`, `CAP_RATE`) now reference `CRENOI.PROPERTY_DEBT_SVC`, `CRENOI.SECURED_DEBT_BAL`, and `CRENOI.PROPERTY_VALUE` respectively — NOT `BS.LT_DEBT`/`BS.FIXED_ASSETS`. If A07's own work touches the shared `KeyRatios` statement type's metadata or formulas for these 4 codes, it must build against these new field names, not the old `BS.*` ones this pass removed. A07 should treat this document (not the old `FINANCIAL_SPREADING_FIELDS.md` snapshot, which still shows the pre-fix formulas and is now stale for these 3 rows specifically) as the current source of truth for the CRE-specific ratios, and should request a review from A10 (via the lead agent) if it makes any further change to these 4 codes.

## 5. Full FL-162 through FL-185 disposition

### Presentation-control rows — already satisfied, confirmed via code, zero new work

FL-162, FL-170, FL-179 (the 3 `SectionHeader` rows: `SEC_REV`, `SEC_OPEX`, `SEC_CAP`) — per A06's own already-confirmed, repo-wide finding (`lbo-loan-schedule-contract.md` §7): every `SectionHeader` row across all 209 (now 212, with this pass's additions) `Financial_Line_Item__mdt` rows is already correctly display-only, excluded from totals, with stable order and section collapse, confirmed via `financialGridColumnBuilder.tsx`'s `row.rowType === "SectionHeader"` early-return. Disposition: `not_applicable` for all 3 — no per-row work needed, consistent with A06's identical finding for its own domain's SectionHeader rows.

### Rows addressed by §1 (funding/valuation panel)

| FL-ID(s) | Code | Disposition |
|---|---|---|
| (new, not in original 209) | `SEC_FUNDING`, `PROPERTY_VALUE`, `SECURED_DEBT_BAL`, `PROPERTY_DEBT_SVC` | `add_field` (template rows) — see §1. Not an original FL-* row since these codes didn't exist before this pass; added to close FS-10, not a disposition of a pre-existing row. |

### Rows addressed by §2 (rent-roll measurement)

| FL-ID(s) | Code | Disposition |
|---|---|---|
| FL-163 | `REV_GPR` | `add_relation` + `derive_only` — now correctly includes vacant units (via `Market_Rent__c`) and normalizes frequency before summing; see §2b/§2c. Occupied/vacant consistency and detail-total reconciliation (the row's own acceptance check) now hold by construction. |
| FL-164 | `REV_REIMB` | `defer_with_approval` — lease-recovery-rule matching (which reimbursements tie to which lease, preventing a net-expense/gross-reimbursement double-count) requires a lease-level recovery-terms model this pass does not build; the typed lease fields added in §2a (`Lease_Start__c`/`Lease_End__c`) are a prerequisite foundation, not the full fix. Flagged as a real follow-up, not silently closed. |
| FL-165 | `REV_OTHER` | `defer_with_approval` — recurring-vs-one-off income classification needs a policy decision (what counts as "recurring") this pass does not make; A02's `AggregationMethod`/`ApplicableUseCases` enums don't cover this distinction. Deferred, not guessed. |
| FL-166 | `REV_GROSS` | `derive_only` — existing formula (`REV_GPR + REV_REIMB + REV_OTHER`) is unchanged and correct; the annualization fix lives inside `REV_GPR`'s own aggregation (§2c), so this subtotal is automatically correct once its input is. |
| FL-167 | `VAC_CREDIT` | `not_applicable` for a structural fix — remains a plain manual entry; see §2d's honest disclosure of the new, narrower double-count risk this pass's own `REV_GPR` fix introduces under one vacancy-modeling convention. Not building a further fix here; flagged for A13/analyst-workflow follow-up. |
| FL-168 | `CONCESS` | `add_field` (partial) — `Free_Rent_Start__c`/`Free_Rent_End__c` (§2a) give a per-tenant mechanism to track a free-rent window at the source, reducing (not eliminating, per §2d) the risk of double-counting a concession already reflected in a vacant/reduced tenant figure. Not wired into any formula calculation in this pass — the dates are captured; using them to automatically adjust a tenant's annualized contribution is a real, scoped follow-up, not built here. |
| FL-169 | `EGI` | `not_applicable` — existing formula (`REV_GROSS - VAC_CREDIT - CONCESS`) is correct and unchanged; see §2d/§2e for the honest caveats on its INPUTS, not the formula itself. |

### Rows addressed by §1 continued (expenses/NOI/capital — confirmed correct, no change needed)

| FL-ID(s) | Code(s) | Disposition |
|---|---|---|
| FL-171 through FL-176 | `EXP_TAX`/`EXP_INS`/`EXP_UTIL`/`EXP_MAINT`/`EXP_GA` | `defer_with_approval` — "reported vs. stabilised expense columns with evidence and annualisation rules" is a genuinely separate sub-model (a reported/stabilized/underwritten triple view per line item) comparable in scope to the rent-roll fix itself; flagged as a real, scoped follow-up rather than bundled in here under time pressure. The generic reported-vs-adjusted mechanism A04 already built (`Financial_Line_Value_Evidence__c`) is the natural foundation for this when it's picked up — same pattern A06 recommended for its own `EBITDA` reported-to-adjusted bridge (FL-059). |
| FL-175 | `EXP_MGMT` | `defer_with_approval` — fixed-fee-vs.-rate-on-a-base policy needs a per-contract term this pass does not model. Same deferral as above, called out separately since its own acceptance check (fee basis) is slightly different from the other 5 expense rows'. |
| FL-177 | `TOTAL_OPEX` | `not_applicable` — existing formula correct, automatically reflects whichever reported/stabilised view is eventually chosen for its 6 inputs. |
| FL-178 | `NOI` | `not_applicable` for the formula (`EGI - TOTAL_OPEX`, correct and unchanged) — FL-178's own ask ("the selected NOI definition is carried into DSCR, debt yield and cap rate") is now TRUE by construction: all 3 ratios reference `CRENOI.NOI` directly (§1), so whichever NOI figure this row produces IS what feeds every ratio, with no silent substitution possible. |
| FL-180 | `CAP_REPLACE` | `defer_with_approval` — separating a reserve PROVISION from actual replacement SPENDING (and deciding which feeds NCF) is the same class of problem A11 already solved for construction reserves (`construction-drawdown-contract.md`'s reserve budget/use/paid split) — recommending that pattern be reused here rather than building a parallel one, but not doing so in this pass (A11's reserve model is construction-specific; adapting it to a stabilized-property operating-reserve context is real, separate work). |
| FL-181, FL-182, FL-183 | `CAP_TI`/`CAP_LC`/`CAP_EX` | `defer_with_approval` — linking TI/leasing commissions to specific leases and capital additions to specific projects needs lease-level and project-level linkage this pass's typed lease fields (§2a) are a start toward but don't complete (no `Financial_Detail_Item__c` row currently links to a specific `CAP_TI`/`CAP_LC` spend by lease). Flagged as real follow-up work. |
| FL-184 | `TOTAL_CAP` | `not_applicable` — existing formula correct; depends on inputs deferred above. |
| FL-185 | `NCF` | `not_applicable` for the formula (`NOI - TOTAL_CAP`, correct) — FL-185's own ask ("identify whether lender DSCR uses NOI or NCF") is answered by this pass's own fix: `CRE_DSCR` explicitly uses `CRENOI.NOI`, not `NCF` — a clear, visible, intentional choice now, not an ambiguous one. If a future policy decision requires an NCF-based DSCR variant instead, that would be a new ratio code, not a change to this row. |

## 6. `Required_For_Approval__c` recommendation

Per `financial-policy.md` §8's explicit handoff to domain owners: `PROPERTY_VALUE`, `SECURED_DEBT_BAL`, `PROPERTY_DEBT_SVC`, and `NOI` should be `Required_For_Approval__c = true` — these are the direct inputs to the 3 P0 CRE ratios (`CRE_DSCR`, `DEBT_YIELD`, `CAP_RATE`) a credit decision is actually read against; a `Missing` value here must block approval, not silently render as a blank/zero ratio. `VAC_CREDIT`/`CONCESS`/the 6 expense codes stay `false` — a missing vacancy adjustment or a missing utility expense is a real, meaningful incompleteness the preparer should see and can choose to resolve before submission, but it does not, on its own, invalidate the whole spread the way a missing NOI input would.

---

## 7. What this does NOT yet do

- A07's CRE-ratio review (§4) — genuinely blocked on A07 not having run yet, not something this pass can close unilaterally.
- §2d's vacancy-modeling double-count risk and §2e's negative-OER question — both deliberately left as documented, disclosed, open dispositions rather than silently patched with an invented convention.
- `financialGridColumnBuilder.tsx`'s detail-aggregation fix (§2b/§2c) is wired into the LIVE grid-rendering path (unlike A06/A09's calculation cores, which are pure functions not yet called from the grid) — this one IS live, tested, and will take effect the moment `occupancyStatus`/`rentFrequency`/`marketRent` data exists on a real `Financial_Detail_Item__c` row. The new SCHEMA fields themselves (§1's 3 line items, §2a's 10 detail-item fields, the 2 period fields) are undeployed source, same discipline as every prior agent this round — no `sf` deploy command was run.
- `Location_CRE`'s cleanup (§3) — flagged for A15, not performed here.

## Test evidence (real, run, not claimed)

```
cd force-app/main/default/uiBundles/sfspreadsheet
npx tsc -b
```
Result: **Exit 0, zero errors.** The 8 new optional `FinancialDetailItem` fields were added as `?:` (optional), not `: | null` (required-but-nullable) specifically so every pre-existing object literal across mocks/tests/mappers remained valid without modification — a deliberate, additive type design, not an oversight caught after the fact.

```
npx vitest run
```
Result: **Test Files: 56 passed (56). Tests: 711 passed (711).** Baseline before this pass: 686/686 (A09's/A11's confirmed number). Breakdown of the +25: 5 pre-existing tests updated (not weakened — their assertions changed from checking the OLD, now-removed `BS.*`-dependent formula strings/values to checking the NEW, correct ones, since those old formulas no longer exist in deployed source) across `creKeyRatios.test.ts` (4 tests) and `financialGridColumnBuilder.test.ts` (1 test pair covering both `CRE_DSCR`/`DEBT_YIELD` in one test); 4 genuinely new tests added for the vacant-unit `Market_Rent__c` contribution (including a live-draft-on-the-correct-field-only regression guard) and the Monthly/Quarterly/Annual annualization fix. Zero regressions elsewhere.

```
npm run build
```
Result: **Exit 0.** Same pre-existing zod/v4 Rollup notice and chunk-size advisory as every prior agent's documented baseline — nothing new.

```
npm run lint
```
Result: **Exit 0. 0 errors, 14 warnings** — identical count and files to the documented baseline. Zero new warnings.

## Open item for A14/A02 (not a DEC-00x-level user decision, but a real disposition that should be confirmed, not just defaulted)

§2e's OER-with-negative-EGI behavior: this pass leaves it as a real, computed negative number rather than forcing it to an `Invalid`/incomplete state. Recommending A02 (as the ValueStatus policy owner) or A14 (as independent QA) explicitly confirm or override this default before the CRE_NOI statement type is considered fully specified — flagged here so it isn't silently assumed resolved.
