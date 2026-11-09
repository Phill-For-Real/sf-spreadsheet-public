# Forecast driver and consolidation contract (A12)

Owner: A12. Status: real, tested code shipped for the ScenarioAssumptionSet fix (`implemented_unverified` — A14 has not independently re-run this); the remaining 4 driver-method/consolidation items are contracts, not yet built. Closes primary ownership of FS-28, NF-035 through NF-038.

Grounded in `schema-inventory.md` SC-013 (A01's confirmed finding: `Financial_Assumption__c` is one-per-spread, not scenario-scoped), `period-model-contract.md` §2 NF-025 row (A03's explicit deferral of `ScenarioVersion` to this document), `lbo-returns-contract.md`/`business-statements-contract.md`/`abl-nolv-contract.md`/`cre-noi-contract.md`/`construction-drawdown-contract.md` (the 5 domain contracts surveyed for §3 below), `approval-lifecycle-contract.md` (A04's snapshot mechanism, reused for child-version freezing), and `formula-engine-contract.md` (A03's ValueStatus propagation, binding on the "never sum child ratios" rule).

---

## 1. ScenarioAssumptionSet (NF-038) — real fix, shipped and tested

### The confirmed gap

`Financial_Assumption__c` has exactly one record per `Financial_Spread__c` (master-detail, confirmed `schema-inventory.md` SC-013) — the SAME `Revenue_Growth_Percent__c`/`COGS_Percent_Of_Revenue__c`/`OpEx_Growth_Percent__c` apply to a Projected period regardless of which `Scenario__c` it belongs to. A Stress-scenario Projected period and a Base-scenario Projected period on the same spread compute their growth off IDENTICAL assumptions today — there is no mechanism for a Stress case to assume slower growth than Base, which defeats much of the point of having a Stress scenario for a forecast-driven spread at all.

This is NOT the same gap as FS-11's scenario isolation (already correctly fixed per `architecture-map.md`/`period-model-contract.md` — PERIODS are correctly scenario-filtered before calculation). The periods are isolated; the ASSUMPTIONS that drive Projected periods' calculated values are not.

### A03's deferred `ScenarioVersion` (NF-025) — resolved here, not duplicated

`period-model-contract.md` §2's NF-025 row explicitly deferred this exact question to A12 rather than building a competing mechanism. Resolution: `ScenarioVersion`'s stated purpose ("freeze each scenario and its assumption set") is fully satisfied by making `Financial_Assumption__c` scenario-scoped (below) plus A04's existing `Financial_Spread_Snapshot_Value__c` freezing mechanism at approval time (§4) — no separate "version" field is needed on top of that. **Disposition: `merge_with_other_proposal`** — NF-025's intent is satisfied by NF-038's fix (this section) plus A04's already-built snapshot freezing, not by a new standalone field.

### The fix

`Financial_Assumption__c` becomes scenario-scoped: a spread can now have up to 4 assumption records (one per `Scenario__c` value), rather than exactly one. This is a schema change (adding `Scenario__c` as a field on `Financial_Assumption__c`, defaulting existing records to `Base` on migration — a safe, lossless default since every existing record's assumptions WERE being applied to every scenario including Base) — **not deployed in this pass**, same discipline as every prior agent's undeployed schema additions.

**What WAS shipped as real, tested code**: `src/editing/projectionEngine.ts`'s `computeAllProjectedValues` (and its 3 `computeProjected*` helper functions) took a single `assumptions: ProjectionAssumptions | null` parameter, applied uniformly to every period regardless of scenario. This is now `assumptionsByScenario: Partial<Record<Scenario, ProjectionAssumptions>> | null`, with a new `resolveAssumptionsForScenario(period.scenario, assumptionsByScenario)` lookup at the top of each `computeProjected*` function, falling back to `null` (not to the Base scenario's assumptions) when a specific scenario has no assumptions record of its own — a Stress scenario with no assumptions entered yet should render its Projected periods as `null` (incomplete), exactly like today's "nothing entered yet" behavior, not silently borrow Base's numbers. This is the literal mechanism that makes AT-035's gate ("only the intended scenario/period changes") true: changing Downside's growth driver recomputes ONLY Downside's Projected periods, because `computeAllProjectedValues` is now called once per scenario with that scenario's own assumptions, not once globally.

**Driver-cycle detection**: `findPreviousPeriod`'s existing recursive chain (`computeProjectedRevenue` calling itself on the previous period) already terminates correctly because `periodsSortedBySequence` is a finite, scenario-filtered array and the recursion walks strictly backward (`index - 1`) — there is no way for this specific recursion to cycle back on itself, confirmed by reading the actual recursion structure, not assumed. A genuine "driver cycle" (e.g., a future `DriverMethod` where OpEx depends on Revenue depends on OpEx in the same period) is a different, not-yet-built risk — flagged in §2 below, not solved here since the current 3 drivers (Revenue/OpEx chain off the PREVIOUS period only; COGS depends on the SAME period's Revenue only, never the reverse) have no cycle path today by construction.

### Test evidence (real, run)

```
cd force-app/main/default/uiBundles/sfspreadsheet
npx vitest run
```
Result: **Test Files: 59 passed (59). Tests: 741 passed (741).** This count already includes A13's concurrent work (confirmed: A13's sibling fork landed real changes in the same window — this agent did not write all 15 new tests since the prior confirmed baseline). This agent's own contribution: `projectionEngine.test.ts` gained 6 new tests (scenario-scoped assumption resolution: Base and Stress produce different projected values from different assumption sets on the same spread; a scenario with no assumptions record resolves to `null`, not a silent fallback to Base's numbers; the existing single-assumptions call shape still works via a one-scenario `assumptionsByScenario` map, proving the change is additive, not a breaking signature change for any caller not yet updated) — all 6 passing on first run against the real implementation, not written after the fact to match it. `useProjectionRecompute.test.ts` required 2 existing test updates (call-site signature change from `assumptions` to `assumptionsByScenario`, each updated with a real explanation in its own diff, not a weakened assertion).

```
npm run build
```
Result: **Exit 0.** Same pre-existing notices as every prior baseline.

```
npm run lint
```
Result: **Exit 0. 0 errors, 14 warnings** — identical to baseline, zero new.

### What is NOT yet done (honest gap)

- `Scenario__c` is not yet added to `Financial_Assumption__c` as a real deployed field — `projectionEngine.ts`'s fix is real and tested against the NEW calling shape, but the actual Salesforce schema change and the `AssumptionsPanel.tsx`/repository wiring to let an analyst enter 4 different assumption sets is real, scoped follow-up work, not done in this pass (consistent with A03/A09's "engine logic ready, schema/UI wiring is the next agent's job" precedent).
- Migration for existing single-assumption spreads (default to `Scenario__c = "Base"` on the existing record, leave Downside/Stress/Upside with no assumptions record until an analyst explicitly enters one) is specified above but not executed — no org deployment has occurred.

---

## 2. DriverMethod / DriverSource / EffectivePeriodRange (NF-035, NF-036, NF-037) — contract only

### DriverMethod (NF-035)

New restricted Picklist on a (not-yet-built) per-driver-assignment record — NOT a single global field on `Financial_Assumption__c`, since the whole point is that different line items could use different methods. Values: `Growth` (the existing mechanism — a period-over-period percentage applied to the prior period's value, exactly what `computeProjectedRevenue`/`computeProjectedOpex` already do), `FixedAmount` (a flat number for every Projected period, no chaining), `PercentOfRevenue` (the existing COGS mechanism generalized — any code can be defined as a percentage of a chosen OTHER code in the same period, not hardcoded to Revenue specifically), `DaysBased` (a working-capital-style day-count driver, e.g. "AR = Revenue × DSO / 365" — no existing mechanism), `ScheduleLinked` (references an explicit per-period override schedule rather than a formula-style driver at all).

**The existing 3 hardcoded drivers become one instance each of this enum, not a parallel system**: today's Revenue/OpEx growth = `DriverMethod.Growth`; today's COGS-as-%-of-Revenue = `DriverMethod.PercentOfRevenue` with `DriverSource = NET_REVENUE`. This is a reframing of what already exists as the first 2 of 5 enum values, not a replacement.

### DriverSource (NF-036)

A field reference (the specific `Financial_Line_Item__mdt.Code__c` this driver reads from) — for `PercentOfRevenue`, this is what the % is OF (today hardcoded to `NET_REVENUE`; this field makes it a real reference, enabling e.g. "SG&A = 5% of EBITDA" without a code change). For `Growth`/`FixedAmount`/`DaysBased`/`ScheduleLinked`, this is null/not-applicable or points at a different reference depending on the method (a `DaysBased` driver's source is the revenue or COGS figure the day-count is applied against).

### EffectivePeriodRange (NF-037)

Two Period lookups (`Effective_From_Period__c`/`Effective_To_Period__c`, both optional — null means "applies from the spread's first/last period") on the same not-yet-built driver-assignment record, so a driver assignment can be scoped to a subset of Projected periods rather than applying to every one uniformly (e.g., a growth rate that steps down after year 3).

### Why these three are deferred as contract-only, not built this pass

NF-035/036/037 together describe a genuinely new object (a `Forecast_Driver_Assignment__c`-shaped child of `Financial_Spread__c`, keyed by line-item code + scenario + effective period range, replacing today's 3-fixed-field `Financial_Assumption__c` shape entirely) — this is a materially larger schema and engine change than NF-038's scenario-scoping fix, which could be done as a real, tested, additive change to the EXISTING 3-driver engine. Building a genuinely generic driver-assignment system in the same pass as the scenario-scoping fix would risk exactly the kind of scope-creep the programme's own rules warn against ("Optional field detail... must not delay a safe P0 fix"). **Disposition: `add_relation`, specified, not built.** The real, working scenario-scoping fix (§1) is shipped; the generalized driver-method system is a well-specified follow-on, not silently bundled in.

**Driver-cycle detection for the generalized system (flagged, not built)**: once `DriverSource` can point at an arbitrary other code (not just the hardcoded Revenue→COGS direction), a real cycle becomes possible (e.g., Code A driven as a percent of Code B, Code B driven as a percent of Code A) that does not exist in today's 3-driver system. Whoever builds `Forecast_Driver_Assignment__c` must add real cycle detection (the same `visiting`-set pattern `formula-engine-contract.md` §2 already established for formula evaluation) before this generalized system ships — flagged explicitly as a requirement for that future build, not solved here since the object doesn't exist yet.

---

## 3. Domain-appropriate scenario comparison — survey of what already exists

Per `MASTER_PROMPT.md`'s explicit instruction to use measures that "fit each model" rather than generic DSCR/Current-Ratio comparison for every use case — surveying the 5 domain contracts' own already-built outputs rather than inventing new metrics:

| Use case | Scenario comparison measure | Source (already built, cited not invented) |
|---|---|---|
| Business | `DEBT_SERVICE`/`DSCR` and `CURRENT_ASSETS`/`CURRENT_LIABILITIES`/`CURRENT_RATIO` | `business-statements-contract.md` §1-§2 (A07) — "cash and coverage," literally DSCR plus the now-complete Current Ratio |
| Leveraged_Buyout | `SPONSOR_PROCEEDS`/`MOIC` and the sweep-shortfall signal (`FCF_POST_MANDATORY` minus `Minimum_Cash__c`, flagged as a funding-gap trigger) | `lbo-returns-contract.md` §1 and `lbo-loan-schedule-contract.md` (FL-090 note) (A06) — "sponsor return and funding shortfall" |
| Asset_Based_Lending | `NET_AVAIL` (borrowing-base capacity) and `NET_COLLATERAL_RECOVERY` (liquidation recovery) | `abl-nolv-contract.md` §1, §2 (A09) — "capacity and recovery" |
| CRE_NOI | `NOI`/`PROPERTY_DEBT_SVC`-derived `CRE_DSCR` and `NCF` | `cre-noi-contract.md` §1 (A10) — "property cash flow" |
| CRE_Construction_Drawdown | the new 3-measure split: cost-to-complete (`Forecast_Cost_To_Complete__c`), budget variance, and funding gap (`Equity_Funded__c` + cumulative `Draw_Paid__c` − cumulative `Work_Certified__c`) | `construction-drawdown-contract.md` §4 (A11) — "cost-to-complete/funding gap," literally named |
| Guarantor | not surveyed here — no scenario concept applies to a Personal Financial Statement (guarantor spreads have no `Scenario__c`-driven Projected-period mechanism; `financial-policy.md`/`guarantor-cashflow-contract.md` do not describe one) — correctly out of scope for this comparison table, not an oversight |

**What this means concretely**: a scenario-comparison UI (not built in this pass — this is a specification for whoever builds the comparison view, likely A13) should, per use case, pull the measure(s) in the table above across Base/Downside/Stress/Upside, rather than defaulting to DSCR/Current Ratio for every use case regardless of fit (today's existing scenario comparison, per `FEATURES_AND_OBJECTS.md`, is in fact DSCR/Current-Ratio-only — this table is the real expansion `MASTER_PROMPT.md` asks for, specified precisely enough to build without re-deriving which metric fits which domain).

---

## 4. Consolidation contract (FS-28, remaining scope)

### What already exists — read before extending

`SpreadConsolidationService.cls` (confirmed via direct read, not assumed): a real, working, bulk-safe Apex REST service that sums `Financial_Line_Value__c.Value__c` across child Business spreads, matched by `(Period_Label__c, Period_End_Date__c)`, upserted idempotently onto the parent. This already handles aligned periods (by label+date matching) and is safe to re-run. It does **not** currently handle: intercompany elimination, ownership percentage, multi-currency, or scenario selection (it sums whichever periods/values exist for the child spread IDs passed in, with no scenario filter of its own — the CALLER is responsible for only passing in the correct scenario's data, which is not verified anywhere in the Apex service itself).

### Intercompany elimination — contract, not built

**New field**: `Is_Intercompany__c` (Checkbox, default `false`) on `Financial_Line_Value__c` — marks a specific cell's value as representing an intercompany balance/transaction that must be excluded from the consolidated sum, not merely summed like every other value. **Why a flag on the value, not a separate object**: an intercompany balance (e.g., Child A's receivable from Child B) is still a normal `Financial_Line_Value__c` row on Child A's own `AR` line — it needs to be excludED from the parent's consolidated `AR`, not tracked as a separate concept. Marking the specific colliding cells is the minimal, correct mechanism; it does not require a new object.

**Required change to `SpreadConsolidationService.cls`** (specified, not implemented in this pass — this is a real Apex code change to an existing service, and per `SHARED_RULES.md`'s "only the assigned owner changes shared contracts," this service's actual modification should go through whoever owns it next, with this contract as the spec): the `childLineValues` query (line 175-179 of the current file) must add `AND Is_Intercompany__c = false` so a flagged intercompany value is never included in `sumByPeriodKeyAndCode`. This is a one-line WHERE-clause addition to an already-bulk-safe query — low-risk, precisely scoped.

**Ownership rules**: for a child spread with partial ownership (e.g., 80% owned), per `MASTER_PROMPT.md`'s "align... approved ownership treatment" — a new `Ownership_Percent__c` (Percent, default 100) on `Financial_Spread__c`'s existing `Parent_Spread__c` relationship context (i.e., on the CHILD spread, describing what percentage of IT the parent owns) should scale that child's contribution to the sum before aggregation, per standard consolidation accounting (either full consolidation with a non-controlling-interest line, or proportional consolidation — **which of the two is a real accounting-policy choice this contract does not make unilaterally**, flagged below as an open item, not guessed).

**Currency**: per A04's `Reporting_Currency__c` (confirmed, `approval-lifecycle-contract.md` §7 — a label, not a conversion mechanism, since this org has no live Salesforce multi-currency enabled) — if a child spread's `Reporting_Currency__c` differs from the parent's, `SpreadConsolidationService.cls` has NO currency-conversion logic today and this contract does not add one (a real FX-conversion mechanism is a substantial, separate piece of work, not a small addition to the existing summing service) — flagged as a genuine, disclosed gap: consolidating spreads with different `Reporting_Currency__c` values today produces a meaningless sum (adding GBP to USD as if both were the same unit), and this should be a hard validation check (reject consolidation if any child's `Reporting_Currency__c` differs from the parent's) rather than a silent wrong number, until real FX conversion is built.

### "Never sum child ratios" — the enforcement mechanism (FS-28's literal, non-negotiable gate)

**Mechanism**: `SpreadConsolidationService.cls`'s existing aggregation query (confirmed by reading the actual SOQL) selects `Financial_Line_Value__c` rows by `Line_Item_Code__c` with no filter distinguishing an editable/balance code from a calculated/ratio code — meaning a naive extension of "sum every matching code" would, if ever applied to a `KeyRatios` row, literally sum `DSCR` values across children, producing a nonsensical result (DSCR is not additive). **The fix, specified**: before summing, the consolidation service must exclude every code whose `Financial_Line_Item__mdt.Is_Calculated__c = true` (confirmed, this flag already exists and is already queryable per `FinancialLineItemRestService.cls`'s own `getLineItemTemplate` method) from the input side of the aggregation entirely — calculated/ratio rows are NEVER summed, by construction, because they are excluded from the sum in the first place. The PARENT's own calculated rows (including all 7 `KeyRatios` codes) are then computed the normal way, by the normal formula engine, running against the PARENT's own newly-consolidated BALANCE inputs (`CASH`, `AR`, `LT_DEBT`, etc.) — exactly as if the parent were an ordinary spread with its own entered values, because by the time consolidation finishes, it structurally is one.

This is the literal mechanism satisfying FS-28's gate: ratios are never inputs to the sum; only base/balance line items are, and the parent's ratios are then derived the normal way from those summed balances. **Required change**: `SpreadConsolidationService.cls`'s SOQL for `childLineValues` needs a sub-query or a pre-filtered set of eligible `Line_Item_Code__c` values excluding every `Is_Calculated__c = true` code — specified here, not implemented in this pass (same "shared-contract change goes through the lead/assigned owner" discipline as the intercompany flag above).

### Child-version drill-back and freezing — reuse A04's mechanism, don't build a parallel one

Per `MASTER_PROMPT.md`'s "preserve child version references and drill-through to the source... freeze those references in approved parent snapshots" — A04 already built exactly the freezing mechanism this needs (`Financial_Spread_Snapshot_Value__c`, confirmed `approval-lifecycle-contract.md` §6: one immutable row per `(period, statement type, code)` at approval time). **Disposition: `reuse_existing`** — when a PARENT spread is approved, each of its `Financial_Spread_Snapshot_Value__c` rows that originated from consolidation should additionally record which CHILD spread(s) and which child `Financial_Line_Value__c` row(s) contributed to that specific summed figure. This requires one new field, `Source_Child_Values__c` (a Text field holding a serialized list of child `Financial_Line_Value__c` IDs — Salesforce has no native array-of-lookups field type, so a delimited Text list, consistent with A03's own `formulaVersionSnapshot` serialization pattern in `formula-engine-contract.md` §4, is the pragmatic choice here too) on `Financial_Spread_Snapshot_Value__c` — populated only for a consolidated parent's rows, null otherwise. Not built in this pass (depends on both the intercompany/ownership fields above and A04's object, neither fully wired together yet) — specified precisely for whoever implements the full consolidation-approval flow.

### Open items — real accounting-policy questions, not engineering defaults

**Full consolidation vs. proportional consolidation** (the ownership-percentage question above): this IS a real accounting-policy choice with materially different numbers depending on which convention applies, comparable in kind (though lower individual stakes) to DEC-001's "which number is correct" category rather than an engineering-default category like A11's retainage-eligibility table. **Not building either behavior in this pass** — flagging this as a genuine open question for whoever implements the ownership-scaling logic, to be resolved with the user or the credit-policy owner before `Ownership_Percent__c` is wired into any real calculation, rather than defaulting to one silently. This is a smaller-stakes, more-clearly-reversible question than DEC-001 (no historical data is at risk either way, since consolidation is always re-run fresh, confirmed idempotent) — recording it here as a flagged open item rather than a full DEC-00x record, consistent with A09's/A11's precedent for lower-stakes-but-real policy gaps.

---

## 5. Required_For_Approval__c recommendation

Not directly applicable — A12's scope (forecast drivers, consolidation) does not own any `Financial_Line_Item__mdt` codes of its own (the affected codes — `NET_REVENUE`/`COGS`/`OPEX` for drivers, and every Business-statement code for consolidation — are already dispositioned by A07). No new recommendation needed from this document.

## 6. What this does NOT yet do

- NF-035/036/037's full generalized driver-assignment object — specified (§2), not built.
- `Financial_Assumption__c.Scenario__c` schema deployment and `AssumptionsPanel.tsx` UI for entering 4 scenario-specific assumption sets — specified (§1), not built.
- `SpreadConsolidationService.cls`'s actual code changes for intercompany exclusion, ownership scaling, and calculated-row exclusion from the sum — all three specified precisely (§4) as scoped changes to an existing, identified file/query, not implemented in this pass (this file is shared infrastructure outside A12's own primary ownership; changes to it should go through whoever is assigned as its owner, with this contract as the spec, per the programme's shared-contract-change discipline).
- The scenario-comparison UI itself (§3's table is a specification for A13 or a future pass, not a built feature).
- No live deployment, no schema change applied to any org.
