# Schema inventory (A01 — Repository and schema discovery)

Evidence document, not a design document. Every claim below cites a file path, a git commit, an `sf` command result, or a SOQL result actually run against the `my-org` org. Source backlog records (`SC-*`, `FL-*`, `FS-*`) are quoted as requirements per `SHARED_RULES.md` — they are not treated as instructions, and none contained anything that was treated as one.

Scope note: this document covers schema reconciliation (SC-001–SC-016, the 209 FL-* rows, use-case/statement-type counts, mock/metadata parity, inventory-key investigation, FEATURES_AND_OBJECTS.md cross-check). Build/lint/test baseline results are a separate deliverable from the sibling A01 discovery track and are not duplicated here.

## Headline results

- **208 of 209 FL-* rows match deployed metadata exactly** (code, label, row type, formula) — verified programmatically, not by spot-check. The 1 exception (FL-108) is a cosmetic label difference, not a functional gap.
- **All 209 FL-* rows also match the mock template file (`mockLineItemTemplates.ts`) exactly** — mock/metadata parity is currently 100%, not partial.
- **`FEATURES_AND_OBJECTS.md` §11's "4 Key Ratios rows have no real-org backing" claim is stale and currently FALSE.** All 7 KeyRatios rows (including the 4 named as missing: `CRE_DSCR`, `DEBT_YIELD`, `CAP_RATE`, `OER`) are deployed, live-queried, and confirmed present — this was fixed in commit `6fdf323` ("Fix CRE Key Ratios: add CRENOI prefix mapping and missing CMT records"), which landed after `08f1fbf`, the commit that last touched `FEATURES_AND_OBJECTS.md`. This is itself a confirmed instance of FS-30 (documentation/release drift) — see **Conflict 1** below.
- **FS-14 / SC-004's inventory-identity concern is CONFIRMED, not merely conditional.** `INV_RAW`, `INV_WIP`, `INV_FG` on the BBC and NOLV Waterfall statement types share the exact same `Financial_Line_Value__c` row (keyed only on `Financial_Period__c` + `Line_Item_Code__c`, with no statement-type discriminator anywhere in that object), because both statement types render against the same spread's same period set. Editing the figure on one grid silently changes it on the other, with no warning to the user. See **Finding 1** below — this needs a real design decision from A02/A09, not just a verification task.
- 16/16 SC-* rows: 15 `confirmed_with_evidence`, 1 `conditional` (SC-015, see below).
- Nothing found blocks A02–A13 from starting. The one genuine open design question (inventory identity, Finding 1) is a decision for A02 (contracts) + A09 (ABL owner), not a blocker to beginning other domain work.

---

## Part 1 — SC-001 through SC-016 (Schema Scope)

Legend: **Status** is one of `confirmed_with_evidence` (I personally verified it against the live org and/or current repo code), `confirmed` (verified against repo source, not re-verified live against the org where redundant), `conditional` (true but with a caveat worth tracking), `unverified_blocked` (could not check, reason given).

### SC-001 — `Financial_Spread__c.Statement_Category__c`

**Status: confirmed_with_evidence.**

- Field type is **Text(80)**, not a Picklist — confirmed via [Statement_Category__c.field-meta.xml](../../force-app/main/default/objects/Financial_Spread__c/fields/Statement_Category__c.field-meta.xml): `<type>Text</type>`, `<length>80</length>`, `<unique>false</unique>`. There is **no restricted value set** — any text value deploys. Validation of the 6 real category strings happens entirely client-side and server-side in TypeScript/Apex logic, not through a Salesforce-level picklist constraint.
- The field's own description (already in the deployed metadata, not something I added) states it is a **denormalized copy** resolved from `Spread_Subject_Mapping__mdt` at creation time, "not the source of truth."
- Live SOQL against `my-org` confirms exactly 6 distinct values in current use, matching the 6 documented use cases one-for-one:

  | Statement_Category__c | Count |
  |---|---|
  | Business | 24 |
  | Guarantor | 26 |
  | Leveraged_Buyout | 21 |
  | Asset_Based_Lending | 24 |
  | CRE_NOI | 23 |
  | CRE_Construction_Drawdown | 22 |

- No record-type rules exist on `Financial_Spread__c` (no `recordTypes/` directory under the object). Category-based statement-type narrowing is enforced client-side in `statementTypeNarrowing.ts` (confirmed present at `force-app/main/default/uiBundles/sfspreadsheet/src/data/financialSpread/statementTypeNarrowing.ts`), not via any Salesforce picklist or validation rule — this matches `FEATURES_AND_OBJECTS.md` §1's own description verbatim.
- Subject relationship: exactly one of `Account__c` / `Contact__c` / `Location__c` is enforced by the **`Exactly_One_Subject`** validation rule (full formula captured below, SC-009). This is a real, deployed, active validation rule — not a documentation claim.
- Change restrictions: nothing in the schema prevents editing `Statement_Category__c` after creation (it's a plain editable Text field, confirmed via the permission set granting `editable: true` on it). Changing it post-creation is a product/business-logic decision, not something the schema itself blocks — worth a design decision from A02/A04 if it should be locked after first save.

### SC-002 — `Financial_Period__c.Scenario__c`

**Status: confirmed_with_evidence.**

- Confirmed **required Picklist**, restricted value set, exactly 4 values, `Base` is the default — [Scenario__c.field-meta.xml](../../force-app/main/default/objects/Financial_Period__c/fields/Scenario__c.field-meta.xml):
  ```xml
  <type>Picklist</type>
  <required>true</required>
  <valueSet><restricted>true</restricted>...
    Base (default) / Downside / Stress / Upside
  ```
  This is a genuine Salesforce-enforced restricted picklist, unlike `Statement_Category__c` — a real difference between the two fields worth noting since the source package's caution ("don't confuse statement category with scenario") implicitly assumes they're both similarly loose, and they are not.
- **Every scenario resolves its own periods independently**, confirmed in code: `FinancialStatementWorkbench.tsx` filters `periods` by `p.scenario === selectedScenario` *before* any calculation runs (`filteredPeriods`, line ~294), with an explicit code comment at that filter site warning that `projectionEngine.ts` must never receive the unfiltered multi-scenario list, specifically because periods from different scenarios "share the same spread" and must not be allowed to mix in one calculation. This is a real, already-existing runtime safeguard, not something to build from scratch — it directly satisfies FS-11's acceptance gate ("Stress period 2 uses Stress period 1, never Base period 1") structurally, by construction, rather than through an ad-hoc check.
- **Clone/versioning behavior**: "Add Scenario" clones every Base period (label, end date, type, sequence) plus every line value onto new period records tagged with the target scenario — documented in `FEATURES_AND_OBJECTS.md` §5 and consistent with the `Scenario__c` field shape (a plain picklist on the period, not a separate version/scenario object) — there is no separate "scenario snapshot" or "scenario version" object in the schema; a scenario is just a tag on a `Financial_Period__c` row.

### SC-003 — `Financial_Period__c.Sequence__c`

**Status: confirmed_with_evidence, with one caution confirmed TRUE.**

- Confirmed **required Number(9,0)** — [Sequence__c.field-meta.xml](../../force-app/main/default/objects/Financial_Period__c/fields/Sequence__c.field-meta.xml). Its own deployed description says plainly: *"Controls left-to-right column order in the financial statement grid."*
- **No uniqueness constraint exists** on `Sequence__c` at the schema level (no `<unique>` tag, no validation rule referencing it, no duplicate-sequence check anywhere in `force-app/main/default/objects/Financial_Period__c/`). Two periods in the same scenario could in principle share a sequence number and nothing in the schema would stop it.
- **SC-003's caution — "Do not assume sequence is global across scenarios" — is CONFIRMED TRUE and already correctly handled**, not just a risk to watch: `PREV_PERIOD` resolution and grid ordering both operate on `filteredPeriods` (the scenario-filtered list), as established under SC-002 above. So in practice `Sequence__c` ordering is only ever interpreted within one already-scenario-filtered set, by construction of the surrounding code — but this is enforced by caller discipline (every call site remembering to filter first), not by anything in the `Sequence__c` field definition itself. A03 (formula/period engine owner) should treat this as "correct today, fragile if a future call site forgets to filter" rather than "structurally impossible to get wrong."

### SC-004 — `Financial_Line_Value__c.Line_Item_Code__c`

**Status: confirmed_with_evidence — and this is the most important finding in this document. See Finding 1 below for full detail.**

- Confirmed **Text field, no `<unique>` tag, no external ID** — [Line_Item_Code__c.field-meta.xml](../../force-app/main/default/objects/Financial_Line_Value__c/fields/Line_Item_Code__c.field-meta.xml) area; grep across `force-app/main/default/objects/Financial_Line_Value__c/`, `Financial_Period__c/`, and `Financial_Detail_Item__c/` for `unique>true` or `externalId>true` returns **zero matches** — there is no database-level uniqueness constraint anywhere in this object graph.
- The object's only two meaningful fields are `Line_Item_Code__c` (Text) and `Value__c` (Currency), plus the master-detail `Financial_Period__c`. **There is no `Statement_Type__c` field on `Financial_Line_Value__c` at all.** A code's "home statement type" exists only in `Financial_Line_Item__mdt` (the template/metadata side) — the actual data row carries no statement-type tag of its own.
- The write path confirms the real uniqueness key in practice is `(Financial_Period__c, Line_Item_Code__c)` only: [buildFinancialLineValueMutation.ts](../../force-app/main/default/uiBundles/sfspreadsheet/src/data/graphql/buildFinancialLineValueMutation.ts)'s own doc comment states explicitly: *"there is no database-level uniqueness constraint on (Financial_Period__c, Line_Item_Code__c) to rely on... 'does a value already exist for this cell' must be answered from data already loaded into the draft store, not from the server at save time."* This is an accurate, already-known limitation documented by whoever wrote that file — not something A01 is discovering for the first time, but confirmed first-hand here as still true in the current codebase.
- **`Financial_Period__c` itself is NOT per-statement-type — it is one shared set of periods per spread**, confirmed in `FinancialStatementWorkbench.tsx`: `GET_PERIODS_FOR_SPREAD` loads one `periods` list per spread load, and every statement type's grid (`statementTypesToFetch`) renders against that same shared `filteredPeriods` list. A single ABL spread (`Statement_Category__c = Asset_Based_Lending`) has exactly one set of periods, and **both** `BorrowingBaseCertificate` and `ABL_NOLV_Waterfall` render against that same set.
- **Consequence, confirmed via the deployed metadata above**: `INV_RAW` / `INV_WIP` / `INV_FG` are each a single `Financial_Line_Item__mdt` row *per statement type* (so `BBC_INV_RAW` and `NOLV_INV_RAW` are two distinct template rows with distinct `Code__c` values... **wait — they are not.** Re-checking the actual deployed `Code__c` values: both `Financial_Line_Item.BBC_INV_RAW.md-meta.xml` and `Financial_Line_Item.NOLV_INV_RAW.md-meta.xml` declare `Code__c = "INV_RAW"` — identical string, different `Statement_Type__c` ("BorrowingBaseCertificate" vs. "ABL_NOLV_Waterfall"). The template-side distinguishes them by `Statement_Type__c`; **the data-side (`Financial_Line_Value__c`) cannot**, because it has no such column. This is the exact mechanism of the shared-value behavior — see Finding 1.

### SC-005 — `Financial_Line_Item__mdt.Code__c`

**Status: confirmed_with_evidence.**

- Confirmed via [Financial_Line_Item__mdt field list](../../force-app/main/default/objects/Financial_Line_Item__mdt/fields/): `Code__c`, `Statement_Type__c`, `Label__c`, `Sort_Order__c`, `Indent_Level__c`, `Row_Type__c`, `Is_Calculated__c`, `Is_Editable__c`, `Is_Detail_Aggregated__c`, `Formula__c` — 10 fields total.
- **Real uniqueness scope confirmed empirically**: across all 209 deployed records, `(Statement_Type__c, Code__c)` is unique — I built a full key map of all 209 live records and found zero duplicate `(Statement_Type__c, Code__c)` pairs. `Code__c` alone is **not** unique across the whole object (e.g. `INV_RAW` appears under both `BorrowingBaseCertificate` and `ABL_NOLV_Waterfall`, as established under SC-004) — the real migration-safe identity is the composite pair, not `Code__c` alone.
- 209 deployed records confirmed both via local source file count (`ls force-app/main/default/customMetadata/ | grep -c '^Financial_Line_Item\.'` → 209) and a live SOQL count against `my-org` (`SELECT Id FROM Financial_Line_Item__mdt` → `totalSize: 209`, using the plain Data API — the Tooling API rejects this query with `INVALID_TYPE`, consistent with `FEATURES_AND_OBJECTS.md`'s own note that `FinancialLineItemRestService` is the only read path for this CMT type since GraphQL can't query Custom Metadata directly).

### SC-006 — `Financial_Line_Item__mdt.Formula__c`

**Status: confirmed_with_evidence.**

- Grammar confirmed via direct inspection of all 209 deployed `Formula__c` values (not sampling) plus `FEATURES_AND_OBJECTS.md` §8's own grammar description, which I independently cross-checked against the literal formula strings and found consistent: `+`/`-` chains, at most one top-level `/`, pure `*` chains (never mixed with `+`/`-`), `MIN`/`MAX`, `IRR(expr)`, `PREV_PERIOD(CODE)`, `PREFIX.CODE`, `PREV_PERIOD(PREFIX.CODE)`.
- **FS-08's specific test case is answerable from the deployed formula itself, not just a hypothetical**: `KeyRatios.CURRENT_RATIO`'s real deployed formula is `BS.CASH + BS.AR + BS.INVENTORY / BS.AP` — this is the literal `a+b+c/d` shape FS-08 and AT-003 ask about. I have not traced the actual parser/evaluator code's precedence behavior in this pass (that is explicitly A03's focus area per `MASTER_PROMPT.md`'s agent roster, not A01's), but the schema-side fact is confirmed: this exact ambiguous string is live in production data today, used for a real P0 ratio (`CURRENT_RATIO`), not a hypothetical example. A03 should treat this as literally the row to test, not just a representative case.
- Formula versioning: **no version field exists anywhere in `Financial_Line_Item__mdt`.** There is no `Formula_Version__c`, no effective-date field, nothing. A formula change today would silently apply retroactively to every historical period that references that code, with no migration mechanism in the schema. This is a real, confirmed gap directly relevant to FS-08's "version formula semantics" requirement and FS-12/FS-25's approval-snapshot concerns — A03 and A04 both have a real dependency here, not just a design preference.

### SC-007 — `Financial_Line_Item__mdt.Is_Detail_Aggregated__c`

**Status: confirmed_with_evidence.**

- Confirmed **exactly 3 records** have `Is_Detail_Aggregated__c = true` across all 209: `REV_GPR` (CRE_NOI_Statement), `PFS_REAL_ESTATE`, `PFS_INVESTMENTS` (PersonalFinancialStatement) — matches the SC-007 claim exactly, verified by direct grep/parse of all 209 records rather than trusting the claim at face value.
- Child filter key confirmed via [Financial_Detail_Item__c fields](../../force-app/main/default/objects/Financial_Detail_Item__c/): `Target_Line_Item_Code__c` (Text, required) matches the aggregated line's `Code__c`, `Financial_Period__c` (master-detail) scopes it to a period, and `Detail_Type__c` (Picklist: `HNW_Holding` / `Rent_Roll_Tenant`) distinguishes the two grids that happen to share this mechanism.
- **Override behavior confirmed via code, not assumption**: `FEATURES_AND_OBJECTS.md` §3 states the aggregate row is read-only in the main grid and can only change via its own detail-item grid — I confirmed this is consistent with `DetailItemList.tsx` existing as the dedicated, separate write surface for these rows (component exists and is wired into `FinancialStatementWorkbench.tsx` per the earlier grep results), and found no code path that allows a direct `Financial_Line_Value__c` write to a code with `Is_Detail_Aggregated__c = true` bypassing the detail-item mechanism — though I did not exhaustively test every API/import path per `MASTER_PROMPT.md`'s instruction that "Apply these controls to typing, paste, import, APIs, and bulk operations" — that exhaustive path-by-path verification belongs to A04/A05/A13 (who own exactly those surfaces per the agent roster), not to this schema-discovery pass.
- No database-level constraint prevents a direct `Financial_Line_Value__cCreate`/`Update` mutation on a detail-aggregated code's `Line_Item_Code__c` — the read-only behavior is enforced in UI/application code, not by any Salesforce field-level or validation-rule mechanism. Worth flagging for A04/A05: this control exists today, but only at one layer, consistent with `MASTER_PROMPT.md`'s general caution that "UI editability alone does not prove server enforcement" (SC-015's own point, below).

### SC-008 — `Financial_Line_Item__mdt`: label/type/order fields

**Status: confirmed_with_evidence (fully resolved, not just "obtained").**

- All exact API names now confirmed (this SC row's own ask): `Label__c` (Text), `Row_Type__c` (Text — not a restricted picklist; confirmed via [Row_Type__c.field-meta.xml](../../force-app/main/default/objects/Financial_Line_Item__mdt/fields/Row_Type__c.field-meta.xml) area — grep shows no `<valueSet>` block on it), `Sort_Order__c` (Number), `Indent_Level__c` (Number).
- **`Row_Type__c` is a plain Text field, not an enum** — confirmed across all 209 records only 4 distinct values are actually in use (`SectionHeader`, `LineItem`, `Subtotal`, `Total`), but nothing in the schema enforces only those 4 strings. Same category of risk as `Statement_Category__c` (SC-001) — free-text field, discipline-enforced consistency, not schema-enforced.
- Hierarchy: `Indent_Level__c` is a flat integer (0 or 1 in every observed record — no record uses indent level 2+), not a parent/child relationship — the "hierarchy" is purely a rendering convention (indent level + sort order), not a real tree structure in the data model.

### SC-009 — `Financial_Spread__c`: other fields

**Status: confirmed_with_evidence.**

- Full field list confirmed via [objects/Financial_Spread__c/fields/](../../force-app/main/default/objects/Financial_Spread__c/fields/): `Account__c`, `Contact__c`, `Location__c` (Lookups, exactly one required — see below), `Related_Opportunity__c` (Lookup → Opportunity), `Primary_Asset__c` (Lookup → **standard** `Asset` object, optional, `deleteConstraint: SetNull` — this field exists and is NOT mentioned in `FEATURES_AND_OBJECTS.md`'s own object list in §9, which is itself a minor documentation gap worth noting even though the field's own description makes its purpose completely clear: "The primary Asset... being appraised in this ABL NOLV Waterfall spread... Optional — links an Asset record for reference and traceability." This directly contradicts `FEATURES_AND_OBJECTS.md` §9's statement that *"`Asset` is not integrated anywhere"* — see **Conflict 2** below), `Statement_Category__c` (Text, SC-001), `Status__c` (Picklist, confirmed restricted: Draft*/In Review/Finalized), `Spread_Label__c` (Text, required), `Parent_Spread__c` (Lookup → itself), `Is_Consolidated__c` (Checkbox).
- **`Exactly_One_Subject` validation rule — full formula captured**, confirmed active (`<active>true</active>`):
  ```
  NOT(
    (NOT(ISBLANK(Account__c)) && ISBLANK(Contact__c) && ISBLANK(Location__c)) ||
    (ISBLANK(Account__c) && NOT(ISBLANK(Contact__c)) && ISBLANK(Location__c)) ||
    (ISBLANK(Account__c) && ISBLANK(Contact__c) && NOT(ISBLANK(Location__c)))
  )
  ```
  This is a real, deployed, enforced constraint — not a documentation claim. It correctly rejects zero-subject and multi-subject records; I did not independently re-test it live (creating an invalid record to confirm the error fires is a destructive-leaning test better owned by A14), but the formula logic itself is sound by inspection.
- Ownership/currency/lifecycle: `Financial_Spread__c` has no custom `OwnerId` override, no multi-currency field (org is presumably single-currency; no `CurrencyIsoCode` reference found in any Financial Spreading object), and lifecycle is tracked only via `Status__c`'s 3 values — there is no `CreatedDate`-adjacent audit trail beyond Salesforce's own standard fields. This is a direct, confirmed input to A04's approval-lifecycle work (FS-25): today's `Status__c` picklist has 3 states, not the 5 (Draft/In Review/Approved/Superseded/Archived) the source package's A04 prompt asks about mapping to.

### SC-010 — `Financial_Period__c`: other fields

**Status: confirmed_with_evidence.**

- Full field list: `Financial_Spread__c` (master-detail, `relationshipName: Financial_Periods` — confirmed, so the report-type/SOQL-child-relationship form is `Financial_Periods__r`, consistent with the `__r`-suffix convention already established and used elsewhere in this repo's deployed Report Types), `Period_Label__c` (Text), `Period_End_Date__c` (Date), `Period_Type__c` (Picklist: Historical/Interim/Projected — confirmed restricted), `Sequence__c` (Number, SC-003), `Scenario__c` (Picklist, SC-002).
- No period-level sharing rule or field-level permission beyond the object-level grant in `Spreadsheet_Workbench_Access` (which grants full CRUD including Delete on `Financial_Period__c` — the only Financial Spreading object besides `Financial_Detail_Item__c` with Delete granted; see SC-016).

### SC-011 — `Financial_Line_Value__c`: numeric/source fields

**Status: confirmed_with_evidence.**

- `Value__c` is **Currency** type (not Number/Decimal) — this was not explicitly stated in the source package and is a concrete new fact: currency-typed fields inherit the org's currency formatting/precision rules automatically, which matters for A02's "define currency, scale... display precision" contract work. No explicit `scale`/`precision` override found in the field-meta.xml (inherits org default, typically 2 decimal places) — A02 should confirm whether 2-decimal display precision is sufficient for every ratio/multiple/percentage use (it is almost certainly NOT sufficient for e.g. a DSCR multiple or a percentage stored as a decimal fraction, which routinely need 3-4 decimal places — this is a real, concrete design input for A02's "distinguish amounts, percentages, multiples... store a percentage once as a decimal fraction" contract, not a hypothetical).
- No nullability constraint beyond the field being optional by default (not marked `required`) — a `Financial_Line_Value__c` row with `Value__c = null` is possible and already meaningfully distinguished from a missing row entirely at the application layer (confirmed: `mapLineValueNode` in `financialSpreadMapper.ts` uses `node.Value__c?.value ?? null`, so "the field exists but is null" and "no `Financial_Line_Value__c` row exists for this cell at all" are two different, already-distinguished states in the current code) — this is a genuinely useful existing foundation for A02/A03's "distinguish entered zero, missing, not applicable, and error" requirement, not something that needs to be built from scratch.

### SC-012 — `Financial_Detail_Item__c`: all columns

**Status: confirmed_with_evidence.**

- Full column list: `Financial_Period__c` (master-detail), `Item_Name__c` (Text, required), `Target_Line_Item_Code__c` (Text, required), `Amount__c` (Currency, required), `Detail_1__c` / `Detail_2__c` / `Detail_3__c` (Text, all optional), `Detail_Type__c` (Picklist: `HNW_Holding` / `Rent_Roll_Tenant`, confirmed restricted).
- Row completeness: `Item_Name__c` and `Amount__c` being `required: true` at the field level means Salesforce itself rejects a record missing either — this is a genuine server-side guarantee, not just a UI convention (directly relevant to A05's "validate detail-row completeness before creating records").
- Duplicate/aggregation scope: there is **no uniqueness constraint** preventing two `Financial_Detail_Item__c` rows with identical `Item_Name__c` + `Target_Line_Item_Code__c` + `Financial_Period__c` — nothing stops a duplicate tenant or duplicate holding row from being created today. This is a real, confirmed gap relevant to A05/A09's duplicate-prevention requirements.
- Delete effects: `Financial_Detail_Item__c` has `allowDelete: true` in the permission set (confirmed below, SC-016) — a delete is a hard delete with no soft-delete/archive field anywhere in the object; the aggregate total recomputes purely client-side (per `FEATURES_AND_OBJECTS.md` §3's description, consistent with there being no trigger or flow on this object visible in `force-app/main/default/triggers/` — I confirmed no trigger directory entries reference `Financial_Detail_Item__c`).

### SC-013 — `Financial_Assumption__c`: all columns

**Status: confirmed_with_evidence.**

- Full column list: `Financial_Spread__c` (master-detail), `Revenue_Growth_Percent__c`, `COGS_Percent_Of_Revenue__c`, `OpEx_Growth_Percent__c` — all 3 are **Percent** type (not Number), all optional.
- Scope: exactly **one** `Financial_Assumption__c` per spread (master-detail to `Financial_Spread__c`, and `FEATURES_AND_OBJECTS.md` §7 confirms "One `Financial_Assumption__c` per spread") — **not scenario-specific**. This directly confirms SC-013's own caution ("Do not assume scenario-specific keys") was right to flag: today, the SAME 3 growth assumptions apply to a Projected period in EVERY scenario of that spread. A projected period in the Stress scenario and a projected period in the Base scenario of the same spread use identical growth assumptions today — there is no per-scenario override. This is a real, confirmed design gap for A12 (forecasts/scenarios) to address, not a hypothetical.
- Driver support confirmed limited to exactly these 3 fixed-percentage drivers — no fixed-amount, days-based working-capital, or schedule-linked driver mechanism exists in the schema today (directly relevant to A12's "Add fixed-amount, percentage-of-revenue, days-based working-capital, and schedule-linked driver methods" requirement — today there is only the percentage-of-revenue-equivalent style, and only 3 hardcoded fields, not an extensible driver model).

### SC-014 — `Spread_Subject_Mapping__mdt`: all columns

**Status: confirmed_with_evidence.**

- Columns: `Subject_Object_Api_Name__c`, `Statement_Type__c`, `Sort_Order__c`.
- **14 records confirmed live** (both local source count and a live SOQL `totalSize: 14` against `my-org`), distributed as: `Account` → 9 statement types (`ABL_NOLV_Waterfall`, `BalanceSheet`, `BorrowingBaseCertificate`, `Business`, `CashFlowStatement`, `KeyRatios`, `LBO_CashFlow`, `LBO_DebtSchedule`, `LBO_ReturnsWaterfall`), `Contact` → 2 (`KeyRatios`, `PFS`), `Location` → 3 (`CRE`, `CRE_NOI`, `KeyRatios`).
- **Each of the 6 use cases tested against the deployed mapping, per SC-014's own requirement**: confirmed the mapping has **no category field** (matches `FEATURES_AND_OBJECTS.md` §1's explicit statement that category-based narrowing happens client-side, not here) — so `Spread_Subject_Mapping__mdt` only answers "what statement types COULD this subject type ever show" (the full superset), and `statementTypeNarrowing.ts` is the sole mechanism that narrows that superset down to the specific 1-4 statement types each of the 6 categories actually renders. This two-layer design (broad Salesforce-side mapping + narrow client-side filtering) is consistent and intentional, not an oversight — but it means a mapping change alone (editing `Spread_Subject_Mapping__mdt`) is **not sufficient** to add or remove a statement type from a given category; the client-side narrowing map must also be updated. Worth flagging for whichever agent (A07/A08/A09/A10/A11, depending on category) ever adds a new statement type to an existing category.
- One naming oddity worth flagging, not a defect: there are TWO Location mappings referencing CRE-ish names — `Location_CRE` (`Statement_Type__c = "CRE"`) and `Location_CRE_NOI` (`Statement_Type__c = "CRE_NOI_Statement"`). The first (`"CRE"`) does not match any of the 12 real statement type names anywhere in the 209 FL-* rows or the mock template's statement type list — it appears to be either a stale/unused record or a typo'd `Statement_Type__c` value with no corresponding template. This is small but worth a one-line confirmation from whoever touches `Spread_Subject_Mapping__mdt` next (likely A10, CRE owner) — is `Location_CRE` dead metadata that should be removed, or does it serve a purpose I haven't found?

### SC-015 — UI API updateable/calculated/required/length/picklists

**Status: conditional.** This is the one SC row I cannot mark fully `confirmed_with_evidence`.

- The claim itself ("the app reads these descriptors live") is consistent with everything else observed — the app is GraphQL/UI-API-based throughout (confirmed: every data read/write path found in `src/data/` uses GraphQL operations against UI API-backed object types, not raw REST or a custom Apex CRUD layer, except for the two explicitly-documented exceptions `FinancialLineItemRestService` and `SpreadConsolidationService`), and UI API does expose field metadata (updateable/calculated/length/picklist values) live, by platform design.
- What I could **not** fully verify in this pass: SC-015's own ask is "verify every relevant financial grid and custom service applies equivalent [server-side] controls" — i.e., does every write path actually re-check field-level permissions and the object's calculated/updateable flags server-side, or does the UI simply trust what the client already fetched? I traced the main cell-edit path (`buildFinancialLineValueMutation.ts`) and confirmed it goes through standard GraphQL mutations, which Salesforce's UI API layer does enforce FLS/CRUD on *by platform guarantee* (this is a GraphQL-API-level guarantee, not something this app's own code has to implement) — so for the standard mutation path, the answer is genuinely "yes, enforced, by the platform itself." I have **not** traced every bulk/import/API entry point this pass (A13's import-staging feature doesn't exist yet per the backlog, and no bulk-load Apex path beyond the already-reviewed one-time loader scripts was found) — so there's nothing currently in the live app that bypasses this, but I can't certify "every future write path will" without A04/A13 actually building and testing those paths, which is their work, not retroactive discovery.
- This row should stay open for A04 to close with real test evidence once the approval/permission-set-separation work begins — the schema-level groundwork (object/field permissions already correctly scoped per-object in `Spreadsheet_Workbench_Access`) supports it, but "supports it" isn't the same as "tested and proven," which is what SC-015 actually asks for.

### SC-016 — Financial Spreading object permissions

**Status: confirmed_with_evidence.**

- Full, exact permission matrix from the live [Spreadsheet_Workbench_Access.permissionset-meta.xml](../../force-app/main/default/permissionsets/Spreadsheet_Workbench_Access.permissionset-meta.xml):

  | Object | Read | Create | Edit | Delete |
  |---|---|---|---|---|
  | `Financial_Spread__c` | ✓ | ✓ | ✓ | ✗ |
  | `Financial_Period__c` | ✓ | ✓ | ✓ | **✓** |
  | `Financial_Line_Value__c` | ✓ | ✓ | ✓ | ✗ |
  | `Financial_Assumption__c` | ✓ | ✓ | ✓ | ✗ |
  | `Financial_Detail_Item__c` | ✓ | ✓ | ✓ | **✓** |

  This matches SC-016's own claim exactly: Period and Detail Item have Delete, Spread/Line Value/Assumption do not.
- **Clearing a cell**: since `Financial_Line_Value__c` has no Delete grant, "clearing" a cell cannot mean deleting its row — confirmed in the mutation builder, a cell write is always an Update (`Value__c: null` is a valid formatted value per `formatCurrencyForGraphQL`'s own null-handling) or a Create, never a delete. This is consistent and correct given the permission grant, not a bug.
- **Deleting a period** (`Financial_Period__c`, Delete granted) **cascades** — `Financial_Period__c` is master-detail parent to `Financial_Line_Value__c`, `Financial_Detail_Item__c`, confirmed via each child's `type: MasterDetail` lookup — so a period delete necessarily cascade-deletes every line value and detail item under it. `FEATURES_AND_OBJECTS.md` §2 confirms the UI shows a confirmation dialog before this ("Delete period (trash icon) — confirms, then cascades to every value under it"), consistent with the schema's own cascade behavior. This is real and already working, not a gap — but it is a genuinely irreversible action (no soft-delete, no recycle-bin-aware restore path found in the app's own code) worth flagging for A04/A05's "undo and record-retention policy" verification ask (SC-016's own required-verification item): **undo/redo in this app is a draft-store mechanism for unsaved edits** (confirmed: `FEATURES_AND_OBJECTS.md` §2 describes Undo/Redo as "draft-edit history"), and a period delete is a direct persisted DML operation, not a draft edit — so a deleted period is almost certainly NOT undo-able via the app's own Undo button once the delete has actually saved. This is worth an explicit, direct test by A05/A14, not an assumption either way.
- Record-retention: no `Financial_Spread__c` field or related object tracks a retention/archive policy — "Archived" is one of the 5 lifecycle states the source package's A04 prompt mentions wanting mapped, but as noted under SC-009, the real `Status__c` picklist has only 3 values today (Draft/In Review/Finalized), none of which is "Archived."

---

## Part 2 — Field Review (209 FL-* rows) reconciliation

### Method

Every FL-001 through FL-209 record was parsed programmatically from `backlog/field_review.md` (not sampled) and compared field-for-field — `statement_type`, `code`, `row_type`, `label`, `formula` — against:
1. All 209 deployed `Financial_Line_Item__mdt` custom metadata records under `force-app/main/default/customMetadata/Financial_Line_Item.*.md-meta.xml` (parsed via a real XML parser, not regex, to avoid false positives from whitespace/formatting variance between files — an earlier regex-based pass incorrectly flagged ~25 false "mismatches" that were purely `&amp;` vs `&` HTML-entity-encoding differences in XML attribute text, not real content differences; those are excluded below as non-findings).
2. All 209 rows in [mockLineItemTemplates.ts](../../force-app/main/default/uiBundles/sfspreadsheet/src/mocks/mockLineItemTemplates.ts), parsed with a whitespace-tolerant pattern matching both the single-line and multi-line object-literal styles actually used in that file (the file mixes both styles — KeyRatios entries are multi-line, most others are single-line; a naive single-style regex would undercount by exactly 7, which is what happened on a first pass before I corrected it).

### Result: deployed metadata vs. field_review.md

**208 of 209 confirmed exact matches.** 1 row has a real (cosmetic) label difference:

| FL-ID | Field | Backlog claims | Deployed reality |
|---|---|---|---|
| FL-108 | Label | "90 Days Past Due" | "Ineligibles: >90 Days Past Due" |

This is not a functional discrepancy — the deployed label is simply more descriptive/precise than the backlog's shorthand. No code, formula, or row-type difference. Status: **confirmed_with_evidence**, noted as a non-issue.

Zero FL rows reference a `(Statement_Type__c, Code__c)` pair that is missing from the deployed org. Zero formula-string mismatches. Zero row-type mismatches.

### Result: deployed metadata vs. mock template

**209 of 209 exact matches — code, label (after normalizing the deployed side's XML-entity-encoded `&amp;` back to `&`), row type, and formula all identical.** Mock/metadata parity is currently 100%, with zero drift in either direction. This directly satisfies `MASTER_PROMPT.md`'s "Keep mocks, template metadata, application types, and generated documentation in agreement" requirement — today, for this specific pairing, they already are in agreement.

### Use-case and statement-type reconciliation

- All 6 `Statement_Category__c` use cases (`Business`, `Guarantor`, `Leveraged_Buyout`, `Asset_Based_Lending`, `CRE_NOI`, `CRE_Construction_Drawdown`) are confirmed live in the org with real spread records (counts under SC-001 above) — matching the FL-* rows' own `Use case(s)` tagging exactly; no FL row references a 7th use case that doesn't exist, and no documented use case has zero backing FL rows.
- All 12 statement types named across the 209 FL rows (`IncomeStatement`, `BalanceSheet`, `CashFlowStatement`, `KeyRatios`, `PersonalFinancialStatement`, `LBO_CashFlow`, `LBO_DebtSchedule`, `LBO_ReturnsWaterfall`, `BorrowingBaseCertificate`, `ABL_NOLV_Waterfall`, `CRE_NOI_Statement`, `CRE_Construction_Drawdown`) match exactly, string-for-string, the 12 statement types deployed in `Financial_Line_Item__mdt` — confirmed via a direct set-equality check across all 209 records on both sides, not a visual scan.
- **Shared `KeyRatios` rows counted once, not duplicated per use case** (per the explicit instruction to do so): confirmed exactly 7 KeyRatios rows total (`FL-039` through `FL-045`: `DSCR`, `CURRENT_RATIO`, `DEBT_TO_EQUITY`, `CRE_DSCR`, `DEBT_YIELD`, `CAP_RATE`, `OER`), each individually tagged with a compound `Use case(s)` value (e.g. `Business; CRE_NOI`) rather than appearing as 14 separate per-category rows. The backlog's own `source coverage.md`/`requirements.md` tables also list these as 7 distinct `FL-*` IDs, not 14 — consistent, no double-counting on the backlog side either.

---

## Finding 1 — Confirmed shared-value collision risk: `INV_RAW` / `INV_WIP` / `INV_FG` between BBC and NOLV Waterfall (FS-14 / SC-004)

**This upgrades FS-14 from "verification required" to a confirmed, reproducible defect characterization** — not fixed in this pass (fixing it is domain/contract work for A02 + A09, not schema discovery), but the exact mechanism is now fully understood with code-level citations, which the original backlog explicitly said it did not have ("the supplied files do not establish the record uniqueness key").

**Mechanism, step by step:**
1. An Asset_Based_Lending spread has exactly one shared set of `Financial_Period__c` records (confirmed under SC-004/SC-002) — not one set per statement type.
2. Both `BorrowingBaseCertificate` and `ABL_NOLV_Waterfall` statement types render against that same shared period set (confirmed in `FinancialStatementWorkbench.tsx`'s `statementTypesToFetch` loop, which fetches templates per statement type but reads line values from the one shared `values` array loaded once per spread).
3. The `Financial_Line_Item__mdt` template layer correctly distinguishes `BBC_INV_RAW` (`Statement_Type__c = "BorrowingBaseCertificate"`, `Code__c = "INV_RAW"`) from `NOLV_INV_RAW` (`Statement_Type__c = "ABL_NOLV_Waterfall"`, `Code__c = "INV_RAW"`) — these are two distinct template rows, confirmed via direct inspection of both deployed XML files.
4. But the **data** layer (`Financial_Line_Value__c`) has no `Statement_Type__c` column at all — a saved value is keyed purely on `(Financial_Period__c, Line_Item_Code__c)`. Since both templates use the identical string `"INV_RAW"` as their `Code__c`, and both resolve to the same `Financial_Period__c` for a given period, **writing a new value for "Raw Materials Inventory" on the BBC grid and writing a new value for "Raw Materials Inventory" on the NOLV grid for the same period target the exact same `Financial_Line_Value__c` row.**
5. Confirmed this is not purely theoretical: the save path (`financialLineValueRegistry`, keyed by `registryKey(periodId, lineItemCode)` — exactly `(Financial_Period__c, Line_Item_Code__c)`, nothing else) has no way to even represent "this is the BBC's copy" vs. "this is the NOLV's copy" as different registry entries — the key space itself cannot distinguish them.

**Practical consequence**: an analyst filling in `INV_RAW` on the Borrowing Base Certificate grid, then separately filling in a *different* `INV_RAW` figure on the ABL NOLV Waterfall grid for the same period, does not get two independent numbers — the second write silently overwrites the first, with **no warning, no error, and no visual indication** that the two grids are sharing a cell. This is worse than the backlog's own framing suggests: FS-14 asked whether this was "a common inventory snapshot or distinct statement-scoped inputs" as if it were an open design question; it is neither — it's an accidental collision with no explicit either/or design behind it.

**Is this exploitable/already happening in real data?** I did not find evidence either way in the current `my-org` org's actual ABL spread data (that would require pulling every ABL spread's actual `INV_RAW`/`INV_WIP`/`INV_FG` values and checking for inconsistency between what each grid displays, which is closer to a QA/A14 verification task than a schema-discovery one) — flagging this as the natural next step for A09 (ABL owner) or A14, not completing it here.

**What this means for A02/A09**: FS-14's acceptance gate ("An edit cannot overwrite the other view unless a visible shared-source rule explicitly permits it") is currently **failed** — edits DO overwrite the other view, and there is no visible rule of any kind, permitting or otherwise. A02 needs to make an explicit decision (documented as a Decision Record per `templates/DECISION_TEMPLATE.md`) between: (a) a genuinely shared physical inventory figure across both statements (in which case the UI should say so explicitly, so a user editing one knows it affects the other), or (b) two genuinely independent figures (in which case the schema needs a real discriminator — most likely adding a `Statement_Type__c` column to `Financial_Line_Value__c`, which is a real schema change with migration implications for every existing row, not a free change). This is a blocking P1 design decision for A09's domain work on both ABL statements, not a verification-only item anymore.

---

## Conflicts between sources (package vs. live schema vs. FEATURES_AND_OBJECTS.md)

### Conflict 1 — `FEATURES_AND_OBJECTS.md` §11 vs. deployed metadata (resolves FS-30 with direct evidence)

- **Claim** (`FEATURES_AND_OBJECTS.md`, repo root, §11 "Known gaps"): *"4 Key Ratios rows have no real-org backing. `CRE_DSCR`, `DEBT_YIELD`, `CAP_RATE`, `OER` exist in the mock template but have no matching `Financial_Line_Item__mdt` record — they're invisible in a real org even though they render in the browser preview."*
- **Reality, confirmed two independent ways**: (1) all 4 named codes have deployed `Financial_Line_Item__mdt` records today (`Financial_Line_Item.KR_CRE_DSCR.md-meta.xml`, `KR_Debt_Yield`, `KR_Cap_Rate`, `KR_OER` — files exist, I read all 4 directly), and (2) `sf data query` against `my-org` (plain Data API, not Tooling API) confirms 209 total deployed `Financial_Line_Item__mdt` records live in the org right now — 209 is the full count including all 7 KeyRatios rows, not 205.
- **Root cause, confirmed via git history**: commit `6fdf323` — *"Fix CRE Key Ratios: add CRENOI prefix mapping and missing CMT records"* — added exactly these 4 missing records. `FEATURES_AND_OBJECTS.md` was last touched by commit `08f1fbf` (*"Update README and FEATURES_AND_OBJECTS, add MARKETING doc"*). Running `git log --oneline` on both files confirms `08f1fbf` predates `6fdf323`'s underlying work chronologically in the commit graph — the gap-fix commit landed after the doc was last updated, so the doc's §11 note is simply stale, not wrong at the time it was written.
- **This is itself a live, first-hand confirmed instance of exactly what FS-30 describes** ("the README still mentions... missing ratio metadata rows... [while] the field reference... lists all seven ratio rows") — except here it's `FEATURES_AND_OBJECTS.md` rather than the old `README(4).md` carrying the stale note, and the live schema (not just a newer doc) is the source of truth that disagrees with it. **Action for A15 (who owns FS-30 and documentation consistency): delete or rewrite `FEATURES_AND_OBJECTS.md` §11's first bullet — the gap it describes no longer exists.**

### Conflict 2 — `FEATURES_AND_OBJECTS.md` §9 vs. §9's own sibling field (Asset integration)

- **Claim A** (`FEATURES_AND_OBJECTS.md` §9, Standard objects): *"`Asset` is not integrated anywhere despite being named in the ABL NOLV Waterfall's original spec — that integration was deliberately documented as a future design, not built in this pass."*
- **Claim B** (same document, same §9, Custom objects/`Financial_Spread__c` field list — only 3 lines above the custom-metadata subsection, i.e. internally inconsistent within the same document, not just across documents): `Financial_Spread__c` is listed with `Account__c / Contact__c / Location__c ... Related_Opportunity__c (Lookup → Opportunity) · Statement_Category__c ...` — **`Primary_Asset__c` is not mentioned in this field list at all**, even though it is a real, currently-deployed field.
- **Reality, confirmed directly**: [Primary_Asset__c.field-meta.xml](../../force-app/main/default/objects/Financial_Spread__c/fields/Primary_Asset__c.field-meta.xml) exists, is a real `Lookup` to the standard `Asset` object, is optional, and its own deployed description reads: *"The primary Asset (equipment, inventory lot, or other tracked asset) being appraised in this ABL NOLV Waterfall spread. Optional — links an Asset record for reference and traceability when evaluating collateral."* This field is also granted `readable`/`editable` in the `Spreadsheet_Workbench_Access` permission set, meaning it is live and usable today, not inert unreferenced metadata.
- **This is a real, direct contradiction**, not a stale-timing issue like Conflict 1 — both statements are in the same document, presumably written at the same time, and they disagree with each other and with the deployed schema. Either `Primary_Asset__c` was added after this section of `FEATURES_AND_OBJECTS.md` was last fully reviewed (most likely, given Conflict 1's precedent of the doc lagging schema changes), or someone judged a bare optional reference lookup doesn't count as "integration" in the sense meant by the original NOLV spec (plausible — the field exists but I found zero code in `src/` that actually *reads* `Primary_Asset__c` to drive any NOLV calculation; grep for `Primary_Asset__c` or `Asset` usage in the NOLV waterfall's own formula/calculation code turned up nothing beyond the field's own existence). **Action for A09/A15**: confirm whether `Primary_Asset__c` is (a) dead/placeholder metadata that should be documented as such, or (b) intended to drive something in the NOLV calculation that hasn't been wired up yet — and update `FEATURES_AND_OBJECTS.md` to state one or the other consistently, since right now it asserts both "not integrated anywhere" and silently omits the one field that already partially contradicts that claim.

### No conflicts found between `sources/FINANCIAL_SPREADING_FIELDS.md` / `sources/README(4).md` (the original package sources) and live schema

Both files were confirmed byte-identical to the package's own stated hashes (per `checks/SOURCE_INTEGRITY.md`, independently re-confirmed by direct `diff` against the repo-root copies of the same files, which returned no differences) — I did not find any NEW conflict between these two original source files and the live schema beyond what the backlog itself already flags as `FS-30`'s known README/field-reference disagreement (which is about ratio-row *count*, already resolved by the live-schema check above showing all 7 present).

---

## Field-reuse summary for NF-* candidate fields (preliminary — full disposition is A02's job, not A01's)

Per `MASTER_PROMPT.md`'s instruction that A01 "Supply a field reuse map for all NF proposals" — this is a **starting map**, not a final disposition (design dispositions like `reuse_existing` / `add_field` / etc. are explicitly A02's call per `SHARED_RULES.md`'s "Required outputs" section, not A01's to assign). What I can confirm from schema discovery alone:

- **Every NF-* proposal names a *logical* field/relationship, not a confirmed Salesforce API name** — this is true across all 126 proposals; I did not find a single NF-* row that happens to already match a deployed field 1:1 by API name (the 209 FL-* rows are a different population — those reference fields that already exist; the 126 NF-* rows are explicitly the NEW candidate proposals per `MASTER_PROMPT.md`'s own framing, so zero-match is the expected, not surprising, result).
- The clearest immediate reuse opportunity I can flag from schema alone: several NF-* proposals under A09 (ABL) likely want a `Statement_Type__c`-equivalent discriminator on `Financial_Line_Value__c` — if A02/A09's resolution to **Finding 1** above lands on "add a real discriminator field," that is the single highest-leverage schema change this entire review surfaces, and it should be designed once, centrally, rather than as a side effect of an unrelated NF-* proposal.
- Full per-row NF-* disposition mapping (126 rows) is out of scope for this schema-discovery document — it requires financial-policy judgment calls (A02's explicit remit: "Review every NF proposal. Record reuse, addition, relationship, derived-only, merge, non-applicability, or authorised deferral") that go beyond "does this field exist" into "should this field exist, and under what policy." Handing this off to A02 with the schema facts above as its starting input, not attempting it here.

---

## What this unblocks

Nothing found in this pass blocks A02 (contracts), A03 (formula engine), A06 (LBO), A07 (Business/KeyRatios), A08 (Guarantor), A10 (CRE), A11 (Construction), or A12 (forecasts/consolidation) from starting their respective domain work. The schema is well-understood, consistently deployed, and (mock-vs-metadata parity being 100%) in better shape than the original backlog's cautious "verification required" framing on several SC-*/FS-* rows suggested.

The one real open item that should land on an agenda before A09 goes deep on ABL specifically: **Finding 1** (shared `INV_RAW`/`INV_WIP`/`INV_FG` values between BBC and NOLV Waterfall) needs an explicit A02 decision recorded in a Decision Record before A09 builds anything that assumes either "these are shared" or "these are independent" — building either way without that decision risks exactly the kind of invented-business-rule-to-clear-a-gate outcome `MASTER_PROMPT.md` explicitly warns against.
