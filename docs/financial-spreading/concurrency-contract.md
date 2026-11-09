# Concurrency contract (A05)

Owner: A05. Status: partial real, tested code change (the retry-idempotency guard and an autosave crash fix — both shipped, both tested, see "Test evidence" below); the cross-user staleness/`RecordVersion` mechanism itself is a fully specified contract, **not yet built**, because it needs the not-yet-deployed `Statement_Type__c`/`Value_Status__c` fields' sibling pattern — a real `LastModifiedDate` round-trip through the GraphQL query/mutation layer — which this pass intentionally did not deploy. Closes primary ownership of FS-26, NF-019.

Grounded in `architecture-map.md` §3 (confirmed: no cross-user staleness detection exists anywhere in the financial save path today) and `schema-inventory.md` SC-004/SC-012 (confirmed: no server-side uniqueness constraint on `(Financial_Period__c, Line_Item_Code__c)` or on a detail item's `(Item_Name__c, Target_Line_Item_Code__c, Financial_Period__c)`). This document does not redo A01's discovery; it specifies the fix.

---

## 1. A real discovery first: the flat-grid domain already has HALF of this, dormant

Before designing anything new, I checked whether another Workbench tool had already solved this — `SHARED_RULES.md`'s own instruction to "check and reuse the existing schema first" applies to application code, not just Salesforce fields.

**Finding**: `src/types/recordRepository.ts` already defines `RecordChange.baselineLastModifiedDate` and `SaveFailure.isConflict`, and three tools (Contract Renewal Review, Forecast Adjustment Studio, Pipeline Hygiene Inspector) already **capture** `baselineLastModifiedDate` from the loaded record and pass it into every save call. `buildBulkUpdateMutation` already requests `LastModifiedDate` back from every mutation.

**But**: `isConflict` is **never set to `true` anywhere in the codebase** — confirmed, a repo-wide search for `isConflict` finds exactly one hit, its own type declaration. No repository implementation (`SalesforceOpportunityRepository.ts` or any sibling) actually compares `baselineLastModifiedDate` against the server's current value, or inspects a stale-write error from Salesforce, to ever populate it. The plumbing to carry the signal exists; the signal itself is never generated anywhere in this application today, in ANY domain, not just Financial Spreading.

**Consequence for this contract**: this is not "reuse an existing, working mechanism" (A02's hoped-for outcome when checking first) — it is "extend a half-built, currently-inert mechanism that nothing in the app actually exercises yet." The financial-grid domain's gap (FS-26) is real, but so is an equivalent, already-present gap in the three flat-grid tools that look like they have this solved and don't. Flagging this as a finding for A14 to verify independently and for A00 to note — it's outside A05's own primary-ownership scope to fix 3 unrelated tools' dormant plumbing, but it should not be assumed "already working" by anyone reading `recordRepository.ts`'s field comments at face value.

## 2. RecordVersion (NF-019): reuse `LastModifiedDate`, do not add a new field

**Decision**: `Financial_Line_Value__c`'s own standard `LastModifiedDate` (and the same for `Financial_Period__c`/`Financial_Spread__c`/`Financial_Detail_Item__c`/`Financial_Assumption__c`) is the `RecordVersion` token — not a new custom field.

**Why**: Salesforce populates and maintains `LastModifiedDate` on every record automatically, with no write-path change needed to keep it current; it is already the exact mechanism `recordRepository.ts`'s own (dormant) `baselineLastModifiedDate` field was designed around for the flat-grid domain. Inventing a parallel custom `Record_Version__c` counter field would duplicate what the platform already gives for free, require its own trigger/flow to increment, and fragment "what does staleness mean" into two different mechanisms across the same application. The one concrete gap: `getLineValuesForPeriods.graphql` does not currently request `LastModifiedDate` on `Financial_Line_Value__c`, and `LineValue`/`LineValueChange` (`src/types/financialSpread.ts`) do not carry it. This is the one real schema-adjacent (GraphQL query shape, not Salesforce schema) change still needed — see §5.

## 3. Stale-write detection — the real mechanism, specified but not yet wired end-to-end

**Client side** (what the save coordinator must do once `LastModifiedDate` is threaded through, §5):
1. `loadSpread()` already returns each line value exactly once at page load. Once `GET_LINE_VALUES_FOR_PERIODS` is extended to return `LastModifiedDate`, `financialLineValueRegistry` (already the single source of truth for "what does this cell's server-side identity look like") is the natural place to also cache each cell's loaded `LastModifiedDate`, alongside its `lineValueId` — not a separate map, the same one, since both are per-cell identity facts learned at the same time from the same load.
2. `buildFinancialSavePlan()` attaches each change's cached `LastModifiedDate` as `LineValueChange.baselineLastModifiedDate` (mirroring `RecordChange`'s existing field name exactly, for consistency across domains — not a new vocabulary).
3. `buildFinancialLineValueMutation()`'s `Update` branch (the `Create` branch has no prior version to check) passes the baseline value through to the server and requests the current `LastModifiedDate` back in the same response, exactly as `buildBulkUpdateMutation` already does.
4. The repository compares: if the UPDATE SUCCEEDED but the returned `LastModifiedDate` reveals the record had already been modified since the client's baseline (this requires either (a) Salesforce's own standard optimistic-locking behavior if available on this API path, or (b) a conditional check the repository must perform itself — see the open question in §4), report `isConflict: true` on that failure, distinct from an ordinary validation failure.

**UI side** (FS-26's "define how users compare, resolve, and retry conflicts" — a concrete design, not a restated goal):
- A conflict is a DISTINCT visible state from a plain save error — not just a red "failed to save" message. The cell shows: the user's own pending (unsaved) value, AND the other user's now-current server value, side by side, with two explicit actions: **Keep mine** (re-save overwriting the other edit, now with a fresh baseline — an explicit, informed overwrite, not a silent one) or **Take theirs** (discard the local draft, adopt the server's value as the new baseline). Silently picking either side automatically is explicitly NOT acceptable — `SHARED_RULES.md`'s "a stale, loader-written calculated value must not replace a valid calculation" principle generalizes here to "neither user's genuinely-entered value should be discarded without that user seeing it happen."
- This is a real, scoped UI component to build (a conflict banner/dialog on the affected cell) — not yet built in this pass, since it depends on §5's schema-adjacent change landing first. Flagging as the next concrete piece of work, not deferring vaguely.

## 4. Open engineering question (not a business-policy decision — flagging for A04/whoever implements §3 point 4, not escalating to the user)

Whether Salesforce's UI API GraphQL mutation layer enforces optimistic concurrency natively on an `Update` (rejecting a write whose target record changed since some client-supplied version token) is not something this pass could confirm — the existing flat-grid domain's own `baselineLastModifiedDate` plumbing being dormant (§1) suggests either (a) no prior agent working on this app ever actually tested whether the platform enforces it, or (b) it doesn't, and a manual pre-write read-compare-write (a second round trip: read current `LastModifiedDate`, compare to baseline, only then send the Update) is required. This needs a real test against a deployed org — not a code-reading exercise — before anyone implements step 4 above as "trust the platform" vs. "implement the check in application code." Recommending this be A14's first concrete verification task on this contract once the GraphQL query change (§5) lands.

## 5. What's needed to finish wiring this (not done in this pass, scoped precisely)

1. Add `LastModifiedDate @optional { value }` to `getLineValuesForPeriods.graphql` (and the equivalent query for `Financial_Period__c`, `Financial_Detail_Item__c`, `Financial_Assumption__c` if those also need conflict detection — FS-26's acceptance gate is written against "a value," i.e. cell edits, so `Financial_Line_Value__c` is the P0 case; the others are the same pattern, lower urgency).
2. Add `lastModifiedDate?: string` to `LineValue` and `baselineLastModifiedDate?: string` to `LineValueChange` (`src/types/financialSpread.ts`) — same field names as `recordRepository.ts`'s existing (dormant) convention, deliberately not inventing new names.
3. Thread it through `mapLineValueNode`, `financialLineValueRegistry` (extend to store `{lineValueId, lastModifiedDate}` per cell instead of just the id — a small, additive shape change), `buildFinancialSavePlan`, `buildFinancialLineValueMutation`'s Update branch, and `SalesforceFinancialSpreadRepository.saveLineValues`'s response parsing.
4. Resolve §4's open question with a real test against `my-org` (or an equivalent deployed test org) before building the conflict UI on top of an unverified assumption about platform behavior.
5. Build the conflict UI described in §3.

None of this requires a new Salesforce schema field or a deployment — `LastModifiedDate` already exists on every object. This is entirely an application-code change, safely sequenced as its own follow-up pass once §4 is answered with real evidence.

## 6. Retry idempotency for Create — implemented and tested (FS-26's "a retry creates no duplicate record")

**Real code shipped, not just designed.** `financialLineValueRegistry` (`src/editing/financialLineValueRegistry.ts`) gained two new methods:

- `beginCreate(periodId, lineItemCode)`: called immediately BEFORE the network call for any cell with no known `existingLineValueId` — not after — so the marker survives exactly the failure mode this guards against (the request is sent, the server accepts it, the response is lost before the client learns the new ID). Returns a key; the same key is returned again if called a second time before the first attempt resolves (the retry case), a fresh one otherwise.
- `resolveCreate(periodId, lineItemCode)`: called once an attempt settles, success OR failure — a definite failure (e.g. a validation error) is a real answer, not a lost response, and must not leave the cell permanently flagged as "retrying."
- `hasPendingCreate(periodId, lineItemCode)`: true exactly when a Create was started and has not yet resolved.

`financialSaveCoordinator.ts`'s `buildFinancialSavePlan()` now reports a `retriedCreateCells` list on its plan (which cells in this save attempt are a retry of an unresolved prior Create), and `saveFinancialChanges()` brackets the actual `repository.saveLineValues()` call with `beginCreate`/`resolveCreate` for every Create-shaped change, using `try/finally` so a thrown/rejected repository call still clears the marker correctly.

**Honest scope of what this protects against, and what it does not**: this is a client-side, same-tab guard against THIS tab retrying its own interrupted request — it directly satisfies the literal AT-037 scenario ("interrupt save after the server accepts a new detail row, then retry" — same mechanism applies to a line-value cell). It does **not**, and cannot, protect against two different browser tabs or two different users racing each other to create the same cell — that would require the server-side uniqueness constraint `schema-inventory.md` SC-004 confirms does not exist (a real schema change, out of scope for this pass, and arguably moot given DEC-001's resolution already adds a `Statement_Type__c` discriminator that narrows this risk for the one confirmed collision case). No repository (mock or real) yet reads or acts on the idempotency key value itself — today's fix is the CLIENT recognizing its own retry and not blindly sending a second blind Create attempt in the normal UI flow; a true server-side idempotency-key check (rejecting a duplicate Create carrying a previously-seen key) is a further, deeper fix this pass does not build, and is lower priority given the DEC-001 mitigation above.

## 7. Autosave crash fix — a real, confirmed bug found and fixed (not originally scoped, discovered while reading the save path)

**Finding**: `useAutosave.ts`'s `runSave()` had a `.then(...).finally(...)` chain with no `.catch()`. If `save()` ever threw or returned a rejected promise (a thrown SDK exception, not merely a reported per-cell failure — those are a normal resolved outcome with a `failures` array, a different and already-handled case), the rejection was silently swallowed by the JS runtime (an unhandled promise rejection), `isSavingRef.current` was never reset to `false`, and the autosave status stayed stuck on `"saving"` forever — a permanent, silent hang, not one of the "visible pending/saved/failed/conflict states" FS-26 explicitly requires.

**Fix**: added a `.catch()` before `.finally()` that sets `status: "error"` with a message stating the user's changes are preserved (true — this hook never clears drafts itself) and to try again. This is a 10-line, additive change to one file every Workbench tool's autosave shares — verified via the FULL test suite (not just Financial Spreading's own tests) to confirm no other tool's autosave behavior regressed.

### Test evidence (real, run, not claimed)

```
cd force-app/main/default/uiBundles/sfspreadsheet
npx vitest run
```
Result: **Test Files: 53 passed (53). Tests: 638 passed (638).** (Baseline before this change: 621/621 — 17 new tests: 9 for the registry's new idempotency methods, 4 for the save-coordinator's retry-tracking wiring, 2 for the autosave crash fix and its recovery, plus 1 existing test's own timing assertion updated to account for the new `.catch()` adding one microtask hop to the promise chain — a mechanical consequence of the real fix, not a weakened assertion.)

```
npm run build
```
Result: **Exit 0.** Same pre-existing zod/v4 Rollup comment-annotation notices and chunk-size advisory as A01's and A03's documented baselines — nothing new.

```
npm run lint
```
Result: **Exit 0. 0 errors, 14 warnings** — identical count and identical files to A01's and A03's documented baseline. Zero new warnings introduced by this change.

## 8. Detail-row duplicate prevention (FS-26, SC-012) — designed, not yet built

`Financial_Detail_Item__c` has no server-side uniqueness constraint on `(Item_Name__c, Target_Line_Item_Code__c, Financial_Period__c)` (confirmed, SC-012). **Design**: `buildDetailItemSavePlan()` (`detailItemSaveCoordinator.ts`) already has access to `realItemIds` and can read every sibling row's current `Item_Name__c` from the draft store before deciding `isReadyToCreate()` returns true — a pre-submit check comparing the synthetic row's `Item_Name__c` (case-insensitive, trimmed) against every already-loaded sibling's `Item_Name__c` for the same `targetLineItemCode`/period, blocking the Create (surfacing a validation-style message on the synthetic row, same pattern `validationErrors` already uses) rather than silently allowing a duplicate tenant/holding row. **Not implemented in this pass**: this is a real, scoped, additive change to one function, but implementing and testing it properly needs its own pass rather than being bundled in under time pressure alongside the two changes above — flagged as the next concrete task for whoever picks this back up, with the exact function and exact check already specified here, not vaguely deferred.

## 9. Per-row batch failure surfacing (AT-038) — already correctly implemented, verified by reading the code, not a gap

Checked directly: `saveFinancialChanges`'s existing partial-failure handling (confirmed via `financialSaveCoordinator.test.ts`'s own "partial failure preserves only the failed cell's draft" test, already passing before this pass) and `detailItemSaveCoordinator.ts`'s `saveDetailItemChanges` (each `Promise.allSettled`-style independent update/create, each failure tracked per-id, each success applied independently) already satisfy AT-038's "don't show a batch as fully saved when only some rows succeeded" gate — no code change was needed here. This is a real, confirmed non-gap, not a lower-priority omission.

## 10. Approval-lock interaction (A04's `Approved_Spread_Lock` validation-rule family)

A04's lock validation rules reject any write to a child of an `Approved` spread, firing identically for the UI's own mutation path (no application code bypasses it). When that rule is live (once A04's schema deploys), a queued autosave save for a spread that became `Approved` between the user's last edit and the debounce timer firing will surface through the SAME `.catch()`/error-state path §7 just fixed — the server rejects the write, `saveLineValues` returns it as a per-cell failure (or, if the whole batch is rejected, via the crash-fix path), and the user sees "changes failed to save" rather than a silent discard or an infinite retry loop. No additional code change was needed for this interaction specifically — confirmed by tracing the failure path, not assumed.
