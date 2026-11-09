# Guarantor cash-flow and holdings contract (A08)

Owner: A08. Status: real schema source written (undeployed) + real, tested calculation code shipped (the pure-function core; grid/UI wiring is a separate, not-yet-done follow-up pass — see "What this does NOT yet do"). Closes primary ownership of FS-21, FL-046 through FL-055, NF-061 through NF-068.

Grounded in `schema-inventory.md` SC-012 (confirmed: `Financial_Detail_Item__c` has no uniqueness constraint; `Item_Name__c`/`Amount__c` are server-required) and `architecture-map.md` §6 (confirmed: the flat `DetailItem` shape has none of NF-061-068's concepts). Built on `financial-policy.md`'s Unit/SignConvention/ValueStatus policy throughout. Does not redo A01's discovery; specifies and implements the fix.

---

## 1. The current PFS schema (unchanged, for reference)

`PersonalFinancialStatement` today: `PFS_CASH`, `PFS_REAL_ESTATE` (detail-aggregated), `PFS_INVESTMENTS` (detail-aggregated), `PFS_TOTAL_ASSETS`, `PFS_MORTGAGES`, `PFS_OTHER_LIAB`, `PFS_TOTAL_LIAB`, `PFS_NET_WORTH`. No income/cash-flow section exists at all — this is a genuinely new statement section, not a modification.

## 2. New Personal Financial Statement section: personal cash flow (FS-21's core ask)

Six new `Financial_Line_Item__mdt` rows, all `Statement_Type__c = PersonalFinancialStatement`, written as real source (undeployed) under `force-app/main/default/customMetadata/`:

| Code | Label | Row type | Kind | Formula |
|---|---|---|---|---|
| `PFS_CASHFLOW_HEADER` | Personal Cash Flow | SectionHeader | display-only | — |
| `PFS_ANNUAL_INCOME` | Annual Personal Income | LineItem | editable | — |
| `PFS_ANNUAL_LIVING_EXPENSE` | Less: Annual Living Expenses | LineItem | editable | — |
| `PFS_ANNUAL_PERSONAL_TAX` | Less: Annual Personal Tax | LineItem | editable | — |
| `PFS_DEBT_SERVICE` | Less: Scheduled Personal Debt Service | LineItem | **detail-aggregated** (4th detail-aggregated code in the whole system, alongside `REV_GPR`/`PFS_REAL_ESTATE`/`PFS_INVESTMENTS`) | — |
| `PFS_NET_CASHFLOW` | Net Personal Cash Flow | Total | calculated | `PFS_ANNUAL_INCOME - PFS_ANNUAL_LIVING_EXPENSE - PFS_ANNUAL_PERSONAL_TAX - PFS_DEBT_SERVICE` |

**`PFS_DEBT_SERVICE` is detail-aggregated, not editable**, deliberately: FS-21's own warning is "do not treat net worth as repayment cash flow," and the companion risk is a lump-sum debt-service figure that silently drifts from what the itemized mortgages (§4 below) actually say. Summing from the real `Mortgage_Detail` rows (via the new `totalPersonalDebtService` function, §5) makes the two numbers structurally unable to disagree, the same reasoning `REV_GPR`/`PFS_REAL_ESTATE` already use for their own aggregates.

**Net worth is explicitly NOT income** — `PFS_NET_WORTH`'s own formula is completely untouched by this section; `PFS_NET_CASHFLOW` is a new, separate total living in its own section, satisfying FS-21's literal instruction not to conflate the two.

## 3. NF-061 through NF-064: holding-detail fields (ownership, valuation, encumbrance, liquidity)

Four new fields on `Financial_Detail_Item__c` (real source, undeployed, under `force-app/main/default/objects/Financial_Detail_Item__c/fields/`):

| Field | Type | Source | Meaningful for | Notes |
|---|---|---|---|---|
| `Ownership_Share__c` | Percent(5,2) | NF-061 | `HNW_Holding`, `Mortgage_Detail` | Raw percentage (50 = 50%), matching `Financial_Assumption__c`'s existing native-Percent convention (NOT `Financial_Line_Value__c`'s separate decimal-fraction convention — that convention is specific to the generic `Value__c` container field, not every percent field in the schema). Null = sole ownership/liability (100%), the implicit default every existing row already has. |
| `Valuation_Date__c` | Date | NF-062 | `HNW_Holding` | As-of date for the holding's `Amount__c`. |
| `Encumbered_Amount__c` | Currency | NF-063 | `HNW_Holding` | Portion of `Amount__c` pledged/secured/restricted. See §6's double-deduction rule. |
| `Liquidity_Adjustment_Percent__c` | Percent(5,2) | NF-064 | `HNW_Holding` | Haircut to reach eligible/available-liquidity value. Same raw-percentage convention as `Ownership_Share__c`. |

NF-065/066/067 (AnnualPersonalIncome/AnnualLivingExpense/AnnualPersonalDebtService) are **not** `Financial_Detail_Item__c` fields despite the backlog filing them under "Guarantor / holding detail" — they're the three new editable `Financial_Line_Item__mdt` LineItem codes in §2 (`PFS_ANNUAL_INCOME`/`PFS_ANNUAL_LIVING_EXPENSE`/`PFS_DEBT_SERVICE`). The backlog's own object-area tagging was a loose grouping label, not a literal field-placement instruction; placing these as statement-level line items (parallel to every other PFS row) rather than as three more detail-item columns is the correct reuse of the existing pattern, not a deviation from it.

## 4. FL-052: itemized mortgage/loan detail — new `Mortgage_Detail` value

A fourth value added to `Financial_Detail_Item__c.Detail_Type__c`'s restricted picklist: `Mortgage_Detail` (joining `Rent_Roll_Tenant`, `HNW_Holding`, and A06's `SponsorCashFlow`, added additively — no existing value's meaning changed). Three new supporting fields, all meaningful only on a `Mortgage_Detail` row:

| Field | Type | Notes |
|---|---|---|
| `Outstanding_Balance__c` | Currency | The loan's current principal balance. Deliberately separate from `Amount__c` — on a `Mortgage_Detail` row, `Amount__c` carries the ANNUAL PAYMENT (the figure `PFS_DEBT_SERVICE` sums), following the existing "`Amount__c` is whatever aggregates into the parent total" convention; overloading `Amount__c` with two different meanings (payment vs. balance) would have been wrong. |
| `Maturity_Date__c` | Date | The loan's maturity. |
| `Secured_Property__c` | Lookup → `Financial_Detail_Item__c` (self) | Optional link to the specific `HNW_Holding` row this loan is secured against, for the same period. Optional, not required — a mortgage may be recorded before its collateral property is itemized, or secured by an asset outside this PFS entirely. |

**Explicitly deferred, not solved**: FL-052's acceptance check ("loan exposure reconciles with the property schedule") would need checking that every `Mortgage_Detail`'s `Outstanding_Balance__c` total agrees with the spread-level `PFS_MORTGAGES` lump-sum figure. This pass does not build that reconciliation — `PFS_MORTGAGES` and the new itemized `Mortgage_Detail` rows can coexist inconsistently until something enforces agreement between them (the same kind of two-sources-of-truth risk A02/A09 already flagged for `Spread_Subject_Mapping__mdt` vs. client-side narrowing). Flagging this explicitly as a known gap rather than silently leaving it unaddressed.

## 5. The double-deduction rule (FS-21's explicit warning, FL-048's acceptance gate)

**The rule, stated once, precisely**: a mortgage's secured debt is counted in full exactly ONCE — in `PFS_TOTAL_LIAB` (via `PFS_MORTGAGES` or, once wired, the itemized `Mortgage_Detail` total). `Encumbered_Amount__c` on the corresponding `HNW_Holding` row is **informational only** — it changes what that ONE holding's *own* net-equity figure looks like (gross value minus what's pledged against it), but it must **never** be independently re-subtracted a second time from a portfolio-level total. `PFS_NET_WORTH`'s formula (`PFS_TOTAL_ASSETS - PFS_TOTAL_LIAB`) is completely unchanged by this feature. Only the new `PFS_ADJUSTED_NET_WORTH` metric (§7) is allowed to use `Encumbered_Amount__c`-derived figures, and even there, only as a *liquidity-focused* haircut layered on top of (not instead of) the existing liability subtraction — never a second deduction of the same dollar.

This rule is enforced in code, not just documented: `netEquityForHolding()` and `eligibleLiquidityForHolding()` (§8) operate strictly at the single-holding level and are never summed into anything that also subtracts `PFS_TOTAL_LIAB` a second time.

## 6. DEC-004: joint liability allocation — a real open decision, not guessed

**A08 does NOT invent a joint-mortgage liability-splitting rule.** Whether a 50%-owner's share of a JOINT mortgage's annual payment is 50% of the payment (proportional) or the FULL payment (joint-and-several, as many real mortgage notes actually work) is a legal/credit-policy question this pass cannot answer from engineering judgment alone. See **[decisions/DEC-004-joint-liability-allocation.md](decisions/DEC-004-joint-liability-allocation.md)**, raised for the user, same discipline as DEC-001.

**What was built regardless of that decision**: `Ownership_Share__c` on a `Mortgage_Detail` row is a plain configurable input, not a hardcoded assumption — `totalPersonalDebtService()` applies whatever share is recorded (null = 100%, matching every other ownership-share field's convention in this contract). The shipped default behavior (proportional) is clearly documented as a default pending DEC-004, not presented as the only possible or already-settled answer.

## 7. Adjusted net worth and contingent exposure (FL-054/FL-055, NF-068)

Two more new `Financial_Line_Item__mdt` rows:

| Code | Label | Kind | Formula |
|---|---|---|---|
| `PFS_CONTINGENT_EXPOSURE` | Contingent Obligations (Guarantees, etc.) | **detail-aggregated** | — (sums `Guarantee_Detail` rows, §9) |
| `PFS_ADJUSTED_NET_WORTH` | Adjusted Net Worth (incl. Contingent) | calculated | `PFS_NET_WORTH - PFS_CONTINGENT_EXPOSURE` |

`PFS_ADJUSTED_NET_WORTH` is a strictly additive new metric sitting alongside the unchanged `PFS_NET_WORTH` — FL-055's "keep reported net worth; add adjusted net worth... as a separate metric" instruction, satisfied literally, not by replacing the original. **Negative net worth, and negative adjusted net worth, are both preserved, not floored** — `PFS_NET_WORTH`/`PFS_ADJUSTED_NET_WORTH` are `SignedBalance` per `financial-policy.md` §4, consistent with that policy's own explicit example ("any net-worth figure" can legitimately be negative).

## 8. NF-068 / contingent-exposure duplicate prevention (FS-21/AT-026's literal gate)

A fifth `Detail_Type__c` value: `Guarantee_Detail`, with one new field, `Guaranteed_Exposure__c` — a Lookup to `Opportunity` (reusing the exact stable-reference pattern `Financial_Spread__c.Related_Opportunity__c` already established, rather than a free-text borrower name that could silently drift). This is what makes duplicate detection possible at all: comparing "same guarantor + same `Guaranteed_Exposure__c`" is reliable; comparing free-text borrower names is not.

`findDuplicateGuaranteedExposures()` (src/editing/guarantorHoldings.ts) flags exactly the case FS-21/AT-026 describe — the SAME guarantor's guarantee of the SAME exposure entered twice (whether on one spread or re-entered on a second Guarantor spread for the same individual) — and explicitly does **not** flag two different guarantors backing the same exposure, which is ordinary, legitimate co-guarantee structuring, not an error. This check is cross-spread by design (it takes a `guarantorSpreadId` per record) — running it correctly requires a query across every Guarantor spread in the org, which is downstream integration work (likely A13's exception-queue feature, FS-31), not something this pure function performs itself.

## 9. Real, tested calculation code (not just contracts)

`src/editing/guarantorHoldings.ts` (new file, pure functions, no store/grid/Salesforce access — matching A06's `lboDebtSchedule.ts`/`lboSponsorReturns.ts` convention exactly):

- `ownershipAdjustedValue` — FL-047's gate (only the guarantor's applicable ownership share enters adjusted liquidity).
- `netEquityForHolding` / `eligibleLiquidityForHolding` — FL-048/FL-049's gates (gross-vs-net distinct; pledged holdings visible but excluded from available liquidity; floors at zero, never negative "available" liquidity).
- `totalPersonalDebtService` — feeds `PFS_DEBT_SERVICE`, applies DEC-004-pending ownership-share allocation.
- `adjustedNetWorth` — FL-055's gate, preserves negative values.
- `totalContingentExposure` / `findDuplicateGuaranteedExposures` — §7/§8 above.

### Test evidence (real, run, not claimed)

```
cd force-app/main/default/uiBundles/sfspreadsheet
npx vitest run
```
Result: **Test Files: 56 passed (56). Tests: 707 passed (707).** (Prior baseline immediately before this pass: 638 — the gap also includes concurrent additions from sibling forks A06/A09 running in parallel this same wave, not exclusively this contract's own 15 new tests in `guarantorHoldings.test.ts` plus 3 new tests in `detailItemSaveCoordinator.test.ts`; re-run independently by A00 to confirm the final combined count, not asserted here as this agent's number alone.)

```
npm run build
```
Result: **Exit 0.** Same pre-existing zod/v4 Rollup notices and chunk-size advisory as every prior pass's documented baseline — nothing new.

```
npm run lint
```
Result: **Exit 0. 0 errors, 14 warnings** — identical count to every prior pass's documented baseline. Zero new warnings introduced.

## 10. Duplicate holding-row prevention (SC-012's confirmed gap, same mechanism A05 specified)

`Financial_Detail_Item__c` has no server-side uniqueness constraint on `(Item_Name__c, Target_Line_Item_Code__c, Financial_Period__c)` (confirmed, SC-012) — the exact gap `concurrency-contract.md` §8 already designed a fix for, naming this file's own `buildDetailItemSavePlan`/`isReadyToCreate` as the place to implement it. **Implemented, not just designed**: `findDuplicateSiblingName()` in `detailItemSaveCoordinator.ts` compares the synthetic row's `Item_Name__c` (trimmed, case-insensitive) against every already-loaded sibling for the same target code; `DetailItemSavePlan` gained a `duplicateOfSiblingId` field, and a Create is withheld whenever a collision is found, mirroring `financialSaveCoordinator.ts`'s existing `blockedCells` pattern. This closes A05's own explicitly-deferred item, benefiting every `Financial_Detail_Item__c` consumer (Rent Roll tenants, HNW holdings, and this contract's new Mortgage/Guarantee detail rows alike), not just the Guarantor domain.

**Not yet done**: surfacing `duplicateOfSiblingId` as a visible inline message on the synthetic row (the UI-layer half of this fix) — the data/logic layer is real and tested; the visual affordance telling the user WHY their row isn't saving is a small follow-up for whoever wires `DetailItemList.tsx`'s rendering next.

## What this does NOT yet do

- No UI renders the new `PFS_CASHFLOW_HEADER` section, the `Mortgage_Detail`/`Guarantee_Detail` detail-item columns, or any of the new `Financial_Detail_Item__c` fields — `FIELD_METADATA_BY_DETAIL_TYPE` in `DetailItemList.tsx` is untouched; wiring the new `Detail_Type__c` values into that map, plus the per-type column sets they need (Ownership/Encumbered/Liquidity for `HNW_Holding`; Balance/Maturity/Secured-Property for `Mortgage_Detail`; Guaranteed-Exposure for `Guarantee_Detail`), is the next concrete integration task.
- `evaluateRowForPeriod`'s detail-aggregation path (`financialGridColumnBuilder.tsx`) sums plain `Amount__c` for any `Is_Detail_Aggregated__c` code today — it does not yet apply `Ownership_Share__c` to `PFS_REAL_ESTATE`/`PFS_INVESTMENTS`'s existing aggregation, nor does it know to aggregate `Mortgage_Detail` rows' `Amount__c` into `PFS_DEBT_SERVICE` specifically (as opposed to summing every detail row regardless of type, which would double-count). This is a real, scoped code change for whoever wires this contract into the live grid — not attempted in this pass, since it touches the shared `evaluateRowForPeriod` function every other use case's detail-aggregation also depends on, and deserved its own careful, isolated pass rather than being bundled in under this contract's time budget.
- No metadata was deployed to any org. `Financial_Detail_Item__c.Detail_Type__c`'s new values and all 7 new fields exist only as version-controlled source.
