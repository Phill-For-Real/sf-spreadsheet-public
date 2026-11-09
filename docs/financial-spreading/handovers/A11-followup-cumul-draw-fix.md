# Agent handover

Agent ID: A11-followup (not A11 itself — this is a separate, later pass closing the one gap A11 explicitly disclosed and A14 independently confirmed; A11's original handover at `handovers/A11.md` is unchanged)

Commit or patch reference: uncommitted working-tree changes (not yet committed — awaiting A00/user review per programme discipline)

Date and environment: 2026-11-08. Local repository, no org deployment performed.

## Scope

Source IDs completed: FS-16 (the `CUMUL_DRAW` half only — FS-17's `RETAIN_HOLD`/reserve-separation work was already closed by A11 and is untouched here), AT-030 (now has a passing, dedicated test exercising its literal gate).

Source IDs still open: `RETAIN_HOLD`/`NET_DRAW`'s `AggregationMethod = DetailSum` re-tagging remains blocked on `Aggregation_Method__c` (A02's NF-005) being deployed — exactly as A11 left it, not touched by this pass. The live-grid wiring and data-fetch layer for `Construction_Draw_Item__c` (GraphQL query, repository method, UI for entering draw/payment records) remain unbuilt — see "What this does NOT yet do" below.

Primary and supporting owners consulted: A11 (`construction-drawdown-contract.md` §2 — implemented exactly the design already specified there, not a new design); A14 (`qa-test-report.md`/`handovers/A14.md` — the audit finding that triggered this fix, confirmed independently before starting: read `CRE_CUMUL_DRAW`'s deployed formula directly, confirmed it was still the old string); A06/A09 (followed their exact "pure calculation core, tested, not-yet-wired-to-live-grid" precedent — `lboDebtSchedule.ts`/`lboSponsorReturns.ts` — rather than inventing a different pattern).

## Changes

Code and metadata files:
- New: `force-app/main/default/uiBundles/sfspreadsheet/src/editing/constructionDrawdown.ts` — `calculateCumulativeDrawPaid` (the real fix) plus the `ConstructionDrawItem` type it operates on.
- New: `force-app/main/default/uiBundles/sfspreadsheet/src/tests/constructionDrawdown.test.ts` — 7 tests, including AT-030's literal scenario verbatim.
- Modified: `force-app/main/default/customMetadata/Financial_Line_Item.CRE_CUMUL_DRAW.md-meta.xml` — `Formula__c` changed from `"PREV_PERIOD(CUMUL_DRAW) + NET_DRAW"` to `xsi:nil="true"`.
- Modified: `force-app/main/default/uiBundles/sfspreadsheet/src/mocks/mockLineItemTemplates.ts` — `CUMUL_DRAW`'s mock entry's `formula` changed to `null` to match, with an explanatory comment on why `isDetailAggregated` was deliberately NOT also set.
- Modified: `src/tests/financialGridColumnBuilder.test.ts` — one existing test's description comment corrected (the test itself, and its hand-built fixture/assertion, are UNCHANGED — it was already testing the generic `PREV_PERIOD(CODE)` engine mechanism via its own synthetic row, not the live template, so it remains a valid, passing test of real behavior; only its comment's example reference was stale).
- Modified: `src/tests/explainValue.test.ts` — one existing test (which read `CUMUL_DRAW`'s formula from the now-changed live template) replaced with an equivalent synthetic-fixture test covering the same real `PREV_PERIOD` dependency-marking behavior, plus one new test asserting the live `CUMUL_DRAW` row's new no-formula shape directly.

API and schema changes: one `Financial_Line_Item__mdt` record's `Formula__c` changed (source only, not deployed) — no new field, no new object, no existing row's `Statement_Type__c`/`Code__c`/`Row_Type__c` changed.

Candidate-field mappings and dispositions: none — this pass closes application-code/metadata-value gaps A11 already dispositioned, it does not revisit any NF-*/FL-* disposition.

Mock and documentation changes: `mockLineItemTemplates.ts` kept in exact sync with the CMT change, per this programme's consistently-enforced 100% mock/metadata parity discipline (confirmed by A01 at the start, re-confirmed by A14 at the end, preserved here).

## Decisions and evidence

Verified current behaviour: read `Financial_Line_Item.CRE_CUMUL_DRAW.md-meta.xml` directly before starting (confirmed A14's finding — the old formula was genuinely still live); grepped the entire `src/` tree for `Construction_Draw_Item` and `isDetailAggregated` usage to confirm zero existing wiring before deciding the implementation's scope (a pure calculation core, not a live-grid change) — this was not assumed, it was checked.

Source conflicts resolved: none new.

Financial policy or contract evidence: implements `construction-drawdown-contract.md` §2's `CUMUL_DRAW` redefinition exactly as A11 specified it — no reinterpretation.

Assumptions that still need a decision: none new. This pass made one real engineering judgment call, not a business-policy one: whether to thread a new `Construction_Draw_Item__c`-reading parameter through `evaluateRowForPeriod` (and its 7 call sites) now, versus building a separate, not-yet-wired pure module matching A06/A09's precedent. Chose the latter — threading an unused parameter through shared, heavily-used infrastructure for a path nothing can currently exercise (no data-fetch layer exists) would add permanent complexity for zero present benefit, and directly contradicts this programme's own repeated "minimal, additive change to shared infrastructure" discipline. This is recorded here as a design rationale, not escalated as a Decision Record — it has no business-policy content, only an engineering trade-off with a clear, precedented answer.

## Tests

Command, commit, and environment: `cd force-app/main/default/uiBundles/sfspreadsheet && npx vitest run && npm run build && npm run lint`, run against the working tree with this fix applied, no other agent's work landing concurrently.

Source test IDs and field checks: AT-030, verified directly via `constructionDrawdown.test.ts`'s first test, which reproduces the acceptance gate's exact numbers (prior funded 100, current approved 50, current paid 0 → cumulative paid remains 100).

Expected results: full suite at or above 742 (the pre-fix baseline), zero regressions, zero lint errors, a clean build.

Actual results: `npx vitest run` → **752/752 passing, 60/60 files** (742 baseline + 10: 7 new in `constructionDrawdown.test.ts`, 1 new in `explainValue.test.ts`, 2 existing tests edited in place with no net count change). `npm run build` → exit 0, same pre-existing `node_modules/zod`-internal notices as every prior baseline in this programme. `npm run lint` → exit 0, 0 errors, 14 pre-existing warnings, zero new.

Evidence paths: this handover; `constructionDrawdown.test.ts` itself (readable, self-contained evidence).

Passed / failed / skipped / blocked counts: AT-030 — 1 verified (by this pass; final independent certification is still A14's role, not self-claimed here as `verified` in `implementation-trace.md`).

## Migration and recovery

Migration dependency and dry-run result: none run — no schema was deployed, so no migration applies. If/when `Construction_Draw_Item__c` is deployed, A11's own migration-ambiguity disclosure (historical `CUMUL_DRAW` values reflect the old approved-basis formula, with no way to derive real payment history from them) is unaffected and still fully applicable — this fix changes the GOING-FORWARD calculation, not any historical data.

Historical-version compatibility: no existing `Financial_Line_Value__c` row was modified — only one `Financial_Line_Item__mdt` template record's `Formula__c` changed, affecting future calculations of that code only (and, since nothing wires it to data yet, "future calculations" currently means "renders blank" until the data-fetch layer exists).

Rollback or forward-repair procedure: nothing deployed, so rollback today is discarding the uncommitted files. Once deployed: reverting `Formula__c` back to the old string is a one-line change (though this would reintroduce the confirmed defect).

## Next agent

Required input files and interfaces: `src/editing/constructionDrawdown.ts`'s header comment and its "What this does NOT yet do" footer — the concrete next steps (a GraphQL query + repository method for `Construction_Draw_Item__c`, following the `Financial_Detail_Item__c` precedent; a live-grid UI for entering draw/payment records; wiring `calculateCumulativeDrawPaid` into `financialGridColumnBuilder.tsx` once both exist) are named there precisely.

Remaining blockers and their owners: the data-fetch layer and live-grid wiring — no agent is currently assigned to build this; natural next owner is whoever picks up Construction application-code work, per A11's own original handover's framing. `RETAIN_HOLD`/`NET_DRAW`'s `AggregationMethod` re-tagging — blocked on A02's `Aggregation_Method__c` field deployment, unchanged by this pass.

Safe work that can continue: everything A11's original handover already cleared continues to apply unchanged (A12/A13/A14/A15 were never blocked by this specific gap in the first place — A14 flagged it as a disclosed, non-blocking finding, not a hard stop).

Release restrictions: no deployment, no permission assignment, no data migration without explicit user authority — consistent with every prior stage of this programme.
