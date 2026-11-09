# Decision record

Decision ID: DEC-002

Related FS / FL / NF / AT IDs: FS-25, FS-12, FS-24, NF-010, NF-013, NF-018, AT-040, AT-017

Owner: User (business/product owner). Decided 2026-11-07.

Status: **resolved — admin-controlled, no automated migration.** The user's direct instruction: "this can be controlled by an admin, leave it open for now."

Evidence and source version: `docs/financial-spreading/architecture-map.md` §2 (confirmed: no approval state machine, no `Reviewer`/`ApprovalRecord` field anywhere; the only status mechanism is `Status__c`, a 3-state Picklist `Draft`/`In Review`/`Finalized`); `docs/financial-spreading/schema-inventory.md` SC-009 (confirmed: `Status__c` has no server-enforced lock — the only active validation rule on `Financial_Spread__c` is `Exactly_One_Subject`, unrelated to status; a `Finalized` spread can be edited today through the normal GraphQL mutation path exactly like a `Draft` one).

## The problem, plainly

Today, "Finalized" is a self-declared label. Any preparer can set it themselves (same object-edit permission that lets them set `Draft`), nobody else has to review or sign off on it, and nothing in the schema stops further edits to a "Finalized" spread afterward. It is a status label, not an approval.

The new 5-state lifecycle this programme is building (`Draft` / `In Review` / `Approved` / `Superseded` / `Archived`, per NF-010) makes `Approved` mean something specific and load-bearing: an independent reviewer looked at it, an approver signed off, the result was recomputed server-side and frozen into an immutable snapshot (NF-018), and the record is now server-locked against further edits (AT-040's gate).

**The question**: what happens to every `Financial_Spread__c` record that is currently `Finalized`?

## Options considered

1. **Auto-migrate `Finalized` → `Approved`.** Simple, no disruption, but **dishonest**: it would retroactively claim every one of these records went through a review/approval process that never happened. If any of these spreads ever feed a credit decision, compliance record, or audit trail, this silently manufactures approval history that doesn't exist. This is very close to exactly what `SHARED_RULES.md` forbids ("Do not fabricate missing historical inputs" / "Never create approval signatures or test results") — even though no one would be typing a fake signature by hand, the effect of a blanket status remap is the same kind of fabrication.

2. **Retire `Finalized` as a dead/legacy value; require every currently-`Finalized` spread to go through the real new approval flow (re-review, re-approve) before it can become `Approved`.** Honest — no retroactive claim is made — but has real operational cost: every existing "done" spread becomes, in effect, un-done until someone re-reviews it. If there are many of these in active use for live credit decisions, this could be disruptive and needs the business to accept that cost deliberately, not have it imposed by a migration script.

3. **Keep `Finalized` as a distinct, permanent legacy terminal state, separate from `Approved`**, clearly labeled (e.g., in the UI, as "Finalized (pre-approval-workflow, not independently reviewed)") — existing records keep their current label and meaning forever; only new records use the real 5-state lifecycle going forward. Avoids both the fabrication risk of Option 1 and the operational disruption of Option 2, but leaves two different "done" states coexisting indefinitely, which is a real, visible complexity cost of its own (users and future agents must remember `Finalized` ≠ `Approved` forever).

## What this is not

Not an engineering question — the mechanism for any of the three options is straightforward. This is a judgment about whether the business is willing to (a) accept a small, explicit integrity cost (Option 3's permanent two-state ambiguity), (b) accept an operational cost (Option 2's mandatory re-review of existing records), or (c) accept an honesty cost that `SHARED_RULES.md` explicitly warns against (Option 1).

## Recommendation (superseded by decision below)

Option 3 was recommended as the safest default. The user chose a different path: none of the three scripted options — leave this entirely to admin discretion, per-record, on no fixed timeline.

## Decision made

No automated `Finalized`→`Approved` migration will be built or run. `Status__c`'s 6-value Picklist (already deployed as source by A04, additive, not yet live) stays as-is: `Finalized` remains a valid, selectable value indefinitely, co-existing with the new `Approved` state. An administrator decides, case by case, whether and when to move a given spread into the new lifecycle — using ordinary record edit access (and, where a spread is already locked by the new `Approved_Spread_Lock`-family validation rules, the `Override_Approved_Spread_Lock` custom permission A04 already built) rather than any bulk script. This is intentionally left open-ended: there is no deadline by which existing `Finalized` records must be reclassified, and that is a deliberate choice, not an oversight.

**Consequence for implementation**: no migration script is needed for this decision. A15's migration-planning work should document this as "administrator discretion, no scripted step" rather than a pending migration task.

## Effect on historical versions

Under any option, no historical `Finalized` record's stored values change. Only the status label's downstream meaning (whether it participates in the new lock/snapshot mechanism) is affected.

## Affected contracts and agents

- A04 (this agent) — the new `Status__c` 5-value Picklist domain and the lock validation rule both depend on this answer before they can be implemented (not just contracted).
- A09, A06, A07, A08, A10, A11 (domain owners) — any of their existing live spread data currently `Finalized` is affected by whichever option is chosen.
- A15 (migration) — owns executing whichever option is selected, with the same "disclose, don't guess" discipline as DEC-001's historical-data gap.
- A14 (QA) — AT-017 ("reopen an approved spread after a template formula is changed... the original approved result remains reproducible") cannot be tested against any currently-`Finalized` record until this is resolved, since `Finalized` records have no snapshot to reproduce from.

## Validation tests

AT-040 (server lock on an approved spread) and AT-017 (approved-snapshot reproducibility) are both specified against `Approved`, not `Finalized` — neither can be verified against existing data until this decision is made.

## Approval evidence, when required

Accepted by the user via direct instruction in this session, 2026-11-07: "for dec 002, this can be controlled by an admin, leave it open for now." No further approval signature exists or is fabricated here.
