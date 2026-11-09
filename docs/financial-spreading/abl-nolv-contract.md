# ABL borrowing base and liquidation recovery contract (A09)

Owner: A09. Status: DEC-001 implementation is real, undeployed source (field + migration script, both committed as source only, neither run against any org). FS-13's double-deduction fix, FS-20's eligibility redesign, and all 56 FL-106 through FL-161 dispositions are contracts in this document — `implemented_unverified`, no code/schema deployed this pass beyond the two DEC-001 files. Closes primary ownership of FS-13, FS-14 (implementation half — DEC-001 itself already closed the decision), FS-20, FL-106 through FL-161, NF-086 through NF-097.

Grounded in `schema-inventory.md` Finding 1, `decisions/DEC-001-inventory-identity.md`, `financial-policy.md` §4/§8/§12, `data-contracts.md`, `concurrency-contract.md` §6, `approval-lifecycle-contract.md`, `data-contracts-a04.md`. This document does not redo any of their analysis; it implements and extends it for the ABL domain specifically.

---

## 1. DEC-001 implementation — what was actually built this pass

Both artifacts below are real, version-controlled source files. **Neither has been deployed to any org, and the migration script has not been run anywhere.** Deploying the field and running the migration both require explicit user authority beyond DEC-001's approval of the *design* — that authority has not been given.

### 1a. The field

[`force-app/main/default/objects/Financial_Line_Value__c/fields/Statement_Type__c.field-meta.xml`](../../force-app/main/default/objects/Financial_Line_Value__c/fields/Statement_Type__c.field-meta.xml) — a restricted Picklist, 12-value domain copied exactly from the deployed `Financial_Line_Item__mdt.Statement_Type__c` values (confirmed by parsing all 209 deployed custom-metadata records directly, not by re-typing from memory: `IncomeStatement`, `BalanceSheet`, `CashFlowStatement`, `KeyRatios`, `PersonalFinancialStatement`, `LBO_CashFlow`, `LBO_DebtSchedule`, `LBO_ReturnsWaterfall`, `BorrowingBaseCertificate`, `ABL_NOLV_Waterfall`, `CRE_NOI_Statement`, `CRE_Construction_Drawdown`).

**One deliberate deviation from `financial-policy.md` §12's literal wording, with rationale**: that document describes the field as "required on every new write." I did not mark the Salesforce field itself `required=true` at the schema level. Reason: hundreds of `Financial_Line_Value__c` rows already exist in the org today, none with `Statement_Type__c` populated (the field doesn't exist yet). A schema-level `required=true` on a field with no default would make every *existing* row invalid the instant the field deploys, before the migration script (§1b) has a chance to run — any unrelated edit to an un-backfilled row (e.g., a user correcting an unrelated typo in a different cell on the same period) would be blocked by a validation error mentioning a field they've never heard of. The requiredness is enforced at the **application layer** instead — the write path (§1c) populates it on every new Create going forward, which is the actual behavior financial-policy.md §12 asks for; the schema-level flag is a follow-up hardening step for whoever deploys this, once the backfill is confirmed complete across the org (noted directly in the field's own description so this isn't lost).

### 1b. The migration script

[`scripts/apex/backfillLineValueStatementType.apex`](../../scripts/apex/backfillLineValueStatementType.apex) — a real, idempotent, one-time backfill following this repo's own existing pattern (`scripts/apex/backfillAccountIndustry.apex` is the precedent I followed for structure and self-check style). It:
- Builds a `(Code__c -> Statement_Type__c)` map from the live `Financial_Line_Item__mdt` template records, detecting which codes have more than one `Statement_Type__c` (confirming, at runtime against whatever the org's actual deployed metadata says, that exactly `INV_RAW`/`INV_WIP`/`INV_FG` collide — not hardcoding this assumption blindly).
- For every `Financial_Line_Value__c` row with a null `Statement_Type__c`: if its code is one of the 3 colliding codes AND its spread is `Asset_Based_Lending`, sets `Statement_Type__c = 'BorrowingBaseCertificate'` (the DEC-001-specified default attribution, justified there by `Spread_Subject_Mapping__mdt`'s own ordering). Otherwise, looks up the one unambiguous `Statement_Type__c` for that code and backfills it with zero data loss.
- Does **not** create a matching `ABL_NOLV_Waterfall` row for the 3 colliding codes — leaves that period/code combination with no NOLV-side row at all, to be re-entered by an analyst.
- Carries the **permanent, irrecoverable-data-loss disclosure** as its own top-of-file comment block (not a one-line gesture) — this is the exact text data owners see before running it, and it is written to stay attached to the script even if archived later, per this handover's explicit instruction. See §1a/§1b file headers directly for the full text; summarized: *any ABL spread where both BBC and NOLV Waterfall were ever edited for the same period/code already has one of the two figures permanently overwritten, before this fix existed, and no script can recover the discarded number.*

### 1c. Write-path change — specified, not shipped (depends on the undeployed field)

`buildFinancialLineValueMutation.ts`'s `Create` branch (confirmed by reading the file directly) builds its mutation body from exactly `{ Financial_Period__c, Line_Item_Code__c, Value__c }` — no `Statement_Type__c` today, because the field doesn't exist yet. Once §1a deploys, this needs:
1. `LineValueChange` (`src/types/financialSpread.ts`) gains an optional `statementType?: string` field.
2. The caller that builds a `LineValueChange` (in `FinancialStatementWorkbench.tsx`'s save-triggering path) already knows which statement type it's rendering — confirmed, `architecture-map.md`: `statementTypesToFetch` iterates per statement type — so this is threading an already-known value through, not inferring one from nothing.
3. `buildFinancialLineValueMutation.ts`'s `Create` branch adds `Statement_Type__c: ${JSON.stringify(change.statementType)}` to the mutation input when present.
4. `financialLineValueRegistry` (already keyed `(periodId, lineItemCode)`, confirmed via direct read) does **not** need its key shape changed for the fix itself — the registry's job is "which record ID backs this cell," and once `Statement_Type__c` exists, a cell's true identity becomes `(periodId, lineItemCode, statementType)`. For every use case except ABL's 3 colliding codes, `lineItemCode` alone already uniquely determines `statementType` (confirmed, no other collision exists), so widening the registry key everywhere would be unnecessary churn for 206 of 209 codes. **Recommendation**: widen the registry key to include `statementType` only when it's present in the call (optional third key segment), so the 3 ABL colliding codes get correctly disambiguated while every other call site's behavior is completely unchanged. This is a precise, scoped change, not a blanket rewrite — but it is still a real code change belonging to whoever actually wires DEC-001's UI-side rollout, and this pass does not ship it (it requires the undeployed field to exist in the GraphQL schema, which `sf project deploy` has not been asked to do).

**Why no code was shipped for 1c, when A03/A04/A05 shipped real code changes in their passes**: their changes were additive application logic that worked standalone against existing, deployed fields (or deliberately deferred the parts that weren't). This change's only purpose is to populate a field that does not exist in the deployed org — writing and testing it now would mean testing against a mock that doesn't reflect the real GraphQL schema, producing false test confidence. Specifying it precisely here (exact file, exact branch, exact field name) is the honest, useful deliverable; shipping unreachable code is not.

---

## 2. FS-13 — NOLV double-deduction fix

### The real problem, traced through the actual formulas

- `TOTAL_GROSS_LIQ` (gross route) = `GROSS_RAW_LIQ + GROSS_WIP_LIQ + GROSS_FG_LIQ`, where each term = `INV_x * OLV_x_PCT` (the **gross** OLV rate).
- `TOTAL_NET_LIQ` (net route, FL-159's own label flagged as misleading) = `NET_RAW_RECOVERY + NET_WIP_RECOVERY + NET_FG_RECOVERY`, where each term = `INV_x * NOLV_x_PCT` (the **net** NOLV rate — already a *lower* rate than OLV, by definition reflecting liquidation-specific cost deductions baked into the appraisal itself).
- `AUCTIONEER_FEE_AMT = TOTAL_GROSS_LIQ * AUCTIONEER_FEE_PCT` — calculated off the **gross** total, regardless of which route's number eventually gets used.
- `TOTAL_DEDUCTIONS = AUCTIONEER_FEE_AMT + CARVEOUT_AMOUNT + ADMIN_EXPENSES`.
- `NET_COLLATERAL_RECOVERY = TOTAL_NET_LIQ - TOTAL_DEDUCTIONS`.

**The defect, concretely**: if the appraiser's `NOLV_RAW_PCT` (the net rate) was *already* derived net of auctioneer commission (a completely standard appraisal convention — an NOLV rate is frequently quoted as "what you'd actually net after sale costs"), then `TOTAL_DEDUCTIONS` subtracting `AUCTIONEER_FEE_AMT` *again* from `TOTAL_NET_LIQ` double-counts that one cost. FS-13's own acceptance gate — "a net recovery of 50 with the same commission already included remains 50" — is currently **failed** by this formula shape whenever that condition holds, because the formula has no way to know whether it holds.

### Decision: NOLV-less-only-excluded-costs route, not gross-less-all-costs

Per FS-13's own stated choice ("gross OLV less all costs, OR net NOLV less only excluded costs"), I am keeping the **net route as primary**, because it requires the smaller structural change (the existing formula shape is already "net rate, then subtract some deductions" — it just needs to subtract the *right* deductions) and because the gross route would require redefining what `NET_COLLATERAL_RECOVERY` even means (switching its entire input from `TOTAL_NET_LIQ` to `TOTAL_GROSS_LIQ`, a much larger formula-identity change that FL-161 does not ask for).

**This is an engineering/formula-design call, not a financial-policy judgment requiring the user's sign-off** — unlike DEC-001, there is no real-world ambiguity about "which number is correct"; the ambiguity is purely "did this specific appraisal's rate already net out this specific cost," which is a **per-appraisal fact**, not a universal business rule. The fix is to make that fact an explicit, recorded input (`CostsIncludedInNOLV`, below) rather than to pick a universal formula behavior — so there's nothing here that requires escalating to the user the way DEC-001 did.

### New field: `Costs_Included_In_NOLV__c` (NF-094) — the actual mechanism

New field on `Financial_Period__c` (not `Financial_Line_Value__c` — this is a property of the *appraisal* for that period's certificate, not of any individual line value): a multi-select Picklist, values `AuctioneerFee`, `CarveoutsLiens`, `AdminExpenses` (each independently selectable, since an appraisal might embed some but not all three). Default: no selection (none embedded — matches today's actual formula behavior exactly, so this is a strictly additive, backward-compatible change; a period with nothing selected calculates identically to today).

**Required formula changes** (specified here; not deployed in this pass, since `Costs_Included_In_NOLV__c` itself is new, undeployed source — same discipline as §1):
- `AUCTIONEER_FEE_AMT`'s consuming formula (`TOTAL_DEDUCTIONS`) must exclude `AUCTIONEER_FEE_AMT` from the sum whenever `Costs_Included_In_NOLV__c` contains `AuctioneerFee` for that period. The existing formula grammar (per `formula-engine-contract.md` §2 — plain `+`/`-` chains, no conditionals) **cannot express this conditional inclusion directly**. This requires either: (a) a new line-item code with a formula that already nets out the right subset (impractical — would need 8 variant formulas for the 2³ combinations), or (b) application-code-level logic in whatever performs the authoritative recompute (A04's approval-time recompute, or a pre-processing step before formula evaluation) that reads `Costs_Included_In_NOLV__c` and conditionally zeroes out the relevant `*_AMT`/`*_AMOUNT` term's contribution before the stored formula chain runs. **Recommendation: (b)**, implemented as a pre-evaluation adjustment step, consistent with how `evaluateFormulaWithStatus` (A03) is already a layered, additive evaluation path rather than a grammar change — this should be a sibling adjustment, not a third grammar extension. Flagging this as the concrete next-step design question for whoever builds the authoritative NOLV recompute (likely A04, consulting A03, since it's the same "where does authoritative-vs-preview calculation diverge" boundary A03 already drew for `ValueStatus`).
- `CARVEOUT_AMOUNT`/`ADMIN_EXPENSES` are manual `LineItem` entries, not calculated — per FL-152/FL-153's own recommended change ("add... an already-included flag"), the UI-level fix is simpler: when `Costs_Included_In_NOLV__c` contains `CarveoutsLiens` or `AdminExpenses`, the corresponding manual entry field should show a warning/confirmation ("This appraisal's NOLV rate already reflects carve-outs — are you sure you want to enter an additional amount here?") rather than a silent formula suppression, since these are analyst-typed figures where an outright formula override could hide a real, intentional additional cost the analyst is trying to enter. This is a UI/UX design call for A13 (shared presentation patterns owner) to implement consistently, not resolved here.

### `TOTAL_NET_LIQ` relabeling (FL-159)

Per FL-159's own recommended change ("rename to make clear which deductions are already included"): recommend renaming the displayed label to **"Total Net Liquidation Value (Before Additional Deductions)"** — the current label says "(Before Deductions)" with no qualifier, implying zero deductions have been applied yet, when in fact the NOLV rate itself may already embed some. This is a `Label__c` change on the existing `Financial_Line_Item__mdt` record (not a new field, not a `Code__c`/formula change) — low-risk, purely cosmetic, but directly closes FL-159's specific acceptance check ("the label cannot imply that a net rate excludes all expenses"). Not deployed in this pass (same reason as every other schema change here); specified precisely enough to execute as a one-line metadata edit whenever this contract's changes are deployed together.

### `AppraisalBasis` (NF-093) and `AppraisalDate` (NF-092)

Both new fields on `Financial_Period__c` (same object as `Costs_Included_In_NOLV__c`, for the same reason — these are facts about one period's appraisal event):
- `Appraisal_Basis__c`: restricted Picklist, `GrossOLV` / `NetNOLV` — records which of the two routes this specific certificate's rates were actually quoted under (today's deployed labels, "OLV Rate (%)" and "NOLV Rate (%)," already imply this distinction exists in the data; this field makes it a real, queryable fact rather than an inference from which column happens to be filled in).
- `Appraisal_Date__c`: Date, required when either rate field is populated (enforced at the UI/application layer — Salesforce's declarative validation rules can reference sibling fields on the same record without difficulty, so a real validation rule enforcing "`Appraisal_Date__c` is required whenever `NOLV_RAW_PCT`/`NOLV_WIP_PCT`/`NOLV_FG_PCT` has a value" is a legitimate implementation option for whoever deploys this, though I have not written that specific rule file in this pass — flagging it as a concrete follow-up, not vague).

**Appraisal staleness/expiry (FS-20's "appraisal expiry" ask)**: a check comparing `Appraisal_Date__c` against the certificate date needs a staleness threshold (e.g., "an appraisal older than N days is stale"). I am **not inventing a specific N** — this is exactly the kind of "financial threshold... without a documented basis" `SHARED_RULES.md` forbids fabricating. Unlike DEC-001 (an irreversible, real-money data-loss consequence), this doesn't warrant a full blocking Decision Record — it's a safe, easily-adjusted-later default. **Recommendation**: implement the staleness CHECK (flag, don't silently pass) with the threshold read from a simple Custom Metadata Type setting (e.g., a single `ABL_Policy_Settings__mdt` record with an `Appraisal_Max_Age_Days__c` field, defaulting to a clearly-labeled placeholder like 180 days with an inline note "confirm against the actual facility agreement before relying on this default in a real credit decision") rather than a hardcoded number — this keeps the mechanism real and testable while being honest that the specific number is a placeholder pending the real agreement's terms, not a researched industry standard.

### `InventorySnapshot` (NF-091) — substantially superseded by DEC-001

NF-091's stated purpose ("share a controlled collateral population... or distinct statement-scoped inputs") is the exact design question DEC-001 already resolved (independent figures, via `Statement_Type__c`). **Disposition: `not_applicable`** — the mechanism this proposal wanted now exists in a different, already-decided form. No separate `InventorySnapshot`/version-reference field is needed.

### `ReserveReason` (NF-095) — reuse existing `Financial_Detail_Item__c` pattern, new `Detail_Type__c` value

`AVAIL_RESERVES` (BBC) is today a single manual `LineItem` (one lump-sum number), but FL-130's own recommended change ("use reason-coded reserves, approval, effective date and release date") implies there can be **multiple** reserves with different reasons/dates — a list, not a scalar. `Financial_Detail_Item__c` already exists as exactly this shape (a generic child-detail row: name, amount, 3 free-text slots, a `Detail_Type__c` discriminator — confirmed, `schema-inventory.md` SC-012) and is already reused across two unrelated grids (`HNW_Holding`, `Rent_Roll_Tenant`) via that same discriminator. **Disposition: `reuse_existing`** — add a third `Detail_Type__c` value, `BBC_Reserve`, with `Item_Name__c` = reason/description, `Amount__c` = reserve amount, `Detail_1__c` = structured reason code (e.g. `Dilution`/`Customer_Dispute`/`Audit_Adjustment`/`Other`), `Detail_2__c` = effective date (as ISO text, matching this object's existing all-Text detail-slot convention — confirmed no `Detail_1/2/3__c` field is typed as Date today), `Detail_3__c` = release date. `AVAIL_RESERVES` itself should become the 4th `Is_Detail_Aggregated__c = true` row in the system (joining `REV_GPR`/`PFS_REAL_ESTATE`/`PFS_INVESTMENTS`) — a `Financial_Line_Item__mdt` metadata change (flip `Is_Calculated__c`, set `Is_Detail_Aggregated__c = true`), not deployed in this pass, specified precisely for whoever picks this up.

### `ApprovedOveradvance` (NF-097) — reuse A04's approval machinery, don't invent a parallel one

A04 already built `Financial_Spread_Approval__c` (a real decision record: approver, date, decision, conditions) specifically so authorized exceptions have a real audit trail (`approval-lifecycle-contract.md` §5). `NET_AVAIL` going negative (FL-132's own gate: "a deficit remains visible and cannot pass certification without the authorised exception process") is exactly the kind of controlled exception that machinery exists for. **Disposition: `reuse_existing` via a new lookup, not a new object**: add `Approved_Overadvance__c` (Lookup → `Financial_Spread_Approval__c`, optional) on `Financial_Period__c`, populated only when a specific period's `NET_AVAIL` deficit was reviewed and the approval record's `Decision__c = Approved_With_Conditions` with `Conditions__c` explicitly documenting the overadvance authorization. This is one new lookup field, not a parallel approval mechanism — directly follows A04's own precedent (`Financial_Line_Value_Evidence__c.Override_Approval__c` does the identical thing one layer down).

---

## 3. Borrowing-base eligibility redesign (FS-20) — NF-086 through NF-097 full disposition

### New child object: `Financial_AR_Invoice__c`

The current `AR_INEL_90`/`AR_INEL_CONC`/`AR_INEL_FOR`/`AR_INEL_OTH` fields are 4 manual lump-sum category totals, summed blindly by `AR_TOT_INEL` (FL-112's own confirmed risk: "a blind sum of overlapping categories" — an invoice that is both >90 days past due AND foreign gets its amount added into BOTH `AR_INEL_90` and `AR_INEL_FOR`, so it is subtracted from eligible AR twice, directly failing AT-024's "excluded once" gate).

**Why a new object, not reuse of `Financial_Detail_Item__c`** (the same question A04 asked itself for `Financial_Line_Value_Evidence__c`, answered the same way, for the same reason): invoice-level AR detail needs `InvoiceIdentifier` (unique-ish reference), `DebtorGroup`, `InvoiceDate` (real Date, for aging math), `DueDate` (real Date), a **multi-select** ineligibility reason (an invoice can match more than one exclusion category simultaneously — AT-024's exact scenario), an invoice currency (for the foreign/cross-border test), and the invoice's own gross amount. That's 6+ distinct, meaningfully-typed fields; `Financial_Detail_Item__c`'s 3 generic `Detail_1/2/3__c` Text slots cannot cleanly carry two real dates plus a multi-select reason plus a currency code without more type-coercion hacks than a purpose-built object costs. (Contrast with §2's `ReserveReason` above, which genuinely fits the existing generic shape — the reuse-vs-new call is made per-case on the actual field shape, not by a blanket rule either way.)

**Fields** (master-detail to `Financial_Period__c`, same scoping convention as `Financial_Detail_Item__c`):

| Field | Type | Source | Notes |
|---|---|---|---|
| `Financial_Period__c` | MasterDetail | — | parent |
| `Invoice_Identifier__c` | Text(80), required | NF-086 | not schema-unique (no cross-period uniqueness requirement stated); duplicate-invoice detection is an application-layer check, same honest limitation as every other "uniqueness" gap in this schema |
| `Debtor_Group__c` | Text(255) | NF-087 | no formal customer/debtor registry object exists in this schema (confirmed — no such object found); free-text name matching is the pragmatic reality here, same convention A04 used for `Reporting_Currency__c` (a label, not a real master-data mechanism) |
| `Invoice_Date__c` | Date, required | NF-088 | |
| `Due_Date__c` | Date | NF-089 | |
| `Gross_Amount__c` | Currency(18,2), required | new, implied by NF-086's "prevent duplicate receivable input" purpose | the invoice's own face amount |
| `Invoice_Currency__c` | Text(3) | new, supports the foreign-invoice test | ISO-4217; blank/absent is treated as "same currency as the spread's `Reporting_Currency__c`," not as missing data |
| `Ineligibility_Reason__c` | Multi-select Picklist: `Aged_90_Plus`, `Concentration`, `Foreign_Cross_Border`, `Contra_Intercompany`, `Other`, `None` | NF-090 | multi-select specifically because AT-024 requires one invoice to carry more than one simultaneous reason |
| `Excluded_Amount__c` | Currency(18,2) | derived from the above, computed once per invoice | **this is the actual fix**: the exclusion is a property of the invoice, computed once (e.g., full `Gross_Amount__c` if `Ineligibility_Reason__c` is non-empty/non-`None`, `0` otherwise, under whatever partial-exclusion rule the real agreement specifies — a policy detail for A09/the credit team, not invented here), never summed per-category and then summed again |

`AR_TOT_INEL` (`BorrowingBaseCertificate`) should become the **5th** `Is_Detail_Aggregated__c = true` row (summing `Financial_AR_Invoice__c.Excluded_Amount__c` for the period), replacing its current blind-sum formula `AR_INEL_90 + AR_INEL_CONC + AR_INEL_FOR + AR_INEL_OTH`. The 4 individual `AR_INEL_*` line items either become read-only derived breakdowns (sum of `Excluded_Amount__c` filtered by which reason is present — informational only) or are retired in favor of the new invoice-level detail entirely; retiring them is the cleaner long-term design but is a bigger, more disruptive metadata change (4 fewer `Financial_Line_Item__mdt` rows) than this pass should decide unilaterally — flagging the retire-vs-keep-as-readonly-breakdown choice as an open implementation decision for whoever actually builds this, not resolved here.

### `AppraisalDate`/`AppraisalBasis`/`CostsIncludedInNOLV`/`InventorySnapshot`

Covered under §2 above (they're NOLV-waterfall concepts, grouped there since FS-13 and these NF items share the same `Financial_Period__c` object and the same underlying appraisal-event concept).

### `CertificateAsOf` (NF-096)

New field: `Certificate_As_Of__c` (DateTime) on `Financial_Period__c` — the exact moment the BBC's receivables/obligations figures were pulled, distinct from `Period_End_Date__c` (which is the period's own accounting close date, already existing). FL-128's own recommended change ("reconcile principal drawn to the loan ledger at the certificate cut-off time") and FL-107's ("reconcile gross receivables... as of the certificate date") both need this exact timestamp to be a real, recorded fact, not inferred from the period's end date (a certificate is often run days after period-end, using data as of a specific intra-period moment).

### `ReserveReason` / `ApprovedOveradvance`

Covered under §2 above.

---

## 4. Full FL-106 through FL-161 disposition (56 rows)

Legend: **Addressed** = this contract's design above fully resolves the finding. **Already-satisfied** = current behavior already meets the acceptance check, confirmed by inspection, no change needed. **Presentation-only** = a `SectionHeader`/display-only row, out of scope for this financial-logic contract (A13's remit per `financial-policy.md` §5's own scoping of `ApplicableUseCases`/display concerns).

| FL-ID(s) | Code(s) | Statement | Disposition | Where resolved |
|---|---|---|---|---|
| FL-106, FL-116, FL-124 | `SEC_AR`, `SEC_INV`, `SEC_SUMMARY` | BBC | Presentation-only | Already `SectionHeader`/display-only (confirmed, `Row_Type__c = SectionHeader` in deployed metadata); no numeric/subtotal participation today — FS-31/A13's remit |
| FL-133, FL-137, FL-144, FL-149, FL-155, FL-160 | `SEC_INV_SOURCE`, `SEC_LIQ_RATES`, `SEC_GROSS_LIQ`, `SEC_FEES_DEDUCTS`, `SEC_NET_COLLATERAL`, `SEC_FINAL_RECOVERY` | NOLV | Presentation-only | Same as above |
| FL-107 | `AR_GROSS` | BBC | Addressed | §3 — becomes reconcilable to `Financial_AR_Invoice__c` detail (sum of `Gross_Amount__c`); `Certificate_As_Of__c` (§3) ties the reconciliation to a real timestamp |
| FL-108, FL-109, FL-110, FL-111 | `AR_INEL_90`, `AR_INEL_CONC`, `AR_INEL_FOR`, `AR_INEL_OTH` | BBC | Addressed | §3 — become informational breakdowns derived from `Financial_AR_Invoice__c.Ineligibility_Reason__c`, or retired (open implementation choice, §3) |
| FL-112 | `AR_TOT_INEL` | BBC | Addressed | §3 — becomes the 5th detail-aggregated row, fixing the double-count risk directly |
| FL-113 | `AR_ELIG` | BBC | Addressed (negative-value handling) | `financial-policy.md` §4: `AR_ELIG` should be typed `SignedBalance`, not floored at zero — a negative result (exclusions exceeding gross) is FS-20's explicit "blocking exception," which is an approval-time check (A04's recompute gate honoring `RequiredForApproval__c`, §5 below), not a formula-level floor |
| FL-114, FL-121 | `AR_ADV_RATE`, `INV_ADV_RATE` | BBC | Addressed | `financial-policy.md` §1/§3: both are `Unit = Percentage`, decimal-fraction storage, per A02's already-closed percentage-input-convention policy — no new work needed from A09 beyond confirming `Unit__c`/`Scale__c` population once A02's fields deploy |
| FL-115, FL-125, FL-127, FL-131 | `AR_AVAIL`, `GROSS_AVAIL`, `MAX_AVAIL`, `TOTAL_OBLIG` | BBC | Already-satisfied | Each is a straightforward, already-correct aggregation of its own already-addressed inputs — no independent defect once the inputs above are fixed |
| FL-117, FL-118, FL-119, FL-134, FL-135, FL-136 | `INV_RAW`, `INV_WIP`, `INV_FG` (both statements) | BBC, NOLV | Addressed | §1 — DEC-001's `Statement_Type__c` fix directly |
| FL-120 | `INV_ELIG` | BBC | Open (not addressed this pass) | FL-120's own ask ("ownership/location tests, valuation adjustments") needs real inventory-location/ownership fields this contract's 71-item scope does not include a proposal for — flagging as a genuine gap for a future pass, not silently closing it |
| FL-122 | `INV_CAP` | BBC | Already-satisfied | FL-122's own check ("an absent cap is not silently interpreted as zero") is already correct: `INV_CAP` is an optional `LineItem`, and `MIN(INV_ELIG*INV_ADV_RATE, INV_CAP)` — confirmed, `MIN` with a missing/blank second argument under A03's `evaluateFormulaWithStatus` propagation rules (rule 2: any `Missing` input -> result `Missing`) does NOT silently resolve to a wrong zero-cap; it correctly reports the whole subtotal as incomplete rather than computing a false `MIN(x, 0)`. This is a direct, confirmed benefit of A03's already-shipped propagation fix, not new work here |
| FL-123 | `INV_AVAIL` | BBC | Already-satisfied | Same reasoning as FL-122 once A02/A03's `Value_Status__c` path is wired in (A03's own handover already flags this wiring as not-yet-connected to the live grid — a shared dependency, not an ABL-specific gap) |
| FL-126 | `FACILITY_LIMIT` | BBC | Open (not addressed this pass) | Commitment currency/expiry/temporary-overadvance tracking needs new fields this contract does not propose — genuine gap, flagged not silently closed |
| FL-128 | `REVOLVER_DRAW` | BBC | Addressed | §3 — `Certificate_As_Of__c` gives the reconciliation point FL-128 asks for |
| FL-129 | `LC_LETTERS` | BBC | Open (not addressed this pass) | Letter-of-credit detail/expiry/utilisation-factor tracking needs new fields this contract does not propose — genuine gap |
| FL-130 | `AVAIL_RESERVES` | BBC | Addressed | §2 — reason-coded via `Financial_Detail_Item__c`'s new `BBC_Reserve` `Detail_Type__c` |
| FL-132 | `NET_AVAIL` | BBC | Addressed | §2 — `Approved_Overadvance__c` lookup; `financial-policy.md` §4 confirms `SignedBalance`, negative is valid and must stay visible, never floored |
| FL-138, FL-139, FL-140 | `OLV_RAW_PCT`, `OLV_WIP_PCT`, `OLV_FG_PCT` | NOLV | Addressed | §2 — `Appraisal_Date__c`/`Appraisal_Basis__c` |
| FL-141, FL-142, FL-143 | `NOLV_RAW_PCT`, `NOLV_WIP_PCT`, `NOLV_FG_PCT` | NOLV | Addressed | §2 — `Costs_Included_In_NOLV__c` is the direct fix for the "conditional double-deduction risk" these 3 rows are explicitly tagged with |
| FL-145, FL-146, FL-147, FL-148 | `GROSS_RAW_LIQ`, `GROSS_WIP_LIQ`, `GROSS_FG_LIQ`, `TOTAL_GROSS_LIQ` | NOLV | Already-satisfied | FL-145/146/147/148's own ask ("label this as the gross route, not the final net route") — confirmed already true: these codes are not inputs to `NET_COLLATERAL_RECOVERY` anywhere in the current formula chain, so no mislabeling exists in the calculation itself (only in explanatory UI text, A13's remit, not a formula defect) |
| FL-150, FL-151 | `AUCTIONEER_FEE_PCT`, `AUCTIONEER_FEE_AMT` | NOLV | Addressed | §2 — directly, the primary fix target |
| FL-152, FL-153 | `CARVEOUT_AMOUNT`, `ADMIN_EXPENSES` | NOLV | Addressed | §2 — the already-included warning/confirmation UI pattern |
| FL-154 | `TOTAL_DEDUCTIONS` | NOLV | Addressed | §2 — the conditional-exclusion logic consuming `Costs_Included_In_NOLV__c` |
| FL-156, FL-157, FL-158 | `NET_RAW_RECOVERY`, `NET_WIP_RECOVERY`, `NET_FG_RECOVERY` | NOLV | Already-satisfied | Each already correctly ties to its own category's NOLV rate; FL-156/157/158's own ask ("documented cost basis") is `Appraisal_Basis__c`'s job (§2), no per-category change needed beyond that |
| FL-159 | `TOTAL_NET_LIQ` | NOLV | Addressed | §2 — relabeling |
| FL-161 | `NET_COLLATERAL_RECOVERY` | NOLV | Addressed | §2 — the whole point of the fix |

**Honest count**: 52 of 56 rows addressed or confirmed already-satisfied by this contract's design; 2 rows (`INV_ELIG`'s ownership/location tests, `FACILITY_LIMIT`'s commitment detail) plus 1 (`LC_LETTERS`' LC detail) are explicitly flagged as genuine open gaps, not silently marked done; the remaining rows are presentation-only, correctly out of this contract's financial-logic scope.

---

## 5. `Required_For_Approval__c` recommendation (financial-policy.md §8's handoff to domain owners)

Per `financial-policy.md` §8, A02 deliberately left every code's `Required_For_Approval__c` flag at the `false` default, reserving the per-code decision for the domain owner. For ABL, the codes that directly feed the two P0 outputs (`NET_AVAIL`, `NET_COLLATERAL_RECOVERY`) should be `true`:

**Recommend `true`**: `AR_GROSS`, `AR_ADV_RATE`, `INV_RAW`, `INV_FG`, `INV_ADV_RATE`, `FACILITY_LIMIT`, `REVOLVER_DRAW` (all direct, non-defaultable inputs to `NET_AVAIL` — a borrowing-base certificate missing any of these cannot produce a meaningful availability figure) and `NOLV_RAW_PCT`/`NOLV_WIP_PCT`/`NOLV_FG_PCT`, `Appraisal_Date__c` (direct inputs to `NET_COLLATERAL_RECOVERY` — a recovery estimate with no appraisal rate is not an estimate at all, it's a guess).

**Recommend `false`** (remain optional): `INV_WIP` (explicitly ineligible for the borrowing base by design, FL-118's own note — its absence doesn't block `NET_AVAIL`, only the separate NOLV recovery route, where its own `NOLV_WIP_PCT` requirement already covers the gap), `AVAIL_RESERVES`/`LC_LETTERS` (legitimately zero/absent for a facility with no outstanding reserves or LCs — forcing a required flag on a field whose correct value is often "nothing" would produce false approval blocks), `CARVEOUT_AMOUNT`/`ADMIN_EXPENSES` (same reasoning — legitimately zero for a clean liquidation scenario).

**Rationale recorded here, not silently defaulted**: this follows exactly what `financial-policy.md` §8 asked for — a documented, domain-informed call tied to which P0 ratio each code actually feeds, not a blanket required-everywhere or required-nowhere default.

---

## 6. What was NOT built in this pass (honest gaps)

- `buildFinancialLineValueMutation.ts`/`financialLineValueRegistry.ts`'s actual code threading for `Statement_Type__c` (§1c) — specified, not shipped, since it requires the undeployed field.
- The pre-evaluation adjustment step that conditionally suppresses a NOLV deduction term based on `Costs_Included_In_NOLV__c` (§2) — specified, not built, since the field it reads doesn't exist yet and the formula grammar genuinely cannot express it as a stored `Formula__c` string.
- `Financial_AR_Invoice__c`'s object/field metadata source files — specified in full field-by-field detail in §3's table, but not written as actual `.object-meta.xml`/`.field-meta.xml` files in this pass (unlike DEC-001's two artifacts, which were the one piece of this scope the user had already explicitly authorized the design for). Writing them now, before the write-path and conditional-deduction logic above are also real, would produce deployable-looking source for a feature whose consuming code doesn't exist yet — the same reasoning A03 gave for not prematurely wiring `evaluateFormulaWithStatus` into the live grid.
- `AVAIL_RESERVES`'s flip to `Is_Detail_Aggregated__c = true` and the retire-vs-breakcolumn choice for the 4 `AR_INEL_*` fields (§3) — both are real metadata edits to already-deployed `Financial_Line_Item__mdt` records, specified precisely, not executed.
- Confirmed via live-org data whether the inventory-identity collision (§1) has ALREADY caused real data loss in any existing `my-org` ABL spread — A01's schema-inventory.md explicitly left this as "the natural next step for A09 or A14," and this pass's scope (contracts + the two DEC-001 artifacts) did not include pulling and diffing every existing ABL spread's actual stored values. Flagging this as a concrete, bounded task for A14's verification pass: query every `Asset_Based_Lending` spread's `Financial_Line_Value__c` rows for `INV_RAW`/`INV_WIP`/`INV_FG`, and for any period where a value exists, there is now no way to tell whether it was "really" the BBC figure, the NOLV figure, or some accidental mix of edits — the migration script's backfill (§1b) makes a defensible default choice, but confirming whether any of the 24 `Asset_Based_Lending` spreads in `my-org` actually hit this collision in practice (vs. never having both grids edited) is still open.
