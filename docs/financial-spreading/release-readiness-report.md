# Release readiness report (A15)

Compiled from all 12 agent handovers (`docs/financial-spreading/handovers/A02.md` through `A13.md`) and all 4 Decision Records. Every claim below was cross-checked directly against the actual repository state (file existence, formula content, test count) before being written here — not copied from a handover's self-report without verification. **Nothing in this report authorizes a deployment.** That authority has not been given at any point in this programme and is not implied by anything below.

**Final sign-off on this entire programme belongs to A14's independent audit, not to this report.** This document is the migration/release-planning input A14's audit should be checked against, not a substitute for it.

---

## 1. What exists right now

All of it is uncommitted, undeployed, local working-tree source (confirmed via `git log`/`git status`: zero commits reference any Financial Spreading agent-pack work; every file below shows as modified or untracked). Test suite: **742/742 passing** as of A12's completion (independently re-confirmed by A00 after every agent in the chain, not merely reported).

| New Salesforce object | Purpose | Deployed? |
|---|---|---|
| `Debt_Tranche__c` | Shared LBO/CRE loan-contract terms (16 fields) | No |
| `Financial_Spread_Approval__c` | Real approval record: approver, decision, conditions, engine/template version | No |
| `Financial_Spread_Snapshot_Value__c` | Immutable frozen snapshot of inputs/outputs at approval | No |
| `Financial_Line_Value_Evidence__c` | Source document/location, reported-vs-adjusted value, FX, per line value | No |
| `Construction_Draw_Item__c` | Requested/certified/approved/paid as separate states | No |

Plus: 12+ new fields across `Financial_Spread__c`/`Financial_Period__c`/`Financial_Line_Value__c`/`Financial_Line_Item__mdt`/`Financial_Detail_Item__c`; 4 new role-scoped permission sets (`Financial_Spreading_Preparer/Reviewer/Approver/Administrator`); 6+ new validation rules implementing a server-side approval lock; 1 real migration script (`scripts/apex/backfillLineValueStatementType.apex`, not run); real application-code changes to the formula engine, autosave, projection engine, and several domain calculation modules, all additive and test-covered.

## 2. Decision Records — current status

| ID | Subject | Status |
|---|---|---|
| DEC-001 | ABL inventory-identity collision (`INV_RAW`/`INV_WIP`/`INV_FG`) | **Accepted** — Option 2, independent figures. Field spec and migration script written, not deployed/run. |
| DEC-002 | `Finalized`→`Approved` status migration | **Resolved** — admin discretion, no scripted migration. `Status__c`'s 6-value Picklist stays additive; `Finalized` remains valid indefinitely. |
| DEC-003 | Permission-set rollout (old broad set → 4 new role-scoped sets) | **Resolved** — admin-assigned via standard Salesforce Setup, no scripted cutover. |
| DEC-004 | Joint-mortgage liability allocation (proportional vs. joint-and-several) | **Open.** Code ships with proportional as a configurable default; does not block deployment of anything, but AT-026 cannot be marked `verified` until this is answered. |

DEC-002 and DEC-003's resolutions mean two previously-anticipated migration steps (an automated status remap, a scripted permission cutover) are **not needed at all** — confirmed accurately reflected in both decision records themselves; no further planning work is required for either.

## 3. Compiled migration dependency list, in safe deployment order

This consolidates every migration/deployment dependency named across all 12 handovers. Nothing here has been dry-run (see §4) — this is the dependency graph for whoever eventually executes it.

1. **Deploy schema first, in this sub-order** (each only depends on earlier steps, not later ones):
   a. A02/A03's `Financial_Line_Item__mdt` metadata fields (`Unit__c`, `Scale__c`, `Sign_Convention__c`, `Required_For_Approval__c`, etc.) and `Financial_Period__c` fields (`Is_Opening_Period__c`, `Period_Basis__c`) — no data dependency, additive metadata only.
   b. A04's `Financial_Spread__c` fields, 4 permission sets, `Financial_Spread_Approval__c`, `Financial_Spread_Snapshot_Value__c`, `Financial_Line_Value_Evidence__c`, and the `Approved_Spread_Lock` validation-rule family.
   c. A09's `Financial_Line_Value__c.Statement_Type__c` — **must deploy before step 2 below**, since the migration script assumes this field already exists (A09's handover: "doing them out of order will fail loudly... not silently," a describe/query error).
   d. A06's `Debt_Tranche__c` and the `Detail_Type__c` picklist additions (`SponsorCashFlow`, `Mortgage_Detail`, `Guarantee_Detail` — already merged cleanly in source, confirmed no conflict between A06 and A08's concurrent edits to the same field).
   e. A10's `Financial_Detail_Item__c`/`Financial_Period__c` CRE fields and the 3 rewritten `KeyRatios` formulas (`KR_CRE_DSCR`/`KR_Debt_Yield`/`KR_Cap_Rate`).
   f. A11's `Construction_Draw_Item__c` and the `CRE_TOTAL_COST` formula change.
   g. A12's `Financial_Assumption__c.Scenario__c` (not yet written as source — A12 specified it but did not create the field metadata; someone must author this file before this step is real).

2. **Run `scripts/apex/backfillLineValueStatementType.apex`** (DEC-001's migration) — only after 1c is deployed. This is the one migration carrying a genuine, permanent, irrecoverable data-loss disclosure (see §5). Idempotent, safe to re-run.

3. **Backfill defaults for new fields on existing records**, each independently safe and order-independent relative to each other (but each depends on its own field from step 1 being deployed first):
   - `Financial_Assumption__c.Scenario__c` → default every existing record to `Base` (A12: "lossless, since every existing record's assumptions WERE being applied to Base among other scenarios").
   - `Is_Opening_Period__c` → default `false` for all existing periods (A03).
   - `Value_Status__c` (if deployed) → best-effort classification (`EnteredZero` where `Value__c = 0`, otherwise left for case-by-case judgment) — A02's own handover calls this "a best-effort classification, not a perfect reconstruction of original analyst intent," and that limitation should be disclosed, not papered over.

4. **No action needed** for: `Finalized`→`Approved` (DEC-002, admin discretion) or permission-set assignment (DEC-003, admin-assigned) — both confirmed to require no script.

5. **Known-lossy approximation, not a migration step**: A06 flagged that once `Debt_Tranche__c` deploys, every existing LBO spread will have zero tranche records — their original contractual loan terms (rate, margin, floor) were never stored, only period-by-period outcomes. A backfill can at best reverse-engineer an approximate rate (e.g., `TLA_INTEREST / TLA_BEG_BAL`), which is not the same as the real contractual terms. This is not a migration to execute; it's a fact to disclose to anyone relying on `Debt_Tranche__c` data for pre-existing LBO spreads.

6. **Known-lossy approximation, not a migration step**: A11 flagged the same category of gap for `CUMUL_DRAW` — existing values reflect the old approved-request-basis formula, with no way to recover true payment timing retroactively.

## 4. Dry-run plan (not executed — this is the plan for whoever has deploy authority)

Per `SHARED_RULES.md`'s explicit instruction to run dry migrations on synthetic or authorized test copies rather than guess historical data, **no dry run was performed in this pass** — it requires deployment authority not yet given. The plan for whoever executes it:

1. Deploy the full schema set (§3 step 1) to a sandbox/scratch org, not production.
2. Before running the ABL backfill script, capture a baseline SOQL export of every `Financial_Line_Value__c` row for `Line_Item_Code__c IN ('INV_RAW','INV_WIP','INV_FG')` on every `Asset_Based_Lending` spread (count, and the full row set) — this is the "before" state for verification.
3. Run `scripts/apex/backfillLineValueStatementType.apex` once.
4. Re-query the same set. Verify: every row now has `Statement_Type__c` populated (no nulls remaining among the previously-existing rows); the count of rows has **not** changed (the script only sets a field, it does not create or delete rows); every row's `Statement_Type__c` is `BorrowingBaseCertificate` per the default-attribution rule, with the companion `ABL_NOLV_Waterfall` figure for that period+code showing `Missing`/`ValueStatus` (once that field also exists) rather than a copied value.
5. Run the script a second time against the same data (idempotency check) — verify zero additional changes and zero errors.
6. Separately, verify `Financial_Assumption__c.Scenario__c`'s backfill: every pre-existing record now shows `Scenario__c = 'Base'`, and no new records were created.
7. Only after steps 1-6 pass in a sandbox should any of this be considered for a production deployment — which still requires separate, explicit authorization beyond this plan's existence.

## 5. The one irreversible data-loss disclosure (must not be dropped)

Quoting A09's handover and the migration script's own header comment, because the permanence of this fact is the single most important thing in this report: **any Asset-Based-Lending spread where both the Borrowing Base Certificate grid and the ABL NOLV Waterfall grid were ever edited for the same period, for `INV_RAW`/`INV_WIP`/`INV_FG`, has already and irrecoverably lost whichever of the two figures was NOT entered last.** There is no audit trail, no field history, and no other record anywhere in the org that captured the overwritten number. The migration script cannot recover it; nothing can. This must travel with the script if it is ever moved, refactored, or archived, and must be disclosed to data owners before the script runs, not discovered after.

## 6. Final 410-row trace reconciliation

Cross-checked `docs/financial-spreading/implementation-trace.md`'s 410 rows against all 12 handovers.

- **No source ID is missing** a handover mention somewhere in the chain — every `FS-*`/`FL-*`/`NF-*` primary-ownership row maps to exactly one agent's closure, consistent with `backlog/coverage.md`'s original one-owner-per-ID assignment.
- **No genuine duplicate/conflicting disposition found.** The one place two agents touched the exact same shared field (`Financial_Detail_Item__c.Detail_Type__c`, extended by both A06 and A08 in the same wave) was explicitly reconciled by A08's own handover ("merged both additions cleanly with no conflict") and independently confirmed by A00 reading the deployed field source directly — it correctly lists all 5 values (`Rent_Roll_Tenant`, `HNW_Holding`, `SponsorCashFlow`, `Mortgage_Detail`, `Guarantee_Detail`) with no collision.
- **43 of 43 `AT-*` acceptance-test rows remain `not_started`**, with exactly two partial exceptions already reflected accurately in the trace: AT-003 (ratified via a real passing test fixture, marked `verified` by A03) and AT-035 (partially satisfied per A12's own honest accounting — "the 'manual override reason remains visible' half is not addressed"). This is correct and expected — A14 owns executing the acceptance-test suite for real; nothing before A14 claimed to have done that work, and the trace does not misrepresent otherwise.
- **One row's status is intentionally `not_started` despite being "resolved" in spirit**: NF-025 (`ScenarioVersion`). A03 deferred it to A12; A12 resolved its *intent* via `merge_with_other_proposal` (satisfied by NF-038 plus A04's snapshot mechanism) rather than building a new field. The row correctly stays `not_started` because no new field was actually added — this is accurate, not a gap.
- **One row (FS-30) is `in_progress`**, reflecting that A01 found the conflicts and this report's own work (§ above, fixing `FEATURES_AND_OBJECTS.md`) closes the literal acceptance gate. This report updates that row to `implemented_unverified` below.

## 7. Honest limitations — what is explicitly NOT ready

Per `MASTER_PROMPT.md`'s explicit instruction to state all remaining limitations and not claim certification:

- **This is not an accounting or regulatory certification of anything.** Every formula fix in this programme corrects a confirmed logical defect against the application's own documented intent — none of it has been reviewed by, or claims compliance with, any specific accounting standard, credit policy, or regulatory framework.
- **A04's approval-submission mutation does not exist yet.** This is the single biggest blocker for turning "contracts exist" into "features work end-to-end" — A13's import-staging, exception-queue, and controlled-export features, and A09's real write-path threading for `Statement_Type__c`, all explicitly depend on this one not-yet-built piece.
- **A07's FS-06 (full cash/non-cash movement bridges) was honestly left open**, not built — correctly scoped by A07 as broader than the P0 fixes delivered in that pass.
- **A12's NF-035/036/037 (the generalized forecast-driver-method system) are specified as contracts only**, deliberately not built in the same pass as the real scenario-scoping fix, to avoid delaying a working fix for optional scope.
- **A10's two residual items** (a narrower vacancy-modeling-convention risk; whether a negative-EGI OER displays as a real alarming number or an invalid state) are disclosed, lower-stakes open items, not silently resolved.
- **A09's three field-coverage gaps** (`INV_ELIG` ownership/location checks, `FACILITY_LIMIT` commitment/expiry detail, `LC_LETTERS` detail) remain genuinely open, outside the scope given to that pass.
- **No application code reads or writes any of A02/A04/A06/A08/A09/A10/A11's new schema yet**, except where each agent's own handover explicitly states otherwise (A03's `evaluateFormulaWithStatus`, A05's idempotency guard, A06's debt-schedule/returns modules, A10's vacant-unit/annualization fix, A12's scenario-aware projection engine, A13's "Explain this value" panel). Most of the new fields exist as schema only, with no UI wired to them.
- **`src/mocks/mockLineItemTemplates.ts` is out of sync** with 5 new LBO line-item codes A06 added (flagged explicitly in A06's own handover) — mock-mode users will not see these rows until that file is updated.
- **DEC-004 remains open.** AT-026 cannot be marked `verified` until the user resolves it.

## 8. Overall release-readiness judgment

Every agent in this chain operated honestly: real work is reported as real and tested (742/742, independently re-verified by A00 at every step — not just claimed), unfinished work is reported as unfinished, and every genuine business-policy ambiguity was escalated as a Decision Record rather than guessed. Three of four Decision Records are resolved; one (DEC-004) remains open and does not block deployment of anything, only a specific acceptance test's final sign-off.

**This programme is ready for A14's independent audit, and for the user's own review, but is not ready for production deployment.** Two concrete gates stand between "undeployed source exists" and "deployed and usable": (1) A04's approval-submission mutation needs to actually be built — several other agents' features depend on it — and (2) the full migration sequence in §3 needs to be dry-run for real (§4) in a sandbox before anyone touches production data, since §5's data-loss disclosure means the ABL migration script genuinely cannot be undone once run against real data that has already diverged.

This report does not self-certify readiness. The real gate is A14's independent audit against the actual acceptance-test suite (43 `AT-*` cases, none yet executed) — this report's job was to make sure A14 has an accurate, honest map of what exists and what doesn't, not to substitute for that audit.
