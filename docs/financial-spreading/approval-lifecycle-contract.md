# Approval lifecycle contract (A04)

Owner: A04. Status: contract written AND real source artifacts created (new fields, new child objects, new validation rules — see "What was actually built" below) — but **nothing deployed**, and the lifecycle is `implemented_unverified`: no test has yet exercised it against a real org. Closes primary ownership of FS-12, FS-24 (lifecycle half — see `permission-model-contract.md` for the permission half), FS-25, NF-010, NF-011, NF-012, NF-013, NF-014, NF-015, NF-016, NF-017, NF-018.

Grounded in `architecture-map.md` §2 (confirmed: no approval machinery exists today) and `schema-inventory.md` SC-009/SC-016 (confirmed: `Status__c` is a 3-state, unlocked Picklist; no cascading lock anywhere).

---

## 1. The real 5-state lifecycle (NF-010)

`Financial_Spread__c.Status__c` is now a 6-value restricted Picklist (file: `force-app/main/default/objects/Financial_Spread__c/fields/Status__c.field-meta.xml`):

```
Draft → In Review → Approved → Superseded
                              → Archived
```

Plus a **7th, legacy-only** value, `Finalized`, preserved for backward compatibility — see §2, this is not one of the "real" 5 states and is not a target for any new record.

State transition rules:
- `Draft → In Review`: requires `Reviewer__c` populated and distinct from `Analyst__c` (enforced by the `Reviewer_Must_Differ_From_Analyst` validation rule).
- `In Review → Approved`: only via the approval-submission code path (not yet built — this contract specifies it, A04/A03 jointly implement the actual Apex/GraphQL mutation that performs it), which must: (a) recompute every calculated code server-side using the current formula engine, (b) verify every `RequiredForApproval__c = true` code (financial-policy.md §8) has a non-`Missing`/non-`Invalid` `Value_Status__c`, (c) create one `Financial_Spread_Approval__c` row (`Decision__c = Approved` or `Approved_With_Conditions`) and one `Financial_Spread_Snapshot_Value__c` row per `(period, statement type, code)` freezing the recomputed result, (d) only then set `Status__c = Approved`.
- `In Review → Draft`: a `Rejected` or `Returned_For_Revision` decision (also a `Financial_Spread_Approval__c` row, for the audit trail) sends it back.
- `Approved → Superseded`: when a new draft version supersedes this one (see §4).
- `Approved → Archived`: a retention/lifecycle action, not a content change.
- **No other transition out of `Approved` is permitted** — this is what "approved results are reproducible from their locked version" actually means mechanically.

## 2. Status__c migration: `Finalized` is preserved, not migrated — pending the user's decision

**This contract does NOT auto-migrate any existing `Finalized` record to `Approved`.** Doing so would retroactively manufacture an approval/review history that never happened for those records — exactly the kind of fabrication `SHARED_RULES.md` forbids. See **`docs/financial-spreading/decisions/DEC-002-status-migration.md`** (status: `blocked`, awaiting the user) for the three real options and their tradeoffs.

What this contract DOES do, regardless of which option is eventually chosen: it adds `Approved`/`Superseded`/`Archived`/`Finalized` (the last one re-labeled "Finalized (legacy — see DEC-002)" in the UI) to the Picklist additively. Every existing `Finalized` record keeps its current value and current (non-locked, non-snapshotted) meaning unchanged until DEC-002 is resolved and whichever migration it specifies is actually executed by A15.

## 3. Server-enforced lock (AT-040)

Five new/modified validation rules, each firing only when `$Permission.Override_Approved_Spread_Lock` is absent (granted only to `Financial_Spreading_Administrator`, see `permission-model-contract.md`):

| Object | Rule | Mechanism |
|---|---|---|
| `Financial_Spread__c` | `Approved_Spread_Self_Lock` | `PRIORVALUE(Status__c) = "Approved"` blocks any field change except a transition to `Superseded`/`Archived` |
| `Financial_Period__c` | `Approved_Spread_Lock` | `Financial_Spread__r.Status__c = "Approved"` blocks create/edit/delete |
| `Financial_Line_Value__c` | `Approved_Spread_Lock` | `Financial_Period__r.Financial_Spread__r.Status__c = "Approved"` (two-hop traversal, since this object's own parent is `Financial_Period__c`) |
| `Financial_Detail_Item__c` | `Approved_Spread_Lock` | same two-hop pattern |
| `Financial_Assumption__c` | `Approved_Spread_Lock` | single-hop, direct child of `Financial_Spread__c` |

This fires identically whether the write comes from the UI, a GraphQL mutation, or a future bulk/API path — it is a declarative Salesforce validation rule, not application code, so there is no code path that can route around it (satisfying "apply these controls to typing, paste, import, APIs, and bulk operations, not only the visible grid"). This is the literal AT-040 acceptance gate.

**To correct a genuine error on an Approved spread**: either (a) an authorized `Financial_Spreading_Administrator` uses `Override_Approved_Spread_Lock` for an exceptional, documented correction (not a routine workflow), or (b) the normal path — create a new draft version (§4) and go through `In Review → Approved` again.

## 4. New draft version on amendment (FS-25's acceptance gate)

This contract does **not** yet build an automated "clone into a new draft version" action — that is UI/application work (likely A05's save-path remit or A13's workflow remit), out of scope for A04's contracts-and-schema pass. What this contract DOES guarantee: `Parent_Spread__c` (already existing, confirmed in `schema-inventory.md` SC-009) is the existing mechanism for linking a new draft to the spread it amends, and `Status__c = Superseded` on the old one plus a fresh `Financial_Spread__c` row with `Status__c = Draft` and `Parent_Spread__c` pointing at the superseded record is the intended shape. Building the one-click "create new version" action itself is a named open item for whichever agent picks up the application/UI layer next.

## 5. `ApprovalRecord` (NF-013) — `Financial_Spread_Approval__c`

New child object (master-detail to `Financial_Spread__c`), one row per decision event — **repeatable**, not a single field on the parent, because a spread can be `Rejected` once and `Approved` later after rework, and both decisions must stay visible. Fields: `Approver__c` (User, required), `Decision_Date__c` (DateTime, required), `Decision__c` (Picklist: `Approved`/`Approved_With_Conditions`/`Rejected`/`Returned_For_Revision`), `Conditions__c` (required iff `Approved_With_Conditions` — enforced by `Conditions_Required_If_Conditional`), `Override_Reason__c`, `Template_Version__c` and `Engine_Version__c` (both frozen Text copies, not live references — see §6 on why a copy, not a lookup, is required for genuine immutability). **Immutable once created** (`Approval_Record_Immutable` validation rule: `NOT(ISNEW())` blocks every edit) — to correct a mistaken decision, create a new row, never edit the old one.

## 6. `ApprovedSnapshot` (NF-018) — `Financial_Spread_Snapshot_Value__c`, and why FS-12 requires a COPY not a reference

New child object (master-detail to `Financial_Spread_Approval__c`), one row per `(period, statement type, code)` at the moment of approval. Fields: `Period_Label__c`, `Statement_Type__c`, `Line_Item_Code__c`, `Frozen_Value__c` (Currency, nullable), `Frozen_Value_Status__c` (the NF-026 4-value domain, frozen), `Is_Calculated__c` (frozen). **Immutable** (`Snapshot_Immutable` validation rule).

This directly satisfies FS-12's "the approved report can be reproduced without an open browser": these are plain stored rows, not a live re-evaluation. If `Financial_Line_Item__mdt.Formula__c` changes next month, every existing `Financial_Spread_Snapshot_Value__c` row is untouched — the approved number from the old formula version stays exactly what it was. This is also why `Template_Version__c`/`Engine_Version__c` on `Financial_Spread_Approval__c` are frozen Text copies rather than lookups to the live metadata record: a lookup would let the "version in effect" silently drift if the referenced record were ever edited in place; a copy cannot.

**Engine-version shape is A03's call, not fixed here**: `Engine_Version__c` is a plain Text field specifically so it can hold whatever identifier shape A03's `formula-engine-contract.md` ends up defining (integer, semver string, hash) without requiring a schema change later. A04 does not know and does not guess that shape.

## 7. Evidence-class and currency/basis labels (NF-015, NF-016, NF-017)

Three new fields on `Financial_Spread__c`: `Reporting_Currency__c` (plain ISO-4217 Text — this org has no live Salesforce multi-currency enabled anywhere in Financial Spreading, confirmed `schema-inventory.md` SC-011, so this is a label, not a conversion mechanism), `Accounting_Basis__c` (restricted Picklist: US GAAP / IFRS / UK GAAP / Tax Basis / Cash Basis / Other — explicitly makes **no compliance claim**, per `SHARED_RULES.md`), `Source_Statement_Type__c` (restricted Picklist: Audited / Reviewed / Compiled / Management / Other — the evidence-class of the SOURCE statements, distinct from and not to be confused with `Financial_Line_Item__mdt.Statement_Type__c`, which names the internal template/grid, e.g. `BalanceSheet`).

## 8. `TemplateVersion` (NF-014)

New `Template_Version__c` Text field on `Financial_Spread__c`, system-populated (never typed by hand) by the save path, pending A03's engine-version contract for its exact value format — same reasoning as §6.

## 9. What was NOT built in this pass

- The actual Apex/GraphQL approval-submission mutation that performs the recompute-and-snapshot sequence in §1 — this contract specifies its required behavior; implementing it is next.
- The one-click "create new draft version" UI action (§4).
- Any live deployment, permission assignment, or data migration — all require explicit user authority not yet given, and in the `Finalized`-migration case, a decision (`DEC-002`) not yet made.
