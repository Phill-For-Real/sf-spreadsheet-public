# Construction drawdown contract (A11)

Owner: A11. Status: contracts specified and real, undeployed source artifacts created (new object, new fields, new validation rules — see "What was actually built" below). `implemented_unverified` — nothing deployed, nothing tested against a real org. Closes primary ownership of FS-16, FS-17, FL-186 through FL-209 (24 rows), NF-113 through NF-126 (14 fields).

Grounded in `update/financial-spreading-agent-pack/sources/FINANCIAL_SPREADING_FIELDS.md`'s `CRE_Construction_Drawdown` section (the live, deployed formula chain, re-confirmed directly against the deployed `Financial_Line_Item__mdt` records below, not assumed) and `architecture-map.md`/`schema-inventory.md` (A01's findings — cited, not re-derived).

---

## 1. The confirmed defect, exactly as deployed today

Read directly from the live `force-app/main/default/customMetadata/Financial_Line_Item.CRE_*.md-meta.xml` records (not the backlog's paraphrase):

```
HC_TOTAL    = HC_SITE + HC_CONC + HC_MASON + HC_MEP + HC_FIN
SC_TOTAL    = SC_ARCH + SC_PERMIT + SC_LEGAL + SC_DEV
RES_TOTAL   = RES_HARD + RES_SOFT + RES_INT
TOTAL_COST  = HC_TOTAL + SC_TOTAL + RES_TOTAL        <- reserves summed straight into "cost," confirming FS-17
RETAIN_HOLD = TOTAL_COST * RETAIN_RATE                <- retainage applied to that same undifferentiated total, confirming FS-17
NET_DRAW    = TOTAL_COST - RETAIN_HOLD                <- an APPROVED-REQUEST figure, not a paid figure
CUMUL_DRAW  = PREV_PERIOD(CUMUL_DRAW) + NET_DRAW       <- chains approved-request amounts into "cumulative disbursements," confirming FS-16
```

Both P0 findings are real and exactly as described: an unused reserve inflates `TOTAL_COST` and therefore `NET_DRAW` and `CUMUL_DRAW`; and `CUMUL_DRAW`'s own label ("Cumulative Disbursements to Date") claims to track money actually paid, while its formula only ever tracks money approved.

`PREV_PERIOD(CUMUL_DRAW)` is a valid prior-period roll-forward, not a same-period cycle — confirmed against `formula-engine-contract.md` §2's cycle-detection rule (fresh `visiting` set per prior-period evaluation). No change needed to how this reference resolves; the defect is in what `NET_DRAW` feeds it, not in the roll-forward mechanism itself.

## 2. Disbursement-state model (FS-16) — `Construction_Draw_Item__c`

**New child object**: `Construction_Draw_Item__c` (master-detail to `Financial_Period__c`, same pattern as `Financial_Detail_Item__c` and A04's `Financial_Line_Value_Evidence__c` — a per-period, per-cost-code child record, not new columns on `Financial_Line_Value__c`). One row per `(period, cost code)` tracking the full disbursement lifecycle for that line.

Rationale for a new child object rather than reusing `Financial_Detail_Item__c`: that object's `Detail_Type__c` is a 2-value restricted Picklist (`Rent_Roll_Tenant` / `HNW_Holding`) with a fixed `Detail_1__c`/`Detail_2__c`/`Detail_3__c`/`Amount__c` shape tuned to those two existing use cases. Construction draw tracking needs 8 distinct currency/date/enum fields with real validation between them (see §3's running-balance logic) — forcing that into 3 generic text slots on an object owned by two unrelated use cases would be exactly the kind of "ad-hoc encoding" `schema-inventory.md` already flagged as a real weakness in the existing `Detail_1/2/3__c` pattern (CRE rent-roll fields), not a precedent to repeat.

Fields (closing NF-113 through NF-120):

| Field | Type | Source | Notes |
|---|---|---|---|
| `Financial_Period__c` | MasterDetail → `Financial_Period__c` | — | parent, same relationship shape as `Financial_Detail_Item__c.Financial_Period__c` |
| `Cost_Code__c` | Text(40), required | — | matches a `Financial_Line_Item__mdt.Code__c` value for this statement type (e.g. `HC_SITE`) — the line this draw-item row tracks |
| `Original_Budget__c` | Currency(18,2) | NF-113 | approved original budget for this cost code |
| `Approved_Change_Orders__c` | Currency(18,2), default 0 | NF-114 | cumulative approved budget changes; `SignedMovement` (financial-policy.md §4) — a change order can reduce scope, not only add to it |
| `Work_Certified__c` | Currency(18,2) | NF-116 | independent certification of work completed, this period — distinct from what's been requested or paid |
| `Draw_Requested__c` | Currency(18,2) | NF-117 | the borrower's request, this period |
| `Draw_Approved__c` | Currency(18,2) | NF-118 | the authorized amount, this period — may be less than requested, never automatically equal to it |
| `Draw_Paid__c` | Currency(18,2) | NF-119 | the actual funded amount, this period — this is the ONLY field that should ever feed `CUMUL_DRAW` |
| `Payment_Date__c` | Date | NF-120 | when `Draw_Paid__c` actually moved — required whenever `Draw_Paid__c` is non-zero (`Payment_Date_Required_If_Paid` validation rule) |

`Forecast_Cost_To_Complete__c` (NF-115) lives here too — see §4 (kept separate from the budget/draw fields above because it's a distinct measure category, not a disbursement-state field).

**Redefined `CUMUL_DRAW` (the literal FS-16 fix):**

```
CUMUL_DRAW = SUM(Construction_Draw_Item__c.Draw_Paid__c WHERE Payment_Date__c <= this period's Period_End_Date__c, across all periods of this spread)
```

This is a genuine behavior change from a `PREV_PERIOD`-chained `Financial_Line_Value__c` formula to an aggregate query against the new child object's actual payment records — `CUMUL_DRAW` is no longer itself a `Financial_Line_Item__mdt` formula row at all; it becomes a derived/aggregated value the application computes from `Construction_Draw_Item__c` rows, the same architectural pattern `Is_Detail_Aggregated__c` already uses for `REV_GPR`/`PFS_REAL_ESTATE`/`PFS_INVESTMENTS` (confirmed, `schema-inventory.md` SC-007). **Disposition for the `CUMUL_DRAW` metadata row: `AggregationMethod = DetailSum`** (financial-policy.md §6), not `Formula`, going forward.

This is the literal AT-030/FS-16 acceptance gate: prior funded 100 (sum of `Draw_Paid__c` across prior periods) + current approved 50 (`Draw_Approved__c`, this period) but paid 0 (`Draw_Paid__c = 0`, this period) leaves `CUMUL_DRAW = 100`, unchanged — because the new formula only ever sums `Draw_Paid__c`, which approval alone never populates.

### Migration ambiguity for existing data — flagged, not guessed

Every `Financial_Line_Value__c` row for `CUMUL_DRAW` on an existing `CRE_Construction_Drawdown` spread was computed under the OLD formula (`PREV_PERIOD(CUMUL_DRAW) + NET_DRAW`) — i.e., it reflects cumulative **approved** amounts, not cumulative **paid** amounts, and there is no `Construction_Draw_Item__c` data yet for any existing spread (the object doesn't exist until this is deployed). **There is no way to derive historical `Draw_Paid__c`/`Payment_Date__c` values from the existing stored `CUMUL_DRAW` figures** — the old formula never captured payment timing or payment-vs-approval distinction at all; that information was never recorded, not merely mis-recorded.

This is a genuine data-provenance gap, not an engineering question — I am not guessing a backfill rule (e.g., "assume everything approved was also paid on the same date") because that would fabricate payment history that may not be true, exactly the kind of fabrication `SHARED_RULES.md` forbids ("Do not fabricate missing historical inputs"). **Recommended disclosure for A15's migration plan**: every existing `CRE_Construction_Drawdown` spread's historical `CUMUL_DRAW` values should be labeled, on migration, as "legacy — approved-request basis, not independently verified as paid" and require an administrator or the original preparer to populate real `Construction_Draw_Item__c` records (with genuine `Draw_Paid__c`/`Payment_Date__c` evidence) before any NEW cumulative-paid figure can be trusted for that spread going forward. This is not a Decision Record (DEC-00x) in the DEC-001 sense — there is no business-policy choice to make here, only a factual data gap to disclose — but it is exactly the kind of "report records requiring analyst review" item `MASTER_PROMPT.md` assigns to A15.

## 3. Reserve/cost/retainage contract (FS-17)

### Reserve budget vs. use vs. cash paid

The existing `RES_HARD`/`RES_SOFT`/`RES_INT` line items stay as the RESERVE BUDGET figures (unchanged meaning — this is the approved contingency/interest-reserve allocation). What changes: `RES_TOTAL` no longer feeds `TOTAL_COST` directly (see below), and a reserve's actual use is tracked through the same `Construction_Draw_Item__c` mechanism as every other cost code — `Cost_Code__c = "RES_HARD"` (etc.) rows get their own `Draw_Paid__c`/`Work_Certified__c` entries exactly like a hard-cost line, so "how much of the hard-cost contingency has actually been incurred and paid" is answerable the same way as any other cost code, via `ReserveUsed` (NF-123):

**`Reserve_Used__c`** (NF-123) — new field on `Construction_Draw_Item__c`, populated only for rows where `Cost_Code__c` is one of the 3 reserve codes. Equal to the cumulative `Draw_Paid__c` for that reserve code to date (a convenience/denormalized read, not an independent source of truth — the real source is the `Draw_Paid__c` sum, same as `CUMUL_DRAW`'s own redefinition above).

### Redefined `TOTAL_COST` (the literal FS-17 fix)

```
TOTAL_COST = HC_TOTAL + SC_TOTAL
```

Reserves are REMOVED from `TOTAL_COST` entirely — not just reduced to "used reserves only." Rationale: `TOTAL_COST`'s own label is "Gross Project Costs Incurred" — a budgeted-but-unused reserve is not an incurred cost under any accounting or lending definition, and FL-205's own recommended change is explicit: "Include eligible incurred costs only. Keep budget contingencies and unused financing reserves separate." An incurred reserve cost (money actually drawn from a reserve) already flows through as ordinary `Draw_Paid__c` activity against that reserve's own cost code in `Construction_Draw_Item__c` — it does not need to also be summed into `TOTAL_COST` a second time through `RES_TOTAL`. This satisfies AT-031's literal gate: an unused `RES_HARD` budget of 20 with `Draw_Paid__c = 0` against that code contributes nothing to `TOTAL_COST`, and therefore nothing to `NET_DRAW` or `CUMUL_DRAW`.

`RES_TOTAL` itself is kept as a DISPLAY-ONLY subtotal (`RES_HARD + RES_SOFT + RES_INT`, unchanged formula) — it still answers "what is total reserve budget capacity," a legitimate and separate question from "what has been incurred." It is simply no longer an input to `TOTAL_COST`.

### Retainage eligibility by cost category, not a blanket rate on `TOTAL_COST`

**New field: `Retainage_Eligible_Base__c`** (NF-121) on `Construction_Draw_Item__c` — a `Checkbox`, default behavior keyed off `Cost_Code__c`'s category:

| Cost category | Default `Retainage_Eligible_Base__c` | Rationale |
|---|---|---|
| Hard costs (`HC_*`) | `true` | Standard construction-lending practice retains hard-cost payments pending final completion/lien waivers; this is the category FL-206's own example ("Apply retainage by eligible cost category") most clearly intends. |
| Soft costs (`SC_*`) | `false` | Professional fees (architectural, legal, permits) are typically paid in full as incurred, not retained — per FL-194 through FL-197's own "define whether retainage applies" framing, these are the category most likely to be exempt. |
| Reserves (`RES_*`) | `false` | A reserve draw is already a contingency release, not ordinary contracted work subject to a completion holdback. |

**This default table is an engineering-reasonable starting position based on common construction-lending convention, not a verified clause from any specific, actual loan agreement** — this programme has no access to a real credit agreement's actual retainage terms (per `SHARED_RULES.md`'s own caution that "retainage eligibility and funding conditions" are agreement-specific). Flagging explicitly: **if a real agreement specifies different eligibility by category, an administrator must override `Retainage_Eligible_Base__c` per cost code before this spread's retainage figures are relied on for a real credit decision.** This is not escalated as a DEC-00x Decision Record because it is not a single irreversible choice this programme must commit to — it is a per-deployment, per-agreement configuration default with an explicit, documented override path, which is a different (and lower-stakes) kind of open item than DEC-001's irreversible historical-data question.

**Redefined `RETAIN_HOLD` with a real running balance (the literal FS-17 "release is not withheld again" fix):**

New fields on `Construction_Draw_Item__c`:
- `Retainage_Withheld_This_Period__c` (Currency, calculated) = `Draw_Approved__c * RETAIN_RATE` **only when `Retainage_Eligible_Base__c = true`** for that row; `0` otherwise.
- `Retainage_Released__c` (Currency, NF-122) — editable, the amount released THIS period against this cost code's previously-held retainage.

```
Retainage_Held_Closing__c = PREV_PERIOD(Retainage_Held_Closing__c) + Retainage_Withheld_This_Period__c - Retainage_Released__c
```

This is a genuine stateful running balance (opening held + new withholding − releases = closing held, exactly as FS-17's recommended action specifies), scoped per `(period, cost code)` the same way `CUMUL_DRAW` now rolls forward per period. A release reduces `Retainage_Held_Closing__c` once, permanently, for that period and every period after it — it is never re-added, because `Retainage_Released__c` is a this-period-only delta, not a running total itself. This satisfies AT-032's literal gate: retaining eligible costs, then releasing a previous hold, reduces the closing balance exactly once.

`RETAIN_HOLD` (the existing spread-level line item) becomes `SUM(Construction_Draw_Item__c.Retainage_Withheld_This_Period__c)` across all cost codes for the period — `AggregationMethod = DetailSum`, same pattern as `CUMUL_DRAW`.

## 4. Budget variance, cost-to-complete, and funding gap — three distinct measures (FS-17's "keep budget capacity separate from cash availability")

| Measure | Formula | SignConvention | Distinct from |
|---|---|---|---|
| **Cost to complete** | `Forecast_Cost_To_Complete__c` (NF-115, editable estimate, per cost code) | `PositiveExpense` (always a remaining-cost estimate, not signed) | Not the same as budget variance — this is forward-looking regardless of whether the project is over or under budget to date. |
| **Budget variance** | `(Original_Budget__c + Approved_Change_Orders__c) - (cumulative Work_Certified__c to date)`, per cost code | `SignedBalance` — a negative variance (over budget) is a real, valid, important state, not an error | Not the same as funding gap — a project can be under budget but still short of available cash if equity/debt draws lag committed costs. |
| **Funding gap** | `Equity_Funded__c` (NF-124) + cumulative `Draw_Paid__c` (available sources, to date) − cumulative `Work_Certified__c` (committed cost, to date) | `SignedBalance` — negative means a real, current shortfall | Not the same as budget variance — this compares CASH AVAILABLE, not BUDGET APPROVED, against cost. A project exactly on budget can still have a funding gap if a lender hasn't yet funded an approved draw. |

`Equity_Funded__c` (NF-124) is a new field on `Construction_Draw_Item__c` — equity-sourced cash contributed toward this cost code, tracked the same way as a lender draw but from a different source, per FL-* rows' "check equity-first or proportional funding conditions" framing. The specific funding-priority RULE (equity-first vs. proportional vs. some other agreement-specific sequencing) is, again, agreement-specific and not guessed here — the field exists to RECORD what happened; enforcing a specific sequencing rule is left as an explicit open item for whichever agent (A04, permissions/approval angle) or future pass wires real funding-condition validation into the approval-submission path.

## 5. Evidence and duplicate-claim prevention (AT-033)

**Reused, not duplicated**: A04's `Financial_Line_Value_Evidence__c` (`data-contracts-a04.md`) already provides `Source_Document__c`/`Source_Location__c` — generic evidence-linking fields parented to `Financial_Line_Value__c`. Checked whether this fits NF-125 (`InspectionStatus`)/NF-126 (`LienEvidence`): it does NOT cleanly fit, because `Financial_Line_Value_Evidence__c` is parented to `Financial_Line_Value__c` (a calculated-or-editable GRID CELL), while inspection/lien evidence for construction draws is conceptually tied to the `Construction_Draw_Item__c` ROW (a specific cost-code-and-period disbursement event) — these are different parents, and forcing a construction-specific concept onto the value-evidence object would require either a second, parallel lookup path or weakening that object's clean 1:1-or-zero relationship to `Financial_Line_Value__c`.

**New fields directly on `Construction_Draw_Item__c`** (not a new object — these are two simple fields, not a repeatable evidence trail the way NF-027 through NF-034 were):
- `Inspection_Status__c` (Picklist, restricted: `Not_Required` / `Pending` / `Passed` / `Failed`, default `Not_Required`) — NF-125.
- `Lien_Evidence__c` (Text(255)) — NF-126, a reference/description field following the same "free-text reference for now, real attachment mechanism deferred to A13" pattern A04 already established for `Source_Document__c` (consistency across the two evidence-adjacent fields, not a new convention).

**Duplicate-claim prevention**: a validation rule, `Draw_Item_No_Duplicate_Payment_Claim__c`, is not representable as a simple formula validation rule (it requires comparing against OTHER rows' `Draw_Paid__c`/`Payment_Date__c`, which Salesforce validation rules cannot do declaratively — they only see the record being saved). This is an APPLICATION-LAYER check, the same category of limitation A05's `concurrency-contract.md` already documented for `Financial_Detail_Item__c` duplicate-tenant prevention. **Design** (not yet built — flagged for whoever builds the save path for this new object, likely A05 or A13): before accepting a `Draw_Paid__c` entry on a `Construction_Draw_Item__c` row, the save coordinator must check that no other APPROVED (not merely requested) and PAID disbursement already exists for the same underlying invoice/contract reference — this requires linking a draw item to its originating invoice, which this contract does not fully specify (no `Invoice_Reference__c` field was in the original NF-113 through NF-126 proposal list) — flagging this as a genuine, scoped gap for a future pass rather than inventing an invoice-tracking mechanism not asked for by any FL-*/NF-* row in this ownership set.

## 6. Full FL-186 through FL-209 disposition (24 rows)

| FL-ID(s) | Code(s) | Row type | Disposition | Rationale |
|---|---|---|---|---|
| FL-186, FL-193, FL-199, FL-204 | `SEC_HARD`, `SEC_SOFT`, `SEC_CONT`, `SEC_TOTALS` | SectionHeader | `not_applicable` — already correctly satisfied | Confirmed via `architecture-map.md`: section headers are already display-only, excluded from totals, by existing `Row_Type__c` handling. FS-31 (presentation/accessibility) is A13's remit, not a Construction-domain change. No action needed here. |
| FL-187 through FL-191 | `HC_SITE`, `HC_CONC`, `HC_MASON`, `HC_MEP`, `HC_FIN` | LineItem (editable) | `add_relation` | Each hard-cost code becomes the `Cost_Code__c` value for a `Construction_Draw_Item__c` row — the budget/change-order/certified/paid/invoice tracking these 5 rows ask for is exactly §2's new object, applied per cost code. No change to the `Financial_Line_Item__mdt` rows themselves (label/formula unchanged); the NEW tracking lives in the child object, not as new metadata-row fields. |
| FL-192 | `HC_TOTAL` | Subtotal | `not_applicable` — formula unchanged | `HC_TOTAL = HC_SITE + HC_CONC + HC_MASON + HC_MEP + HC_FIN` is correct as-is; FL-192's own ask ("separate budget, actual, certified and funded totals") is satisfied by querying `Construction_Draw_Item__c` per-field, not by changing this subtotal's formula. |
| FL-194 through FL-197 | `SC_ARCH`, `SC_PERMIT`, `SC_LEGAL`, `SC_DEV` | LineItem (editable) | `add_relation` | Same as hard costs — each becomes a `Cost_Code__c`. `Retainage_Eligible_Base__c` defaults to `false` for these per §3's category table. |
| FL-198 | `SC_TOTAL` | Subtotal | `not_applicable` — formula unchanged | Same reasoning as FL-192. |
| FL-200 through FL-202 | `RES_HARD`, `RES_SOFT`, `RES_INT` | LineItem (editable) | `add_relation` | Each becomes a `Cost_Code__c`; `Reserve_Used__c` (§3) tracks actual incurred reserve spend separately from the budget figure these existing line items represent. |
| FL-203 | `RES_TOTAL` | Subtotal | `not_applicable` — formula unchanged, scope narrowed | Formula stays `RES_HARD + RES_SOFT + RES_INT` (still answers "total reserve budget"); its role as an INPUT to `TOTAL_COST` is removed per §3 — that's a change to `TOTAL_COST`'s formula (FL-205), not to this row's own formula. |
| FL-205 | `TOTAL_COST` | Subtotal | `derive_only` (formula engine change) | Redefined to `HC_TOTAL + SC_TOTAL` (§3) — a one-line edit to the existing `Financial_Line_Item__mdt` record's `Formula__c`, not a new field. |
| FL-206 | `RETAIN_RATE` | LineItem (editable) | `not_applicable` — unchanged, scope narrowed | The rate itself is unchanged; it is now applied conditionally (only where `Retainage_Eligible_Base__c = true`) rather than universally, per §3 — the conditional logic lives in `Construction_Draw_Item__c`'s calculated fields, not in this line item. |
| FL-207 | `RETAIN_HOLD` | Subtotal | `derive_only` (AggregationMethod change) | Redefined from a flat `TOTAL_COST * RETAIN_RATE` formula to `AggregationMethod = DetailSum` over `Construction_Draw_Item__c.Retainage_Withheld_This_Period__c` (§3). |
| FL-208 | `NET_DRAW` | Total | `derive_only` (formula engine change) | Formula stays `TOTAL_COST - RETAIN_HOLD` in form, but both operands now carry the corrected (reserves-excluded, category-conditional) meanings from FL-205/FL-207 above — no separate change needed to `NET_DRAW`'s own formula string, since it inherits the fix automatically through its existing dependencies. `Draw_Approved__c` (not `NET_DRAW`) is now the field that actually represents "approval," per §2 — `NET_DRAW` remains a useful spread-level summary figure but is explicitly NOT what feeds `CUMUL_DRAW` anymore. |
| FL-209 | `CUMUL_DRAW` | Total | `derive_only` (AggregationMethod change) | The core FS-16 fix — redefined to `AggregationMethod = DetailSum` over `Construction_Draw_Item__c.Draw_Paid__c`, per §2. No longer a `PREV_PERIOD`-chained formula row. |

## 7. `RequiredForApproval__c` recommendation (financial-policy.md §8's handoff to domain owners)

Recommending `RequiredForApproval__c = true` for: `TOTAL_COST`, `NET_DRAW`, `CUMUL_DRAW`, `RETAIN_HOLD` — these are the figures a lender's draw-approval decision is actually based on; a `Missing`/`Invalid` status on any of them should block spread approval per financial-policy.md §11's propagation rules. Recommending `false` (the default) for the 11 individual editable cost-code line items (`HC_SITE` through `SC_DEV`, `RES_HARD` through `RES_INT`) — a project early in its draw schedule legitimately has many cost codes still at `0`/`Missing` (not yet incurred), and requiring every one of them populated before ANY draw can be approved would block normal, expected partial-completion submissions. Rationale recorded here per financial-policy.md §8's explicit requirement that each domain owner document theirs, not silently default every ratio-feeding field to required.

## 8. What was actually built (real, undeployed source — no live deployment)

- New object: `force-app/main/default/objects/Construction_Draw_Item__c/` (master-detail to `Financial_Period__c`, `enableReports=true`, `sharingModel=ControlledByParent` — same pattern as A04's new objects) with all fields from §2-§5 above (`Cost_Code__c`, `Original_Budget__c`, `Approved_Change_Orders__c`, `Forecast_Cost_To_Complete__c`, `Work_Certified__c`, `Draw_Requested__c`, `Draw_Approved__c`, `Draw_Paid__c`, `Payment_Date__c`, `Retainage_Eligible_Base__c`, `Retainage_Withheld_This_Period__c`, `Retainage_Released__c`, `Retainage_Held_Closing__c`, `Reserve_Used__c`, `Equity_Funded__c`, `Inspection_Status__c`, `Lien_Evidence__c`).
- New validation rule: `Construction_Draw_Item__c/Payment_Date_Required_If_Paid` — a non-zero `Draw_Paid__c` without `Payment_Date__c` is rejected.
- Modified `Financial_Line_Item__mdt` custom metadata records (source only, not deployed): `CRE_TOTAL_COST` (`Formula__c` changed to `HC_TOTAL + SC_TOTAL`).
- No change was made to `CRE_RETAIN_HOLD`/`CRE_NET_DRAW`'s stored `Formula__c`/`Is_Calculated__c` metadata in this pass — their redefinition to `AggregationMethod = DetailSum` requires the `Aggregation_Method__c` field itself to exist on `Financial_Line_Item__mdt` first (A02's NF-005, specified in `financial-policy.md` §6 but not yet deployed) before these 2 records can be correctly re-tagged; this is flagged as a precise, scoped follow-up for whoever deploys A02's metadata-field additions, not done speculatively against a field that doesn't exist yet.
- No application code was added to actually compute the `DetailSum` aggregations for `RETAIN_HOLD`/`NET_DRAW` from `Construction_Draw_Item__c` — this requires UI/calculation-engine work analogous to how `REV_GPR`/`PFS_REAL_ESTATE` are already aggregated today (confirmed pattern exists, `schema-inventory.md` SC-007), which is real, scoped, next-step application code, not done in this contracts-and-schema pass (consistent with A04's own "schema first, application code is a named next step" precedent).

### Addendum, 2026-11-08 — `CUMUL_DRAW` follow-up fix (not written by A11; see `handovers/A11-followup-cumul-draw-fix.md`)

The `CUMUL_DRAW` exception above has since been closed, separately from `RETAIN_HOLD`/`NET_DRAW`, which remain exactly as described above (still blocked on `Aggregation_Method__c`). `Financial_Line_Item.CRE_CUMUL_DRAW.md-meta.xml`'s `Formula__c` is now cleared (`xsi:nil="true"`, not the old `PREV_PERIOD(CUMUL_DRAW) + NET_DRAW` string), and a new, tested, pure calculation module (`src/editing/constructionDrawdown.ts`'s `calculateCumulativeDrawPaid`) implements the real fix: summing `Construction_Draw_Item__c.Draw_Paid__c` across every period up to and including the target period, filtered to rows with a non-null `Payment_Date__c`, scoped by period `sequence` the same way every other roll-forward in this app is scoped. This directly satisfies AT-030's literal gate (verified by a dedicated test: prior funded 100, current approved 50, current paid 0 → cumulative paid remains 100).

**This is deliberately NOT wired into `financialGridColumnBuilder.tsx`'s live grid**, for the same reason A06's `lboDebtSchedule.ts` and A09's design aren't wired in either: there is still no GraphQL query, repository method, or any other data-fetch path anywhere in this codebase that can hand `Construction_Draw_Item__c` rows to this function (confirmed via `grep` — zero references outside the object's own schema files and this fix's new test file). Clearing `Formula__c` without that wiring means the live grid will render this cell blank (an honest "not yet computed"), not silently revert to the old wrong number and not crash — this was a deliberate, verified choice, not an oversight. The next piece of real work is the data-fetch layer (a GraphQL query for `Construction_Draw_Item__c` plus a repository method, following the existing `Financial_Detail_Item__c` precedent) and a live-grid UI for entering individual draw/payment records — both out of scope for this specific fix, which closes the calculation-logic gap A14's QA pass flagged, not the full feature.

## 9. No new Decision Record raised

Every genuine ambiguity found in this pass (the retainage-eligibility-by-category defaults in §3, the historical `CUMUL_DRAW` migration gap in §2) was resolved as either (a) a documented, overridable engineering default with an explicit disclosure, or (b) a factual data-provenance gap for A15 to disclose — neither is the kind of single, irreversible, no-engineering-answer business choice that DEC-001 was. No new DEC-00x record was created.
