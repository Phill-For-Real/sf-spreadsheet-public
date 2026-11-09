# Permission model contract (A04)

Owner: A04, with a 2026-11-09 field-permission correction (see below). Status: 4 permission-set source files written, deployed, and **now confirmed field-complete**. Closes the permission-splitting half of FS-24 (the lifecycle half is in `approval-lifecycle-contract.md`). Rollout/cutover timing is a separate open decision: see `decisions/DEC-003-permission-rollout.md` (resolved 2026-11-07 — admin-assigned via standard Setup UI, no scripted cutover).

## Correction, 2026-11-09: the real cause of this session's "fields invisible to Apex/describe" investigation

A04's original 4 permission-set files granted correct **object-level** permissions (`<objectPermissions>`) for `Debt_Tranche__c`, `Financial_Spread_Approval__c`, and `Financial_Spread_Snapshot_Value__c`, but had **zero `<fieldPermissions>` entries for any of their custom fields** — and `Construction_Draw_Item__c` was missing its `<objectPermissions>` block entirely, in all 4 files. `Financial_Line_Value_Evidence__c` (A08's object) was the one exception, correctly complete from the start.

This was misdiagnosed for an extended period this session as a Salesforce platform/deploy-propagation anomaly ("fields exist in metadata but Apex can't compile against them, describe doesn't show them, even after a full clean redeploy") — multiple redeploys of the unrelated object/field source were tried and made no difference, because the real cause was never in that source at all. The correct diagnosis only surfaced once the user reported that a brand-new record's Lightning edit page showed some fields but not others, which is the one symptom field-level security (not object existence, not deploy timing) actually produces.

**Fix applied**: added the missing `<fieldPermissions>` (readable=true always; editable matching each role's existing object-level create/edit access) for all 4 roles × the 31 non-required, non-MasterDetail custom fields across these 4 objects, plus the missing `Construction_Draw_Item__c` `<objectPermissions>` block (role access modeled on `Debt_Tranche__c`'s existing pattern: Preparer=Read+Create+Edit, Reviewer=Read-only, Approver=Read-only, Administrator=full CRUD). **17 fields were deliberately excluded from explicit `<fieldPermissions>` entirely** (13 `required=true` fields, 4 `MasterDetail` relationship fields) — Salesforce's deploy validation rejects any explicit field-permission entry for these, confirmed via two rounds of real deploy errors ("You cannot deploy to a required field"); their access is implied entirely by the object-level permission and cannot be set independently.

**Verified by direct, repeated measurement, not assumption**: before the fix, `Debt_Tranche__c` showed 7/15 fields and `Construction_Draw_Item__c` showed 2/18 fields via live `describe`, and a live Apex script referencing `Facility_Commitment__c`/`Draw_Paid__c` failed to compile. After this fix and a scoped redeploy of only the 4 permission-set files: **15/15, 18/18, 8/8, 7/7 fields visible on all 4 objects**, and the identical Apex script that failed every time before now compiles and runs with zero errors. Full test suite re-run after the fix: 755/755 passing, 0 regressions (this was a metadata-only change, no application code touched).

Grounded in `architecture-map.md` §4 and `schema-inventory.md` SC-016 (the exact live CRUD matrix this document splits).

## Before: the one shared `Spreadsheet_Workbench_Access`

Confirmed (`architecture-map.md` §4, exact file/line): grants `Financial_Spread__c`/`Financial_Line_Value__c`/`Financial_Assumption__c` Create+Edit (no Delete), `Financial_Period__c`/`Financial_Detail_Item__c` Create+Edit+Delete, **plus** `Account.allowDelete=true`, `ViewSetup`, `ViewEventLogFiles`, and all 7 Apex REST class grants (`FinancialLineItemRestService`, `SpreadConsolidationService`, `SetupAuditTrailService`, `ExecutionArchitectureService`, `AsyncJobService`, `EventMonitoringService`, `DuplicateMergeService`) to every Financial Spreading user, because this one permission set also backs the other 19 tools in the application.

## After: 4 new role-scoped permission sets

New files under `force-app/main/default/permissionsets/`:

| Permission set | Can edit financial data? | Can approve? | Delete rights | Admin/unrelated-tool access |
|---|---|---|---|---|
| `Financial_Spreading_Preparer` | Yes (`Financial_Spread__c`/`Financial_Line_Value__c`/`Financial_Assumption__c`/`Financial_Detail_Item__c`/`Financial_Line_Value_Evidence__c`) | No (read-only on `Financial_Spread_Approval__c`/`Financial_Spread_Snapshot_Value__c`) | `Financial_Period__c`, `Financial_Detail_Item__c`, `Financial_Line_Value_Evidence__c` only | **None** |
| `Financial_Spreading_Reviewer` | No (read-only on everything except `Reviewer__c` itself, which they can claim) | No | None | **None** |
| `Financial_Spreading_Approver` | No (read-only on financial data; Create on `Financial_Spread_Approval__c`/`Financial_Spread_Snapshot_Value__c`; Edit on `Financial_Spread__c` limited in practice to the status transition the approval code path performs) | **Yes** | None | **None** |
| `Financial_Spreading_Administrator` | Yes, full CRUD + `viewAllRecords`/`modifyAllRecords` | Yes | Full, including `Financial_Spread_Approval__c`/`Financial_Spread_Snapshot_Value__c` | `Override_Approved_Spread_Lock` custom permission only |

**None of the four grant `Account.allowDelete`, `ViewSetup`, `ViewEventLogFiles`, or any of the 4 unrelated admin-governance Apex classes (`SetupAuditTrailService`, `ExecutionArchitectureService`, `AsyncJobService`, `EventMonitoringService`) or `DuplicateMergeService`.**

## Concrete recommendation: remove `Account.allowDelete` from every Financial Spreading role

Confirmed via `architecture-map.md` §4: `Account.allowDelete` exists in the old shared set solely because `Database.merge()` (an unrelated tool, Duplicate Record Resolution Workbench) deletes the losing record as part of a merge. **No Financial Spreading action deletes an Account.** None of the 4 new permission sets grant it. This directly closes FS-24's own worked example: "a spreading preparer cannot merge Accounts... or bypass an approved spread lock" — under the new sets, a preparer has no `Account.allowDelete` grant at all, so merging/deleting an Account via Duplicate Record Resolution Workbench requires a *separate* grant this programme does not provide (that tool's own permission needs are out of scope for Financial Spreading's A04).

## What was intentionally left unspecified

A user who needs Financial Spreading access **and** one of the other 19 tools (e.g. Forecast Adjustment Studio) needs a second, separate permission set for that other tool — this document does not design replacement access for the other 19 tools' needs, since that is outside Financial Spreading's scope. This is explicitly why `DEC-003-permission-rollout.md` flags that an immediate, blanket unassignment of `Spreadsheet_Workbench_Access` could strand such a user's access to tools this programme isn't touching.

## New `Financial_Line_Value_Evidence__c` and approval-object grants

Both new objects (from `approval-lifecycle-contract.md` and the evidence-layer design, `data-contracts-a04.md`) have their own per-role grants baked into all 4 permission sets above from the start, rather than being retrofitted later.

## Not yet done

- No permission set has been assigned to any user (`sf org assign permset` not run).
- No existing user has had `Spreadsheet_Workbench_Access` removed.
- Rollout sequencing is `DEC-003`, blocked on the user.
- AT-039 (exercise all financial screens/endpoints under each role) has not been executed — these are unverified source artifacts, `implemented_unverified`, not `verified`.
