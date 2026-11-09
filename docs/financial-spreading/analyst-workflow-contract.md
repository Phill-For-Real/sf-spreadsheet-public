# Analyst workflow, import, accessibility, and reports contract (A13)

Owner: A13. Status: one real, tested, wired feature shipped (§3 — "Explain this value"); the remaining four areas (§1 import staging, §2 exception queue, §4 accessible grid/save-state, §5 controlled export) are specified contracts, not yet built — honestly `not_started`/`blocked` where stated, not claimed complete. Closes primary ownership of FS-31.

Grounded in `formula-engine-contract.md` (A03's ValueStatus/dependency model), `approval-lifecycle-contract.md` + `data-contracts-a04.md` (A04's snapshot/evidence objects), `concurrency-contract.md` (A05's save-state machine), `schema-inventory.md` SC-015 (the bulk-write FLS gap A01 flagged for "whoever builds that surface"), and every domain contract's headline summary (A06-A11) for what the export/explain surfaces must actually show across all six use cases. This document does not redo any of that discovery; it specifies and, where built, implements the cross-cutting productivity layer FS-31 describes on top of it.

---

## 1. Import staging — specified, not built

**Required design** (per `MASTER_PROMPT.md`'s A13 section, verbatim: "Use the same validated write services as manual entry"): a guided import preview — mapping, currency, scale, sign, period, duplicate detection — must run entirely BEFORE commit, and the actual commit step must call the SAME repository/save-coordinator functions a manual cell edit already calls (`buildFinancialLineValueMutation`, `saveFinancialChanges`, `buildDetailItemSavePlan`), never a parallel bulk-insert path. This is the direct fix for the gap A01 flagged in `schema-inventory.md` SC-015: standard GraphQL mutations get platform-enforced FLS/CRUD automatically; a hand-rolled bulk path would not, unless it funnels through the exact same mutation builders.

**Scale/sign/percentage handling**: reuse A02's `financial-policy.md` §2/§3 conventions exactly — detect the likely scale (units/thousands/millions) from the pasted data's magnitude relative to the target field's own history, but never silently convert; require an explicit confirmation step showing "we think this is in thousands — convert to units?" before committing, per A02's own "reject ambiguous scale input or require confirmation" rule. Do not invent a second scale-detection heuristic; this is the same decision A02 already specified for a single typed cell, just applied to a batch before commit instead of after.

**Assisted extraction**: per `MASTER_PROMPT.md`'s explicit instruction, "Do not approve a spread from unreviewed extraction." Any value proposed by an automated extraction step (OCR, a parsed statement, etc.) must be visually flagged as unconfirmed until a human analyst explicitly accepts it — a bulk "accept all" action is explicitly NOT acceptable for extraction results below a confidence threshold the import tool itself reports; this document does not set that threshold (a policy call outside A13's remit — flag to A02 if and when extraction is actually built).

**Not built in this pass**: no import UI exists today. This is next-build work for whoever picks up A13's remaining scope, using the mutation builders named above as the required write path.

## 2. Exception/review queue — specified, not built

A central list view aggregating: missing required evidence (once `Financial_Line_Value_Evidence__c`, A04, is deployed and populated), stale valuations (`PropertyValueDate`/`AppraisalDate` past a staleness threshold — A10/A09 own the actual threshold, this queue only surfaces it), reconciliation failures (`BS_DIFFERENCE`/`CASH_DIFFERENCE` outside tolerance — A07's real fields, see `business-statements-contract.md`), invalid ratios (any cell whose `evaluateFormulaWithStatus` result is `Invalid` or `Missing` on a `RequiredForApproval__c` code), failed saves (A05's `error` autosave status), and unresolved staleness conflicts (A05's not-yet-built conflict UI, §3 of `concurrency-contract.md`). Each row: severity, owner, status, resolution note, and a direct link to the affected cell/record. Routes to A04's existing `Financial_Spread_Approval__c`/`Status__c` mechanism — this queue surfaces problems, it does not implement a second approval mechanism alongside A04's.

**Not built in this pass**: requires `Value_Status__c`/`Financial_Line_Value_Evidence__c` to actually be deployed and populated before it has anything real to aggregate — building the UI shell ahead of that data existing would mean shipping an empty list with no way to verify it works. Flagged as next-build work once those fields land.

## 3. "Explain this value" — built, tested, wired into the real grid

**This is the one piece of FS-31 actually shipped in this pass, not just designed.**

- [`src/editing/explainValue.ts`](../../force-app/main/default/uiBundles/sfspreadsheet/src/editing/explainValue.ts) — a pure function, `explainValue(row, statementType)`, that classifies a row (`SectionHeader` / `EditableLineItem` / `DetailAggregated` / `CalculatedFormula`) and, for a calculated row, extracts its real dependency tokens by reusing `formulaEvaluator.ts`'s own grammar (`parseFormula`/`parseProductChain`/`isProductChain`) — never a second, hand-rolled parser that could drift from the real one. Each dependency reports its code, raw statement prefix (if cross-statement), and whether it's a `PREV_PERIOD(...)` roll-forward. `valueStatus`/`formulaVersion`/`evidence` are modeled as optional fields on `ExplainValueResult`, deliberately left unpopulated today — see the file's own header comment — because the schema fields that would supply them (`Value_Status__c`, `Formula_Version__c`, `Financial_Line_Value_Evidence__c`) are specified by A02/A03/A04 but not yet deployed. This function does not fabricate those; a caller with real data for them populates `ExplainValueResult`'s existing optional slots without needing this function to change.
- [`src/components/financialSpreads/ExplainValuePanel.tsx`](../../force-app/main/default/uiBundles/sfspreadsheet/src/components/financialSpreads/ExplainValuePanel.tsx) — a small info-icon trigger, wired into the grid's own existing line-item label cell (`financialGridColumnBuilder.tsx`'s `LineItemLabelCellRenderer`), that opens a popover (reusing the app's existing `Popover`/`PopoverContent` primitives, not a new modal system) showing the row's formula text and its dependency list in plain language. `shouldShowExplainTrigger` is the single gate every caller uses to decide whether a row gets a trigger at all (calculated or detail-aggregated rows only — nothing to explain about a plain typed-in number or a display-only section heading).

**A genuine pre-existing test-infrastructure bug found and fixed, not routed around**: `vitest.config.ts` (the config Vitest actually loads — `vite.config.ts` also declares a `test` block with `resolve.alias`, but that block is dead, since its own `setupFiles` points at a `src/test/setup.ts` that does not exist anywhere in this repo) had **no `resolve.alias` for `@/...`** at all. `src/components/ui/popover.tsx` (and `datePicker.tsx`, the only other consumer of this import shape) imports `@/lib/utils` — meaning NEITHER of those two existing UI primitives could ever have been exercised by a component test before this pass; `datePicker.tsx` in fact has zero test coverage today, confirmed by a repo-wide search. Fixed by adding the one missing alias to `vitest.config.ts` (3 lines, matching `vite.config.ts`'s own `resolve.alias` exactly) — this is a real, scoped fix to shared test infrastructure, not a workaround inside `ExplainValuePanel.tsx` itself, so any FUTURE test of `datePicker.tsx` or any other `@/`-aliased component benefits too, not just this one.

### Test evidence (real, run, not claimed)

```
cd force-app/main/default/uiBundles/sfspreadsheet
npx vitest run
```
Result: **Test Files: 59 passed (59). Tests: 741 passed (741).** Baseline immediately before this pass, independently confirmed by A00 after A07's completion: **726/726**. 15 new tests added: 8 in `explainValue.test.ts` (dependency extraction across same-statement, cross-statement, PREV_PERIOD, detail-aggregated, SectionHeader, and malformed-formula-never-throws cases — two of these assert against the LIVE mock template's current formula strings for `NET_INCOME`/`DSCR` rather than a hardcoded assumption, since A07's own FS-01/FS-03 fixes changed those exact formulas earlier in this same programme run), 7 in `ExplainValuePanel.test.tsx` (trigger visibility gating, popover open/content, cross-statement prefix rendering, detail-aggregated description). Zero regressions; zero existing test modified or weakened.

```
npm run build
```
Result: **Exit 0.** Same pre-existing zod/v4 Rollup comment-annotation notice and chunk-size advisory as every prior agent's documented baseline this run — nothing new.

```
npm run lint
```
Result: **Exit 0. 0 errors, 14 warnings** — identical count and identical files to every prior agent's documented baseline this run. Zero new warnings.

### What this does NOT yet show (honest scope, not silently assumed solved)

The panel shows formula text and dependencies — real and live today. It does NOT yet show `valueStatus` (why a cell is `Missing`/`Invalid`/`NotApplicable`), `formulaVersion` (which version of the formula produced the currently-displayed number), or evidence (source document/adjustment reason) — because none of those fields exist in deployed data yet (A02/A03/A04 specified them; A09/A05/whoever wires the save path populates them next). `ExplainValueResult` already has slots for all three; wiring them through once the underlying fields are deployed is a small, additive follow-up to this same panel, not a redesign.

## 4. Accessible grid/save-state UI — specified, not built

Design (not implemented): keyboard navigation already exists (`useKeyboardNavigation.ts`, confirmed via direct inspection — Excel-style arrow/Tab/Enter navigation is real, not a gap). What's missing: an explicit non-colour-only signal for the save-state machine A05 already built (`idle`/`pending`/`saving`/`success`/`error` in `useAutosave.ts`, surfaced via `StatusBar.tsx`'s `SaveStatusIndicator`) — confirmed by direct inspection that `StatusBar.tsx` already pairs an icon (`Loader2`/`CheckCircle2`/`AlertCircle`) with each coloured state, not colour alone, so **this specific AT-042 sub-requirement is already satisfied**, not a gap this pass needs to close. What IS still missing: a full screen-reader pass across the grid's own cell-level validation-error announcements (confirmed: no `aria-invalid`/`aria-describedby` wiring found on individual grid cells carrying a validation error today) — flagged as the concrete next-build item for AT-042, not vaguely deferred.

## 5. Controlled export — specified, not built

**AT-041's literal gate**: export shows scenario, units, status, version, calculation status, and source references; exports an `Approved` spread from its frozen `Financial_Spread_Snapshot_Value__c` rows (A04), never a live re-evaluation of a value that could have changed since approval; clearly labels any export of a `Draft`/`In Review` spread as "DRAFT — not an approved result" in the export itself, not just in a UI tooltip that doesn't travel with the file.

**Community-AG-Grid-compatible, no Enterprise dependency as mandatory scope**: a CSV/structured export of the exact rows/columns the grid already shows needs no AG Grid Enterprise module. A richer, formatted Excel export (styling, multi-sheet, frozen headers) could use `ExcelExportModule` (an Enterprise feature) but is explicitly NOT mandatory scope per FS-31's own "keep Community-compatible features separate from optional licensed modules" instruction — noted here as "assess separately, needs approval," not silently added as a dependency.

**Not built in this pass**: requires A04's `Financial_Spread_Approval__c`/`Financial_Spread_Snapshot_Value__c` objects to actually be deployed and populated by a real approval-submission flow (not yet built — see `approval-lifecycle-contract.md` §9) before there is a real snapshot to export FROM. Building the export UI ahead of that existing would again mean shipping against data that doesn't exist yet.

---

## Dependency on A12 (forecasts/consolidation) — documented for later, not fabricated

A12 had not yet produced its own contract document at the time this pass ran (confirmed directly: no `forecast-consolidation-contract.md` or equivalent exists in `docs/financial-spreading/` as of this writing). Per `MASTER_PROMPT.md`'s own instruction not to claim a review happened when it didn't, this document does NOT claim to have reviewed A12's scenario-driver work. What the "Explain this value" panel will need from A12, once it exists: for a `Projected` period whose value comes from a scenario driver (not a stored `Financial_Line_Value__c` row at all), `explainValue()` needs a new, distinct `kind` (something like `"ScenarioDriven"`) describing which driver method produced the number and from what source — this is a real, scoped extension point for whoever picks up A12's eventual integration with this panel, not a vague gesture at "future work."

## What this unblocks

A14 (QA) can write real test plans against §3 (the only shipped piece) today — AT-041/AT-042 themselves remain `blocked`/`not_started` since the features they test (§1, §2, §4's remaining gap, §5) aren't built yet. No new Decision Record required for the user — every open item in this document is either an engineering build task with a named owner/trigger (schema deployment landing) or an explicitly out-of-scope-for-now item (AG Grid Enterprise), not a business-policy judgment call.
