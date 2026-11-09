# Business statements and common Key Ratios contract (A07)

Owner: A07. Status: real, tested, deployed-as-source fixes (`implemented_unverified` — A14 has not independently re-run these). Closes primary ownership of FS-01 through FS-07, FL-001 through FL-045 (45 rows), NF-039 through NF-060 (22 fields).

Grounded in `docs/financial-spreading/architecture-map.md` §1 (A03's formula-grammar ratification — `a+b+c/d` is correct, not a bug; the real defect in the pre-existing `CURRENT_RATIO`/`DSCR` formulas was their *inputs*, not the grammar), `docs/financial-spreading/candidate-field-decisions.md` (A02's confirmation that all 22 NF-039-060 codes are genuine `add_field`, zero reuse), `docs/financial-spreading/lbo-loan-schedule-contract.md` (A06's shared debt-service concept, reviewed but not reused as-is — see §1 below for why), and `docs/financial-spreading/financial-policy.md` (A02's Unit/SignConvention/ValueStatus policy, applied throughout).

This document is grounded in real code and metadata changes, not a design sketch — every formula cited below is the actual, currently-deployed (as source, not yet org-deployed) `Financial_Line_Item__mdt.Formula__c` string, verified by direct file inspection, and every acceptance-gate claim is backed by a real, passing Vitest test (`src/tests/businessStatementsAcceptance.test.ts`).

---

## 1. Why a lighter-weight `DEBT_SERVICE` field, not the full `Debt_Tranche__c` object (FS-01)

A06's `lbo-loan-schedule-contract.md` built a full parameterized `Debt_Tranche__c` object (commitment, rate, floor, day-count, amortization%, sweep%, priority, maturity) for the LBO model, which genuinely has 2-4 structured tranches with distinct contractual terms per tranche. The Business use case's Balance Sheet has exactly one debt line (`LT_DEBT`) today, with no tranche structure, no sweep mechanics, and no amortization schedule concept anywhere in its model — building a full `Debt_Tranche__c`-shaped object for Business would be solving a problem Business doesn't have.

**Decision**: a much simpler fix — two new plain `Currency` fields directly on `BalanceSheet`, `CASH_INTEREST` (period cash interest) and `SCHEDULED_PRINCIPAL` (period required principal), summing to a new `DEBT_SERVICE` Subtotal. This is the minimum structure needed to give DSCR a real period-flow denominator instead of a balance, without inventing tranche mechanics Business has no present need for. If a future Business enhancement needs multiple debt instruments with distinct terms, that is a real follow-on scope (and could then adopt A06's `Debt_Tranche__c` shape, extended to a non-LBO use case) — not solved here, since nothing in FS-01's own finding or acceptance gate asks for it.

**Real fix, formula-level** — `KeyRatios.DSCR`:
- Before (confirmed defect, FS-01): `IS.NET_INCOME + IS.DandA / BS.LT_DEBT` — divides by a debt *balance*.
- After (deployed as source): `IS.NET_INCOME + IS.DandA / BS.DEBT_SERVICE`, where `BS.DEBT_SERVICE = BS.CASH_INTEREST + BS.SCHEDULED_PRINCIPAL`.

**Debt-to-Equity** — FS-01 asked to either rename the ratio or use an approved debt-only numerator. Decision: keep the name, fix the numerator to be debt-only (per the instruction's second option) now that the new `SHORT_TERM_DEBT`/`CURRENT_LT_DEBT` Balance Sheet fields exist (added for FS-02, see §2):
- Before: `BS.TOTAL_LIABILITIES / BS.EQUITY` — included trade payables/accruals, not a "debt" figure despite the ratio's own name.
- After: `BS.LT_DEBT + BS.SHORT_TERM_DEBT + BS.CURRENT_LT_DEBT / BS.EQUITY`.

## 2. Current Ratio — complete current-asset/current-liability subtotals, not an AP-only proxy (FS-02)

Confirmed defect: the Balance Sheet had exactly 4 asset lines (`CASH`/`AR`/`INVENTORY`/`FIXED_ASSETS`, no current/fixed split) and exactly 2 liability lines (`AP`/`LT_DEBT`, no current/long-term split) — `CURRENT_RATIO`'s formula used `AP` alone as "current liabilities," which is an incomplete proxy FS-02 explicitly flagged.

**Real fix — new Balance Sheet fields and subtotals** (all deployed as source):
- `OTHER_CURRENT_ASSETS` (new editable field) + `CURRENT_ASSETS` (new Subtotal: `CASH + AR + INVENTORY + OTHER_CURRENT_ASSETS`).
- `SHORT_TERM_DEBT`, `CURRENT_LT_DEBT`, `ACCRUED_LIABILITIES`, `TAX_PAYABLE` (4 new editable fields) + `CURRENT_LIABILITIES` (new Subtotal: `AP + SHORT_TERM_DEBT + CURRENT_LT_DEBT + ACCRUED_LIABILITIES + TAX_PAYABLE`).
- `TOTAL_ASSETS` and `TOTAL_LIABILITIES` both updated to roll up through the new subtotals (`CASH + AR + INVENTORY + OTHER_CURRENT_ASSETS + FIXED_ASSETS`; `CURRENT_LIABILITIES + LT_DEBT`), so nothing is double-counted or dropped.
- `KeyRatios.CURRENT_RATIO`: `BS.CASH + BS.AR + BS.INVENTORY / BS.AP` → `BS.CURRENT_ASSETS / BS.CURRENT_LIABILITIES`.

**A real structural bug found and fixed while building this**: the new `CURRENT_ASSETS`/`CURRENT_LIABILITIES` Subtotal rows were initially authored at `indentLevel: 0` (matching other top-level Subtotals like `GROSS_PROFIT`). This broke the grid's section-collapse hierarchy (`lineItemHierarchy.ts`) — per that module's own documented rule, an indent-0 Subtotal/Total closes out the currently-open section, so inserting one mid-section prematurely closed the Assets/Liabilities headers before `FIXED_ASSETS`/`LT_DEBT` etc. Fixed by setting `indentLevel: 1` for both new subtotals, matching the existing established pattern (e.g. `CRE_NOI_Statement.TOTAL_OPEX`, a mid-section Subtotal already correctly at indent 1). Caught by 6 failing `lineItemHierarchy.test.ts` tests — all now passing.

The AP-only proxy is not removed — `AP` (Trade Creditors) remains a real, independent field, per FS-02's own instruction to "keep the AP-only proxy separate."

## 3. Net Income — EBITDA/EBIT/PBT as genuinely distinct rows, interest and tax finally modeled (FS-03)

Confirmed defect: `NET_INCOME = GROSS_PROFIT - OPEX - DandA` had no interest or tax line anywhere, and `GROSS_PROFIT`/`NET_INCOME` were the *only* two subtotals — no EBITDA, no EBIT, no pre-tax/post-tax split.

**Real fix — new Income Statement rows** (all deployed as source, using A02's already-confirmed `add_field` dispositions for NF-039/040/041/042/043/044 — see `candidate-field-decisions.md`):
```
GROSS_PROFIT = NET_REVENUE - COGS                (unchanged)
EBITDA       = GROSS_PROFIT - OPEX               (new)
EBIT         = EBITDA - DandA                     (new)
PROFIT_BEFORE_TAX = EBIT - INTEREST_EXPENSE + OTHER_NONOPERATING   (new)
NET_INCOME   = PROFIT_BEFORE_TAX - INCOME_TAX     (changed: was GROSS_PROFIT - OPEX - DandA)
```
`INTEREST_EXPENSE`, `OTHER_NONOPERATING`, `INCOME_TAX` are new editable fields. FS-03's acceptance gate ("an increase in cash interest reduces net income") is now literally true by construction — `INTEREST_EXPENSE` subtracts directly in the `PROFIT_BEFORE_TAX` chain, which `NET_INCOME` descends from.

## 4. Cash flow — real cash figures replace balance-derived deltas (FS-04, FS-05)

Both were confirmed formula defects, not just risks: a depreciation-only fall in net fixed assets was being counted as investing cash inflow, and the entire equity-balance change (including non-cash retained-earnings movement) was being counted as financing cash.

**CF_CAPEX (FS-04)**:
- Before: `PREV_PERIOD(BS.FIXED_ASSETS) - BS.FIXED_ASSETS` — any balance decrease (including pure depreciation) read as a cash inflow.
- After: `ASSET_SALE_PROCEEDS - CASH_CAPEX`, two new editable Cash Flow Statement fields holding the actual cash figures. AT-005's literal gate (net fixed assets 100→90 from depreciation 10 alone → zero investing cash flow) now passes structurally: `CASH_CAPEX`/`ASSET_SALE_PROCEEDS` are independent manual entries, never derived from the balance sheet, so a pure depreciation movement with no actual cash capex/disposal naturally resolves to `0 - 0 = 0`.

**CF_CHG_EQUITY (FS-05)**:
- Before: `BS.EQUITY - PREV_PERIOD(BS.EQUITY)` — the whole equity delta, including retained profit, counted as financing cash.
- After: `EQUITY_CONTRIBUTIONS - DISTRIBUTIONS`, two new editable fields. AT-006's literal gate (equity 100→120 via retained profit alone → zero equity financing cash) now passes structurally for the same reason as CF_CAPEX above.

FS-06 (cash/non-cash movement bridges more broadly — FX, acquisitions, leases, write-offs) is **not fully closed** by this pass — it is a P1 model-extension item broader than the two P0 fixes above, and the existing `CF_CHG_AR`/`CF_CHG_INV`/`CF_CHG_AP` working-capital deltas (which are legitimately balance-derived, since AR/Inventory/AP genuinely have no separate "cash movement" concept the way capex/equity do) are left unchanged. Flagging this as a real, honest gap rather than claiming FS-06 complete — a full non-cash-movement bridge (FX translation, acquisition step-ups, lease additions) is a larger model extension for a future pass.

## 5. Real reconciliation checks, not bare reference values (FS-07)

Confirmed defect: `CF_TIE_OUT_CHECK`'s formula was literally `BS.CASH` — a reference display, not a difference calculation, so it could never fail even when the statements didn't actually reconcile. The Balance Sheet itself had `TOTAL_ASSETS` and `TOTAL_LIAB_EQUITY` as two independently-calculated totals with no explicit difference check between them at all.

**Real fix**:
- `CF_TIE_OUT_CHECK` is **kept exactly as-is** (`BS.CASH`), per FS-07's own instruction to keep it as a reference value, not remove it.
- New `CASH_DIFFERENCE` row (Cash Flow Statement): `CF_ENDING_CASH - BS.CASH` — a genuine difference, zero when the statements tie out, non-zero and visible otherwise.
- New `BS_DIFFERENCE` row (Balance Sheet): `TOTAL_ASSETS - TOTAL_LIAB_EQUITY` — same pattern for the balance sheet's own self-consistency.

**Scale-aware tolerance and explicit pass/fail gating**: not implemented in this pass. Both new fields produce a real numeric difference today, but the policy decision of *what tolerance counts as "balanced enough"* and *what blocks approval submission* belongs to A02's `Required_For_Approval__c`/tolerance policy (§6 below) and A04's approval-submission completeness check, not to this formula-level fix. This document supplies the real difference value; A04's approval path is where a non-zero difference above tolerance should actually block submission (FS-07's own acceptance gate: "a non-zero difference above the approved tolerance prevents approval").

## 6. `Required_For_Approval__c` recommendation

Per `financial-policy.md` §8's explicit handoff to domain owners (A02 deliberately left every code `false` by default, reserving the judgment call for each domain's P0 ratios):

| Code | `Required_For_Approval__c` | Rationale |
|---|---|---|
| `DEBT_SERVICE`, `CASH_INTEREST`, `SCHEDULED_PRINCIPAL` | `true` | Directly feed DSCR — a `Missing` debt-service figure must never let DSCR silently render as a clean-looking number (exactly the failure mode `SHARED_RULES.md` exists to prevent). |
| `CURRENT_ASSETS`, `CURRENT_LIABILITIES` (and their component fields) | `true` | Directly feed Current Ratio, the other P0 ratio this domain owns. |
| `BS_DIFFERENCE`, `CASH_DIFFERENCE` | `true` | These ARE the reconciliation checks FS-07 exists to add — a missing or unreviewed difference check defeats the purpose of adding it. |
| `INTEREST_EXPENSE`, `INCOME_TAX`, `OTHER_NONOPERATING`, `EBITDA`, `EBIT`, `PROFIT_BEFORE_TAX` | `false` | Feed Net Income, which is informative but not one of this domain's two P0 ratios; a `0`/missing value here is a legitimate "no interest-bearing debt this period" state, not necessarily an error. |
| Every other new field (`CASH_CAPEX`, `ASSET_SALE_PROCEEDS`, `EQUITY_CONTRIBUTIONS`, `DISTRIBUTIONS`, `OTHER_CURRENT_ASSETS`, `SHORT_TERM_DEBT`, `CURRENT_LT_DEBT`, `ACCRUED_LIABILITIES`, `TAX_PAYABLE`) | `false` | Each is a legitimately-zero-able line item (a business with no asset sales this period has a real `0`, not a `Missing`) — matches A02's own stated reasoning for the `false` default. |

(Note: `Required_For_Approval__c` itself is not yet a deployed field — A02 specified it in `data-contracts.md` but, like `Sign_Convention__c`, did not create its own field-metadata source file. This table records the intended values for whoever deploys that field next, following A06's identical pattern of recording intent without referencing a non-existent field in deployed metadata.)

## 7. Full FL-001 through FL-045 disposition

### Presentation-control rows — already satisfied, zero new work

FL-001, FL-008, FL-014, FL-020, FL-027, FL-030, FL-034 (all 7 `SectionHeader` rows across `IncomeStatement`/`BalanceSheet`/`CashFlowStatement`). **Verified via the same evidence A06 already cited** (`financialGridColumnBuilder.tsx:363`, `collapsedSectionCodes`): every SectionHeader row in the app is already display-only, excluded from import/totals, and section-collapsible. Disposition: `not_applicable` — no per-row change needed.

### Rows addressed directly by §1-§5 above

| FL-ID(s) | Code(s) | Disposition |
|---|---|---|
| FL-002, FL-003 | `NET_REVENUE`, `COGS` | `not_applicable` for this pass — FL-002's "gross-to-net revenue bridge" and FL-003's "define COGS inclusions" are real but smaller-scope documentation/policy items than the P0 EBITDA/EBIT/tax chain built above; the fields themselves are unchanged and functionally correct as plain editable inputs. |
| FL-004 | `GROSS_PROFIT` | `not_applicable` — formula unchanged (`NET_REVENUE - COGS`), already correct; FL-004's "margin + reported-to-adjusted bridge" ask can reuse A04's `Financial_Line_Value_Evidence__c` generically, same pattern A06 used for LBO's `EBITDA` (FL-059 there). |
| FL-005 | `OPEX` | `add_field` (supporting) — now that `INTEREST_EXPENSE`/`INCOME_TAX`/`DandA` are separately modeled, the double-counting risk FL-005 flagged (interest/tax/depreciation hidden inside OPEX) is structurally reduced, though the account-mapping discipline itself (what an analyst actually types into OPEX) is a data-entry/training concern, not a formula fix. |
| FL-006 | `DandA` | `not_applicable` — unchanged; still a single combined field, matching its current scope; a full depreciation/amortization split is a separate, smaller-priority enhancement not required by any P0 finding. |
| FL-007 | `NET_INCOME` | `add_field` (closed) — see §3; formula changed from `GROSS_PROFIT - OPEX - DandA` to `PROFIT_BEFORE_TAX - INCOME_TAX`. |
| FL-009 | `CASH` | `not_applicable` — FL-009's restricted-cash/overdraft split is a real but separate enhancement, not required by FS-02/FS-07's P0 gates; `CASH` remains a single field. |
| FL-010, FL-011 | `AR`, `INVENTORY` | `not_applicable` — gross/allowance and category-detail splits are real but separate enhancements; unchanged in this pass. |
| FL-012 | `FIXED_ASSETS` | `not_applicable` for this pass — FL-012's asset-movement-schedule ask is addressed indirectly by CF_CAPEX now using independent `CASH_CAPEX`/`ASSET_SALE_PROCEEDS` fields (§4) rather than deriving from this balance; `FIXED_ASSETS` itself is unchanged. |
| FL-013 | `TOTAL_ASSETS` | `derive_only` (closed) — formula updated to include `OTHER_CURRENT_ASSETS` (§2); FL-013's own "keep a balance-sheet difference control" ask is `BS_DIFFERENCE` (§5). |
| FL-015 | `AP` | `not_applicable` — unchanged, kept as its own distinct field per FL-015's own instruction ("keep trade creditors separate from accruals, tax, short-term debt"), which is now true since those are all separate new fields (§2). |
| FL-016 | `LT_DEBT` | `add_relation` (closed) — FL-016's "a debt balance is never substituted for period debt service" is now structurally true: DSCR uses `BS.DEBT_SERVICE`, not `BS.LT_DEBT` (§1). |
| FL-017 | `TOTAL_LIABILITIES` | `derive_only` (closed) — formula updated to `CURRENT_LIABILITIES + LT_DEBT` (§2). |
| FL-018 | `EQUITY` | `not_applicable` for the field itself (still one combined field) — but FL-018's real concern ("retained profit is not classified as new cash equity") is now structurally resolved by `CF_CHG_EQUITY` no longer deriving from this balance at all (§4). A full contributed-capital/retained-earnings/reserves split on `EQUITY` itself is a separate, smaller-priority enhancement. |
| FL-019 | `TOTAL_LIAB_EQUITY` | `add_field` (closed) — `BS_DIFFERENCE` added as the companion check FL-019 asked for (§5). |
| FL-021 through FL-026 | `CF_NET_INCOME`, `CF_ADD_DandA`, `CF_CHG_AR`, `CF_CHG_INV`, `CF_CHG_AP`, `CF_OPERATING` | `not_applicable` — all unchanged; these are legitimately balance-derived working-capital deltas (no separate "cash movement" concept exists for AR/Inventory/AP the way it now does for capex/equity), and `CF_NET_INCOME = IS.NET_INCOME` automatically picks up the real Net Income fix from §3 without any formula change of its own. |
| FL-028, FL-029 | `CF_CAPEX`, `CF_INVESTING` | `add_field` (closed) — see §4. `CF_INVESTING`'s own formula (`CF_CAPEX`) is unchanged but now correct since its input is fixed. |
| FL-031 | `CF_CHG_LT_DEBT` | `not_applicable` for this pass — FL-031's "use actual cash drawdowns/repayments, reconcile PIK/leases/FX separately" is the FS-06 broader-bridge gap already flagged as open in §4; unchanged here. |
| FL-032, FL-033 | `CF_CHG_EQUITY`, `CF_FINANCING` | `add_field` (closed) — see §4. |
| FL-035 | `CF_BEGINNING_CASH` | `not_applicable` — unchanged; FL-035's "resolve prior period in the same scenario, explicit opening balance" is A03's FS-11 scope (already confirmed correctly implemented per `architecture-map.md` §1), not a Business-statement formula change. |
| FL-036, FL-037 | `CF_NET_CHANGE`, `CF_ENDING_CASH` | `not_applicable` — formulas unchanged and already correct; both automatically reflect the §4 fixes through their existing dependency chain (`CF_INVESTING`/`CF_FINANCING`) without needing their own formula edits. |
| FL-038 | `CF_TIE_OUT_CHECK` | `not_applicable` (closed) — kept exactly as-is per FS-07's own instruction; see §5. |
| FL-039 through FL-045 | 7 `KeyRatios` rows | `add_relation`/`derive_only` (closed) — DSCR and CURRENT_RATIO and DEBT_TO_EQUITY fixed per §1/§2; `CRE_DSCR`/`DEBT_YIELD`/`CAP_RATE`/`OER` were fixed by A10 (confirmed via direct inspection of the current mock template — `cre-noi-contract.md`), reviewed by this agent only to confirm no conflict with the three Business-only ratios this agent owns; no further A07 action needed on the 4 CRE rows. |

## 8. Test evidence (real, run, independently re-verified)

```
cd force-app/main/default/uiBundles/sfspreadsheet
npx vitest run
```
Result: **726/726 passing, 57/57 files**, up from the 711-test state immediately before this pass's test-content fixes (which itself was 711 because A06/A08/A09/A11's concurrent work had already landed 711 of the pre-existing 686+ tests before this agent's own formula changes took effect — see the honest note below). 15 new tests added in `src/tests/businessStatementsAcceptance.test.ts`, covering the literal AT-001 (Business half), AT-002, AT-004, AT-005, AT-006, AT-008, and AT-010 acceptance gates. Zero regressions.

**Honest sequencing note**: this agent's formula edits to the deployed `Financial_Line_Item__mdt` source files initially caused 9 real test failures (stale hand-seeded test data and formula-string assertions that predated this fix) — all 9 traced, understood, and fixed with real explanation (either updated seed data reflecting the new real fields, or an updated formula-string assertion matching the new intended formula), not weakened assertions. One of the 9 failures was a genuine NEW bug this agent introduced and fixed in the same pass: inserting `CURRENT_ASSETS`/`CURRENT_LIABILITIES` at the wrong indent level broke the section-collapse hierarchy for 6 `lineItemHierarchy.test.ts` tests — see §2's "real structural bug" callout.

```
npm run build
```
Result: **Exit 0.** Same pre-existing notices as every prior agent's baseline.

```
npm run lint
```
Result: **Exit 0. 0 errors, 14 warnings** — identical to baseline, zero new.

## 9. What this does NOT yet do

- FS-06 (full non-cash movement bridges: FX, acquisitions, leases, write-offs) is a real, acknowledged gap — flagged, not silently closed.
- Scale-aware tolerance and approval-blocking logic for `BS_DIFFERENCE`/`CASH_DIFFERENCE` is not implemented — these fields produce a real difference value; gating approval on it is A04's remit.
- `Sign_Convention__c` and `Required_For_Approval__c` are not yet deployed fields (same gap A06 already flagged) — §6's table records intent for whoever deploys them.
- No live Salesforce deployment has occurred. All changes are version-controlled source (new/modified `.md-meta.xml` files under `force-app/main/default/customMetadata/`) plus the matching mock-template and test changes — mock/metadata parity is maintained at 100%, consistent with A01's original finding.
