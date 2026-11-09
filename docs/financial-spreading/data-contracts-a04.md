# Data contracts — A04 (evidence/adjustment layer)

Owner: A04. Closes NF-027 through NF-034. Companion to A02's `data-contracts.md` (which explicitly reserved this layer for A04).

## Schema call: new child object, not 8 more columns on `Financial_Line_Value__c`

**New object: `Financial_Line_Value_Evidence__c`** (master-detail to `Financial_Line_Value__c`), not new fields directly on `Financial_Line_Value__c`.

Rationale: NF-027 through NF-034 (`SourceDocument`, `SourceLocation`, `ReportedValue`, `AdjustmentValue`, `AdjustmentReason`, `OverrideApproval`, `InputCurrency`, `FXRateReference`) are not independent attributes of a value — they are conceptually **one evidence/adjustment record** per line value: what the source said, where it came from, what was changed and why, in what currency, under whose authority. `Financial_Line_Value__c` already carries two new fields from A02's own pass (`Statement_Type__c`, `Value_Status__c`); piling 8 more directly onto it would make the common case — a code with no adjustment or evidence trail at all, which is every code in the org today, since this layer doesn't exist yet — pay a schema cost (8 always-null columns) for a feature it never uses. A 1:1-or-zero child keeps `Financial_Line_Value__c` stable and makes "this value has supporting evidence" a simple existence check (does a child row exist) rather than a null-check across 8 fields.

## Fields (all on `Financial_Line_Value_Evidence__c`)

| Field | Type | Source | Notes |
|---|---|---|---|
| `Financial_Line_Value__c` | MasterDetail → `Financial_Line_Value__c` | — | parent |
| `Source_Document__c` | Text(255) | NF-027 | Free-text reference for now; a real attachment mechanism (`ContentDocumentLink`) is deferred until A13's import-staging feature exists and defines how evidence actually gets attached — guessing that mechanism now would likely be wrong |
| `Source_Location__c` | Text(255) | NF-028 | e.g. "p.14, Note 7" |
| `Reported_Value__c` | Currency(18,6) | NF-029 | value exactly as the source said, before any adjustment |
| `Adjustment_Value__c` | Currency(18,6) | NF-030 | signed delta; `Value__c` should equal `Reported_Value__c + Adjustment_Value__c` once both exist — enforced at the application/save layer, not a cross-object formula (unreliable in that direction in Salesforce) |
| `Adjustment_Reason__c` | LongTextArea | NF-031 | **required whenever `Adjustment_Value__c` is non-zero** — `Adjustment_Reason_Required` validation rule |
| `Override_Approval__c` | Lookup → `Financial_Spread_Approval__c` | NF-032 | optional; only populated when a specific adjustment needed independent sign-off |
| `Input_Currency__c` | Text(3) | NF-033 | ISO-4217 code of `Reported_Value__c`'s original currency |
| `FX_Rate__c` | Number(18,8) | NF-034 (rate half) | only meaningful when `Input_Currency__c` ≠ the spread's `Reporting_Currency__c` |
| `FX_Rate_Source__c` | Text(255) | NF-034 (source+date half) | e.g. "XE.com spot, 2026-03-14" — manually recorded, no live FX feed integration exists or is proposed |

## Validation

- `Adjustment_Reason_Required`: non-zero `Adjustment_Value__c` without `Adjustment_Reason__c` is rejected.
- Uniqueness ("at most one evidence record per line value") is **not** schema-enforced — Salesforce cannot declaratively cap child-record count any more than it can enforce the 3-field composite key DEC-001 discusses for `Financial_Line_Value__c` itself. This is an application-layer discipline, documented here as an honest limitation, not silently assumed solved.

## Permission grants

Baked into all 4 new permission sets from the start (`permission-model-contract.md`): Preparer gets full CRUD except `Override_Approval__c` (read-only — a preparer records an adjustment but cannot self-approve an override); Reviewer is read-only throughout; Approver can edit `Override_Approval__c` specifically; Administrator has full CRUD.

## Not yet done

No application code reads or writes this object yet — that is downstream UI/save-path work (likely A05 or A13), not part of this contracts-and-schema pass.
