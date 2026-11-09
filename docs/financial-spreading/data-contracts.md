# Data contracts (A02)

The concrete schema bridge from `financial-policy.md`'s policy content to what A03/A04/A06-A11 actually build against. Proposed API names below are genuinely new proposals — none of these fields exist in the deployed org today (confirmed against `schema-inventory.md`'s full field listings for every object named here). None of this has been deployed; this is a specification for implementation.

## `Financial_Line_Item__mdt` — new fields

Current state (confirmed, `schema-inventory.md` SC-005): 10 fields — `Code__c`, `Statement_Type__c`, `Label__c`, `Sort_Order__c`, `Indent_Level__c`, `Row_Type__c`, `Is_Calculated__c`, `Is_Editable__c`, `Is_Detail_Aggregated__c`, `Formula__c`.

| Proposed API name | Type | Source | Notes |
|---|---|---|---|
| `Unit__c` | Picklist (restricted): `Currency`, `Percentage`, `Multiple`, `Count`, `Days`, `Area` | NF-001 | §1 of financial-policy.md |
| `Area_Unit__c` | Picklist (restricted): `SqFt`, `SqM` | New, surfaced by NF-001's Area case | Only meaningful when `Unit__c = Area`; null otherwise. Flagged for A10 coordination (rent-roll fields, NF-098-112). |
| `Scale__c` | Picklist (restricted): `Units`, `Thousands`, `Millions` | NF-002 | §2. Only meaningful when `Unit__c = Currency`; must be null for every other Unit value — enforce via validation rule, not convention alone. |
| `Sign_Convention__c` | Picklist (restricted): `PositiveExpense`, `SignedMovement`, `SignedBalance` | NF-003 | §4 |
| `Applicable_Use_Cases__c` | Multi-select Picklist: `Business`, `Guarantor`, `Leveraged_Buyout`, `Asset_Based_Lending`, `CRE_NOI`, `CRE_Construction_Drawdown` | NF-004 | §5. **Populate on the 7 KeyRatios rows only** (`FL-039` through `FL-045`) — redundant on the other 202 rows, do not populate there. |
| `Aggregation_Method__c` | Picklist (restricted): `Formula`, `DetailSum`, `ClosingBalance`, `WeightedAverage` | NF-005 | §6. Additive alongside existing `Is_Calculated__c`/`Is_Detail_Aggregated__c` — does not replace them. |
| `Formula_Version__c` | Number(18,0), auto-incrementing on `Formula__c` change (trigger or flow) | NF-006 | §7. Exact increment mechanism is A03/A04's implementation call; this document fixes only that the field must exist and must be referenced by every approved snapshot. |
| `Required_For_Approval__c` | Checkbox, default `false` | NF-007 | §8. Populated per-code by each domain owner, not by A02. |
| `Min_Value__c` | Number(18,6), optional | NF-008 (range-bound half only) | §9 |
| `Max_Value__c` | Number(18,6), optional | NF-008 (range-bound half only) | §9 |
| `Calculation_Precision__c` | Number(2,0), default 6 | NF-009 | §10 |
| `Display_Precision__c` | Number(2,0), default 2 | NF-009 | §10 |

NF-008's denominator/conditional-rule half is `derive_only` (formula-engine logic, A03's domain) — no field added for that half.

## `Financial_Line_Value__c` — new fields

Current state (confirmed, `schema-inventory.md` SC-004/SC-011): `Line_Item_Code__c` (Text), `Value__c` (Currency), `Financial_Period__c` (master-detail) — no `Statement_Type__c`, no status/evidence fields of any kind.

| Proposed API name | Type | Source | Notes |
|---|---|---|---|
| `Statement_Type__c` | Picklist (restricted), same 12-value domain as `Financial_Line_Item__mdt.Statement_Type__c` | DEC-001 resolution | §12. **P0 — this is the fix for the confirmed live defect (FS-14).** Required on every new row across all 6 use cases, not just ABL. |
| `Value_Status__c` | Picklist (restricted): `EnteredZero`, `Missing`, `NotApplicable`, `Invalid` | NF-026 | §11. Default on row creation: `Missing` if `Value__c` is null, `EnteredZero` if `Value__c = 0` was an explicit user action, else unset pending A03's propagation-rule implementation. |

NF-026's companion propagation logic (how a `Missing`/`Invalid`/`NotApplicable` input flows through a formula) is engine behavior, not a field — see financial-policy.md §11, rules 1-5. This is a **required behavior change** to `formulaEvaluator.ts`, not a passive new column; A03 owns the implementation.

## Fields proposed but intentionally NOT added here (handed to other agents' own closure)

The remaining 115 NF-* rows (NF-010 through NF-025, NF-027 through NF-038, NF-039 through NF-126) are NOT specified in this document — they belong to other agents' primary ownership per `backlog/coverage.md` (A04: NF-010-019, NF-027-034; A03: NF-020-025; A12: NF-035-038; A07: NF-039-060; A08: NF-061-068; A06: NF-069-085; A09: NF-086-097; A10: NF-098-112; A11: NF-113-126). A02's remit under `MASTER_PROMPT.md` is to *review* every NF proposal and layer a recommended disposition (done in `candidate-field-decisions.md`), not to specify the schema for records another agent owns. Specifying schema for another agent's primary record here would blur accountability the package explicitly wants kept separate ("Only the assigned owner changes shared contracts").

## Migration dependency note (for A15)

Both new `Financial_Line_Value__c` fields (`Statement_Type__c`, `Value_Status__c`) require a backfill pass across every existing row in the org, not just new writes going forward:
- `Statement_Type__c`: backfill rule is specified in financial-policy.md §12 (steps 1-3) — mechanical/unambiguous for 206 of 209 codes' rows, requires the explicit BBC-default-and-flag-NOLV-for-re-entry rule for the 3 ABL-colliding codes.
- `Value_Status__c`: every existing row with a non-null `Value__c` should backfill to `EnteredZero` if `Value__c = 0`, or leave unset/derive case-by-case otherwise — existing rows were never tagged with an explicit zero-vs-missing distinction at entry time, so a backfill here is a best-effort classification, not a perfect reconstruction of original analyst intent. This should be disclosed the same way as the `Statement_Type__c` gap — a real, bounded data-quality limitation, not something to silently paper over.
