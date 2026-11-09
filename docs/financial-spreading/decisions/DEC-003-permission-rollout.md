# Decision record

Decision ID: DEC-003

Related FS / FL / NF / AT IDs: FS-24, AT-039

Owner: User (business/product owner). Decided 2026-11-07.

Status: **resolved — admin-controlled manual assignment, no scripted cutover.** The user's direct instruction: "this can also be built by an admin as a permission set(s)."

Evidence and source version: `docs/financial-spreading/architecture-map.md` §4 (confirmed, exact file/line: `Spreadsheet_Workbench_Access.permissionset-meta.xml` grants `Account.allowDelete=true`, `ViewSetup`, `ViewEventLogFiles`, and all 7 Apex REST class accesses to the same permission set every Financial Spreading preparer holds today).

## The problem, plainly

`Spreadsheet_Workbench_Access` is not a Financial-Spreading-only permission set — it is the single permission set backing all 20 tools in this application, Financial Spreading being just one of six categories. Whoever holds it today for Financial Spreading access also, as a side effect, holds Account-merge/delete rights and four unrelated admin-governance tools' Apex access, confirmed in `architecture-map.md` §4.

Splitting out four new role-scoped permission sets (`Financial_Spreading_Preparer/Reviewer/Approver/Administrator`, now written — see `permission-model-contract.md`) only fixes the problem once real users are actually reassigned from the old broad grant to the new narrow ones. Authoring the new permission sets changes nothing by itself.

## The actual choice

1. **Immediate cutover**: unassign `Spreadsheet_Workbench_Access` from every current Financial Spreading user and assign the appropriate new role-scoped set instead, in one change. Cleanest end state, but means every current user's access changes in one moment — anyone not correctly remapped to a new role loses Financial Spreading access entirely until fixed, and since `Spreadsheet_Workbench_Access` also backs 10 *other*, unrelated tools, removing it from someone who uses Financial Spreading **and** one of those other tools breaks their access to both unless they're also given a replacement for the non-Financial-Spreading half (which is explicitly outside A04's remit to design — see `permission-model-contract.md`'s scope note).

2. **Parallel run**: keep `Spreadsheet_Workbench_Access` functioning as-is (nobody's access breaks) while the new role-scoped sets are rolled out gradually, assigned to users as they're individually reviewed and categorized into a role — accepting that FS-24's actual defect (the overbroad single grant) remains live and un-fixed for every user still on the old set, for as long as the parallel period lasts.

3. **Hybrid**: cut over immediately for *new* users/roles going forward, while existing holders of `Spreadsheet_Workbench_Access` are migrated in a scheduled, deliberate batch (not literally all-at-once, not indefinitely parallel).

## What this is not

Not an engineering question. The permission sets are written and ready either way (see `permission-model-contract.md`). This is an operational-risk and user-impact tradeoff: how much, if any, Financial-Spreading-access disruption is acceptable, and on what timeline, versus how long the confirmed FS-24 overbroad-permission defect is allowed to remain live in production.

## Recommendation (superseded by decision below)

Option 3 (hybrid) was recommended as the common real-world default. The user chose a simpler path: no scripted rollout at all — assignment is a standard Salesforce admin action, performed whenever and however the admin sees fit.

## Decision made

No cutover script, no forced reassignment timeline, and no automated unassignment of `Spreadsheet_Workbench_Access` will be built. The four new permission sets (`Financial_Spreading_Preparer/Reviewer/Approver/Administrator`, already written by A04 as real, deployable-but-undeployed source) are the deliverable. Once deployed, an administrator assigns them to the right users through ordinary Salesforce Setup (Permission Set assignment), on their own schedule, choosing per-user whether to also remove `Spreadsheet_Workbench_Access` (weighing that user's need for the other 19 tools it backs, per `permission-model-contract.md`'s explicit scope note). This is standard, already-supported Salesforce admin tooling — nothing further needs to be engineered for rollout itself.

**Consequence for implementation**: no rollout/cutover script is needed. A15's migration-planning work should document this as "administrator-assigned via standard Permission Set UI, no scripted step" rather than a pending migration task.

## Affected contracts and agents

- A04 (this agent) — permission sets are authored; assignment/cutover is not this agent's call to execute unilaterally.
- A15 (migration/release) — would own executing whichever rollout option is chosen, as part of the overall release plan.
- A14 (QA) — AT-039 ("exercise all financial screens and endpoints as preparer, reviewer and approver... no administrator powers granted by default") can be tested against the new permission sets directly in a sandbox/test org regardless of this decision — that verification does not need to wait for a production rollout choice.

## Approval evidence, when required

Accepted by the user via direct instruction in this session, 2026-11-07: "for dec 003, this can also be built by an admin as a permission set(s)." No further approval signature exists or is fabricated here.
