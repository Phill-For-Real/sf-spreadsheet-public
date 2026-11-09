# Baseline results (A01 — code-architecture half)

All commands below were actually run in this session, from `force-app/main/default/uiBundles/sfspreadsheet/`, against the working tree at commit `1938892fc06f9647a2a53be74420dd61eba5772f` (branch `main`). No application file was edited to produce these results.

## Build

```
npm run build
```
→ `tsc -b && vite build`. **Exit 0.** 2114 modules transformed, `dist/index.html` + CSS + JS bundle emitted. Two non-fatal notices, both pointing INTO `node_modules/zod` (not app code): a Rollup "cannot interpret comment annotation" notice on two `zod/v4` source comments, and a chunk-size-limit advisory (`index-*.js` is 2,014.83 kB / 566.14 kB gzipped, over the default 500kB warning threshold — a pre-existing characteristic of this single-bundle app, not something this pass touched or diagnosed further).

## Lint

```
npm run lint
```
→ `eslint .`. **Exit 0. 0 errors, 14 warnings.** All 14 warnings are `react-hooks/exhaustive-deps` or `react-hooks/set-state-in-effect` in features outside Financial Spreading (`LeadQualificationReviewPage.tsx`, `PipelineHygieneInspectorPage.tsx`, `SupportQueueLoadBalancerPage.tsx`) plus one `react-hooks/set-state-in-effect` inside `FinancialStatementWorkbench.tsx:471` (pre-existing, not introduced by this pass — this pass made no edits). None are errors; this is a clean baseline to build on top of.

## Unit / component tests

```
npx vitest run
```
→ **Exit 0. Test Files: 52 passed (52). Tests: 600 passed (600).** Duration 29.61s.

**This supersedes the "598 tests" figure quoted in both `README.md` (root) and `update/financial-spreading-agent-pack/sources/README(4).md`/the pack's own SHARED_RULES.md/MASTER_PROMPT.md language ("The reported 598 tests are historical source information, not a current test result").** The actual current count, freshly executed, is **600**, not 598 — a 2-test increase since whichever commit that README figure was last written against (consistent with two bug-fix tests this repository's own recent commit history added — not independently re-traced to a specific commit in this pass, since that was not this fork's assignment). FS-29's own instruction to not treat the README figure as current is hereby satisfied: 600 is the real, current, freshly-run number.

## Playwright e2e (FS-29)

`e2e/` exists with exactly 2 spec files (`find e2e -iname "*.spec.ts" | wc -l` → 2). `playwright.config.ts` serves the **built** `dist/` via `npx serve` on port 5175 (not `vite preview`, per an inline comment: "Serve built dist/ with static server so e2e works in CI without SF org"). **Not run in this pass** — running Playwright itself (installing/launching a real browser) was out of scope for this fork's directive (no Apex REST/GraphQL live-org browser test was to be attempted) and was not attempted. This is a "not run: out of scope for this pass," not a claim that it would fail or can't run.

## FS-29's specific proxy claim — found to be STALE, not current

The pack's `SHARED_RULES.md`/`MASTER_PROMPT.md` repeats (from the bundled `sources/README(4).md`, itself a byte-identical copy of the repo's root-level `README.md`): *"The local proxy is documented as unable to forward Apex REST paths."*

Checked directly: `force-app/main/default/uiBundles/sfspreadsheet/vite.config.ts` (the actual dev-server config) has **no proxy configuration of any kind** — it only wires up `tailwindcss()`, `react()`, `@salesforce/vite-plugin-ui-bundle`'s `salesforce()` plugin, and conditional GraphQL codegen. The proxy behavior FS-29 describes is NOT configured inside this file; it is a property of the `@salesforce/vite-plugin-ui-bundle` package itself (a dependency, not something this repo's own config controls), and the root `README.md`'s own "Known limitations" section (section 2, and "A note on the local dev proxy and Apex REST endpoints") independently documents it as current, standing, confirmed behavior: *"`npm run dev`'s local proxy (`@salesforce/ui-bundle`) does not forward `/services/apexrest/\*` paths — only `/services/data/v\*` and `/lwr/apex/\*`."*

**Verdict: FS-29's proxy claim is accurate and current** (confirmed independently via the root README's own "Known limitations" §2, which states every one of the 6 Apex-REST-backed tools' write paths has already been separately re-verified live against a real org via direct SOQL query — this fork did not re-verify that re-verification, only confirmed the limitation's documentation is current and consistent, not contradicted by anything in `vite.config.ts`). What IS stale is the test count (598 vs. real 600, above) and — separately, see below — the ratio-gap claim.

## FS-30: documentation-consistency check — CONFIRMED, currently live, not resolved by recent fixes

Two documents disagree on the same fact, both currently present in the repo:

- `FEATURES_AND_OBJECTS.md:151` (root): *"4 Key Ratios rows have no real-org backing. `CRE_DSCR`, `DEBT_YIELD`, `CAP_RATE`, `OER` exist in the mock template but have no matching `Financial_Line_Item__mdt` record."*
- `FINANCIAL_SPREADING_FIELDS.md` (root, dated 2026-11-05 per the pack's own `sources.md` S1 entry): lists all seven KeyRatios rows as present.

Checked directly against the deployed source: `force-app/main/default/customMetadata/` contains `Financial_Line_Item.KR_CRE_DSCR.md-meta.xml`, `Financial_Line_Item.KR_Cap_Rate.md-meta.xml`, `Financial_Line_Item.KR_Debt_Yield.md-meta.xml`, and `Financial_Line_Item.KR_OER.md-meta.xml` — **all 4 CMT records exist right now**, each with a real `Formula__c` (e.g. `KR_CRE_DSCR`'s is `CRENOI.NOI / BS.LT_DEBT`, confirmed by reading the file). `FEATURES_AND_OBJECTS.md`'s "Known Gaps" §11 entry is the stale document; `FINANCIAL_SPREADING_FIELDS.md` is current. **This is exactly the FS-30 disagreement, confirmed still live in the repo as of this baseline pass — FS-30 is not resolved by whatever prior commit added the 4 CMT records, since nobody has since gone back and updated `FEATURES_AND_OBJECTS.md`'s own "Known Gaps" section to remove the now-stale claim.** (Separately, see `architecture-map.md` §5: the `KR_CRE_DSCR` formula's hidden Balance-Sheet dependency, FS-10, is a real, still-open, independent defect — unrelated to whether the CMT row exists.)

## Summary answers for A00

(a) **Exact counts**: build exit 0 (2 notices, both node_modules-internal); lint exit 0, 0 errors / 14 pre-existing warnings; tests exit 0, **600/600 passing across 52 files** (not 598 — see above). e2e not run (2 spec files present, out of scope this pass).

(b) **`a+b+c/d` result**: traced directly from `parseFormula()`'s `split("/")` logic in `src/editing/formulaEvaluator.ts:281-287` — numerator chain `"a+b+c"` sums to 600, denominator `"d"` is 150, **result is 600/150 = 4**. Not 302. See `architecture-map.md` §1 for the full trace.

(c) **Approval/lifecycle and autosave-conflict systems**: **neither exists today and both need to be built from scratch.** Approval: only a 3-state `SpreadStatus` enum exists (Draft/In Review/Finalized) — no reviewer role, no approval record, no immutable snapshot, no template/engine version pinning anywhere in code or deployed schema (`architecture-map.md` §2). Autosave: a real debounced autosave with self-overlap protection exists (`useAutosave.ts`), but there is zero cross-user staleness/conflict detection — no `LastModifiedDate`/version check anywhere in the save path (`architecture-map.md` §3). A04/A05 are building net-new functionality here, not verifying/hardening something partial.

(d) **Blockers for A02-A13**: none found that should halt starting work — the formula-engine grammar is now fully characterized (unblocks A03), the permission-set gap is fully confirmed with exact file:line evidence (unblocks A04), and the NF-* reuse map in `architecture-map.md` §6 gives every domain agent (A06-A11) a concrete reuse-vs-new starting disposition for their own candidate fields, **except** NF-039–060 (22 proposed Business line-item codes), which this fork explicitly could not resolve without enumerating all 209 deployed `Financial_Line_Item__mdt` codes against those 22 names — hand that specific cross-check to whichever agent (sibling fork or A07) owns the full FL-* reconciliation before A07 finalizes its own field dispositions.
