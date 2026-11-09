# Data Load Plan: Testing Every Financial Spreading Feature

This is a manual test script, not an automated one. None of the 5 newest features (LBO Waterfall, Borrowing Base Certificate, CRE Rent Roll/NOI, CRE Construction Drawdown) are reachable from the "New Spread" dialog in the app — it only offers Business (Account) and Guarantor (Contact) spreads. To exercise the other four, you create the underlying Salesforce records directly, then open the resulting spread from its record Id (or from "Recent spreads" on the Financial Spreading home tile).

**Before you start:**

1. Deploy all metadata first, including the schema changes from this work session (the new `Location__c` field, the updated `Exactly_One_Subject` validation rule, the 36 backfilled LBO `Financial_Line_Item__mdt` records, and the fixed CMT files):
   ```bash
   sf project deploy start --source-dir force-app --target-org <alias>
   sf org assign permset --name Spreadsheet_Workbench_Access --target-org <alias>
   ```
2. **Re-fetch the GraphQL schema and rebuild** — the UI Bundle's `.graphql` query files now select `Location__c` on `Financial_Spread__c`, which only exists in the schema after the metadata deploy above:
   ```bash
   cd force-app/main/default/uiBundles/sfspreadsheet
   npm run graphql:schema
   npm run graphql:codegen
   npm run build
   ```
   Then redeploy (`sf project deploy start --source-dir force-app --target-org <alias>` again picks up the rebuilt UI Bundle output too, since it's under `force-app`).
3. You'll need the Id of at least one existing `Account` and one existing `Contact` in the org (any will do, for the Business/Guarantor cases) — the Account also needs a reasonably plausible EBITDA-sized business for the LBO/BBC cases, since you'll enter financials against it. For the CRE cases you need a `Location` record — if none exists, create one first (`sf data create record --sobject Location --values "Name='123 Main St Office Building'" --target-org <alias>`).

Every record-creation command below uses `sf data create record`. Swap in `sf data import bulk` with a CSV if you prefer bulk-loading many periods/values at once — the field names are the same either way.

---

## 1. Business spread (Account) — Income Statement / Balance Sheet / Key Ratios

Already reachable from the UI today (`Financial Spreading` tile → search the Account → New Spread), so this is here for completeness, not because it's untested.

**What to check:**
- Create the spread via the UI; confirm it auto-creates 3 periods (current year + 2 prior).
- Enter Net Revenue, COGS, Operating Expenses, D&A on the Income Statement; confirm Gross Profit and Net Income recompute live.
- Enter Cash, AR, Inventory, Fixed Assets, AP, LT Debt, Equity on the Balance Sheet; confirm Total Assets / Total Liabilities / Total Liabilities and Equity recompute.
- Confirm Key Ratios (DSCR, Current Ratio, Debt-to-Equity) show real "x"-suffixed numbers once both statements have data.
- Toggle Common-size (%) view and Variance view; confirm both render correctly.
- Delete a period via the trash icon in its column header; confirm the confirmation dialog appears and the period + its values disappear after confirming.
- Undo/redo an edit before it autosaves.

---

## 2. Guarantor spread (Contact) — Personal Financial Statement

Also reachable from the UI today. **What to check:** same as above, scoped to the PFS statement (Cash, Real Estate, Investments, Mortgages, Other Liabilities) and Key Ratios (only DSCR/Current Ratio/Debt-to-Equity apply — they'll show "—" since PFS has no IS/BS codes to resolve, which is correct, not a bug).

---

## 3. Leveraged Buyout spread (Account) — LBO Cash Flow / Debt Schedule / Returns Waterfall

This is the deepest chain in the app: Cash Flow feeds the Debt Schedule's cash-sweep math, which feeds the Returns Waterfall's Net Debt, which feeds MOIC and Sponsor IRR.

### Create the spread

```bash
sf data create record --sobject Financial_Spread__c --target-org <alias> --values \
  "Account__c='<ACCOUNT_ID>' Spread_Label__c='Test LBO Spread' Statement_Category__c='Leveraged_Buyout' Status__c='Draft'"
```
Note the returned Id as `<SPREAD_ID>`.

### Create periods

Create at least 2 periods — an entry period and an exit period several years later, so MOIC/IRR have a real holding period to annualize over (IRR needs the *years between period end dates*, not just "2 periods exist"):

```bash
sf data create record --sobject Financial_Period__c --target-org <alias> --values \
  "Financial_Spread__c='<SPREAD_ID>' Period_Label__c='Year 0' Period_End_Date__c='2024-12-31' Period_Type__c='Historical' Sequence__c='1'"
# note the Id as <PERIOD_0_ID>

sf data create record --sobject Financial_Period__c --target-org <alias> --values \
  "Financial_Spread__c='<SPREAD_ID>' Period_Label__c='Year 5' Period_End_Date__c='2029-12-31' Period_Type__c='Projected' Sequence__c='2'"
# note the Id as <PERIOD_5_ID>
```

### Enter values

Every `Financial_Line_Value__c` record needs `Financial_Period__c`, `Line_Item_Code__c`, `Value__c`. The pattern is identical for every cell — only the three values below change:

```bash
sf data create record --sobject Financial_Line_Value__c --target-org <alias> --values \
  "Financial_Period__c='<PERIOD_ID>' Line_Item_Code__c='<CODE>' Value__c='<AMOUNT>'"
```

**LBO_CashFlow** editable codes (enter on both periods for a meaningful FCF trend): `REV`, `EBITDA`, `LESS_CAPEX`, `LESS_NWC`, `LESS_TAXES`.
Calculated (don't enter — verify instead): `FCF_UNLEVERED`.

**LBO_DebtSchedule** editable codes, entered on `<PERIOD_0_ID>` (opening balances) — `REVOLVER_BEG_BAL`, `REVOLVER_DRAW_PAYDOWN`, `REVOLVER_INTEREST`, `TLA_BEG_BAL`, `TLA_MANDATORY_AMORT`, `TLA_SWEEP_PAYDOWN`, `TLA_INTEREST`, `TLB_BEG_BAL`, `TLB_MANDATORY_AMORT`, `TLB_SWEEP_PAYDOWN`, `TLB_INTEREST`, `MEZZ_BEG_BAL`, `MEZZ_PIK_INTEREST`, `MEZZ_CASH_PAYDOWN`. A simple all-zero/no-debt scenario is fine for a first test (every `*_END_BAL` should then read 0, and `TOTAL_DEBT_ENDING` should read 0) — enter at least one non-zero tranche to confirm the math, e.g. `TLA_BEG_BAL=5000000`, `TLA_MANDATORY_AMORT=250000`, `TLA_SWEEP_PAYDOWN=0` → `TLA_END_BAL` should compute to `4750000`.
Calculated (verify, don't enter): `REVOLVER_END_BAL`, `TLA_END_BAL`, `TLB_END_BAL`, `MEZZ_END_BAL`, `TOTAL_MANDATORY_AMORT`, `TOTAL_CASH_INTEREST`, `FCF_POST_MANDATORY`, `TOTAL_DEBT_ENDING`.

**LBO_ReturnsWaterfall** editable codes, entered on `<PERIOD_5_ID>` (the exit period — exit valuation only makes sense at the end of the hold): `EXIT_EBITDA`, `EXIT_MULTIPLE`, `PLUS_CASH`, `ENTRY_EQUITY` (this one can go on `<PERIOD_0_ID>` or `<PERIOD_5_ID>`, doesn't matter which — the formula only reads it by code, not by period-specific logic beyond the normal cell lookup).
Calculated (verify): `ENTERPRISE_VAL` (= `EXIT_EBITDA * EXIT_MULTIPLE`), `LESS_TOTAL_DEBT` (= `LBO_DebtSchedule.TOTAL_DEBT_ENDING` for the same period), `NET_DEBT`, `ENDING_EQUITY`, `MOIC`, `SPONSOR_IRR`.

**What to check:**
- `ENTERPRISE_VAL` shows a real dollar figure, not "—" (this specific formula — `EXIT_EBITDA * EXIT_MULTIPLE` — was completely broken before this session's fixes; confirm it's not blank).
- `LESS_TOTAL_DEBT` on the exit period matches `TOTAL_DEBT_ENDING` from the Debt Schedule for the same period (cross-statement reference).
- `MOIC` renders with an "x" suffix (e.g. "2.11x"), not as currency.
- `SPONSOR_IRR` renders as a percentage (e.g. "14.9%"), not blank, and only on the exit period — the entry period's IRR will likely show a large negative/odd percentage, which is expected (there's no real "exit" to annualize at that period).
- Delete the exit period and confirm MOIC/IRR correctly go blank (no stale cached values).

---

## 4. Asset-Based Lending spread (Account) — Borrowing Base Certificate

```bash
sf data create record --sobject Financial_Spread__c --target-org <alias> --values \
  "Account__c='<ACCOUNT_ID>' Spread_Label__c='Test ABL Spread' Statement_Category__c='Asset_Based_Lending' Status__c='Draft'"
# note <SPREAD_ID>

sf data create record --sobject Financial_Period__c --target-org <alias> --values \
  "Financial_Spread__c='<SPREAD_ID>' Period_Label__c='Week of 2026-01-05' Period_End_Date__c='2026-01-05' Period_Type__c='Historical' Sequence__c='1'"
# note <PERIOD_ID> — Period_Type__c must be Historical/Interim/Projected (no separate "Weekly" value exists; "Historical" is the correct choice for a dated monitoring snapshot)
```

**BorrowingBaseCertificate** editable codes: `AR_GROSS`, `AR_INEL_90`, `AR_INEL_CONC`, `AR_INEL_FOR`, `AR_INEL_OTH`, `AR_ADV_RATE` (decimal, e.g. `0.85` for 85%), `INV_RAW`, `INV_WIP`, `INV_FG`, `INV_ADV_RATE` (decimal), `INV_CAP`, `FACILITY_LIMIT`, `REVOLVER_DRAW`, `LC_LETTERS`, `AVAIL_RESERVES`.

A worked example that exercises both the multiplication fix and the overadvance warning:
```
AR_GROSS = 500000, AR_INEL_90 = 50000, AR_ADV_RATE = 0.85
INV_RAW = 40000, INV_FG = 20000, INV_ADV_RATE = 0.5, INV_CAP = 25000
FACILITY_LIMIT = 300000, REVOLVER_DRAW = 290000
```
Expected: `AR_TOT_INEL = 50000`, `AR_ELIG = 450000`, `AR_AVAIL = 382500` (450000 × 0.85 — this exact formula used to silently add instead of multiply). `INV_ELIG = 60000`, `INV_AVAIL = 25000` (60000 × 0.5 = 30000, capped at `INV_CAP`). `GROSS_AVAIL = 407500`, `MAX_AVAIL = 300000` (capped at `FACILITY_LIMIT`), `TOTAL_OBLIG = 290000`, `NET_AVAIL = 10000` (positive — no overadvance yet).

**What to check:**
- `AR_ADV_RATE`/`INV_ADV_RATE` display as "85.0%"/"50.0%", not as currency.
- `AR_AVAIL`/`INV_AVAIL` show the real multiplied values above, not the old (wrong) addition result.
- `NET_AVAIL` shows black/normal text while positive.
- Now raise `REVOLVER_DRAW` to `310000` (exceeding `MAX_AVAIL`) and confirm `NET_AVAIL` goes negative (`-10000`) and the cell turns red/bold — this is the new overadvance warning styling.

---

## 5. CRE property spread (Location) — Rent Roll / NOI + Key Ratios

```bash
sf data create record --sobject Financial_Spread__c --target-org <alias> --values \
  "Location__c='<LOCATION_ID>' Spread_Label__c='Test CRE NOI Spread' Statement_Category__c='Business' Status__c='Draft'"
# note <SPREAD_ID> — Statement_Category__c is just the denormalized label here; the Location__c lookup is what actually routes this to CRE_NOI_Statement via Spread_Subject_Mapping__mdt

sf data create record --sobject Financial_Period__c --target-org <alias> --values \
  "Financial_Spread__c='<SPREAD_ID>' Period_Label__c='FY2026' Period_End_Date__c='2026-12-31' Period_Type__c='Historical' Sequence__c='1'"
# note <PERIOD_ID>
```

**CRE_NOI_Statement** editable codes: `REV_GPR`, `REV_REIMB`, `REV_OTHER`, `VAC_CREDIT`, `CONCESS`, `EXP_TAX`, `EXP_INS`, `EXP_UTIL`, `EXP_MAINT`, `EXP_MGMT`, `EXP_GA`, `CAP_REPLACE`, `CAP_TI`, `CAP_LC`, `CAP_EX`.

For the Key Ratios (`CRE_DSCR`, `DEBT_YIELD`, `CAP_RATE`, `OER`) to show real numbers instead of "—", this spread's loaded statements must also include a Balance Sheet with `LT_DEBT` and `FIXED_ASSETS` populated — but `CRE_NOI_Statement`'s Spread_Subject_Mapping doesn't include `BalanceSheet` by default. **This is expected**: those three cross-statement ratios (`CRENOI.NOI / BS.LT_DEBT` etc.) will show "—" for a Location spread today unless you also create a `Financial_Line_Value__c` for `LT_DEBT`/`FIXED_ASSETS` against a period on this same spread (the formula doesn't care which statement a code "belongs to" at the data layer, only that a value exists for that code+period) — enter them anyway as a test of the cross-statement resolution itself, even though there's no visible Balance Sheet grid to enter them through normally:
```bash
sf data create record --sobject Financial_Line_Value__c --target-org <alias> --values \
  "Financial_Period__c='<PERIOD_ID>' Line_Item_Code__c='LT_DEBT' Value__c='2000000'"
sf data create record --sobject Financial_Line_Value__c --target-org <alias> --values \
  "Financial_Period__c='<PERIOD_ID>' Line_Item_Code__c='FIXED_ASSETS' Value__c='15000000'"
```

Worked example:
```
REV_GPR = 1200000, REV_REIMB = 150000, REV_OTHER = 20000
VAC_CREDIT = 60000, CONCESS = 10000
EXP_TAX = 180000, EXP_INS = 40000, EXP_UTIL = 90000, EXP_MAINT = 70000, EXP_MGMT = 55000, EXP_GA = 25000
```
Expected: `REV_GROSS = 1370000`, `EGI = 1300000`, `TOTAL_OPEX = 460000`, `NOI = 840000`. With `LT_DEBT=2000000`/`FIXED_ASSETS=15000000` above: `CRE_DSCR = 0.42x`, `DEBT_YIELD = 42.0%`, `CAP_RATE = 5.6%`, `OER = 0.35x` (OER is dimensionless, correctly "x"-suffixed, not a percent).

**What to check:**
- `DEBT_YIELD`/`CAP_RATE` display as percentages, not with the "x" suffix KeyRatios normally uses, and not multiplied by an extra 100 (this was a real bug: the formula used to bake `* 100` directly into a ratio-formatted calculation).
- `NOI`/`NCF` compute correctly from the section totals.

---

## 6. CRE construction loan spread (Location) — Drawdown Schedule

Reuse the same `Location__c` from #5, or create a second `Location` for a cleaner test.

```bash
sf data create record --sobject Financial_Spread__c --target-org <alias> --values \
  "Location__c='<LOCATION_ID>' Spread_Label__c='Test Construction Drawdown' Statement_Category__c='Business' Status__c='Draft'"
# note <SPREAD_ID>

sf data create record --sobject Financial_Period__c --target-org <alias> --values \
  "Financial_Spread__c='<SPREAD_ID>' Period_Label__c='Draw #1' Period_End_Date__c='2026-02-15' Period_Type__c='Historical' Sequence__c='1'"
# note <DRAW_1_ID>

sf data create record --sobject Financial_Period__c --target-org <alias> --values \
  "Financial_Spread__c='<SPREAD_ID>' Period_Label__c='Draw #2' Period_End_Date__c='2026-03-15' Period_Type__c='Historical' Sequence__c='2'"
# note <DRAW_2_ID>
```

This is the one feature whose merged logic (`PREV_PERIOD()`-based cumulative roll-forward) had **zero end-to-end test coverage** before this session beyond pure-function unit tests — this is its first real exercise.

**CRE_Construction_Drawdown** editable codes: `HC_SITE`, `HC_CONC`, `HC_MASON`, `HC_MEP`, `HC_FIN`, `SC_ARCH`, `SC_PERMIT`, `SC_LEGAL`, `SC_DEV`, `RES_HARD`, `RES_SOFT`, `RES_INT`, `RETAIN_RATE` (decimal, e.g. `0.10` for 10%).

Draw #1 values:
```
HC_SITE = 200000, HC_CONC = 150000, HC_MASON = 100000, HC_MEP = 80000, HC_FIN = 0
SC_ARCH = 50000, SC_PERMIT = 20000, SC_LEGAL = 15000, SC_DEV = 10000
RES_HARD = 30000, RES_SOFT = 10000, RES_INT = 5000
RETAIN_RATE = 0.10
```
Expected: `HC_TOTAL = 530000`, `SC_TOTAL = 95000`, `RES_TOTAL = 45000`, `TOTAL_COST = 670000`, `RETAIN_HOLD = 67000` (670000 × 0.10 — this exact formula used to divide by a stray extra 100 on top of the already-decimal rate), `NET_DRAW = 603000`, `CUMUL_DRAW = 603000` (no prior period, so it's just this period's own `NET_DRAW`).

Draw #2 values — smaller follow-up draw:
```
HC_SITE = 0, HC_CONC = 0, HC_MASON = 50000, HC_MEP = 40000, HC_FIN = 20000
SC_ARCH = 0, SC_PERMIT = 0, SC_LEGAL = 5000, SC_DEV = 5000
RES_HARD = 10000, RES_SOFT = 5000, RES_INT = 2000
RETAIN_RATE = 0.10
```
Expected: `TOTAL_COST = 137000`, `RETAIN_HOLD = 13700`, `NET_DRAW = 123300`, `CUMUL_DRAW = 726300` (= Draw #1's `603000` + this draw's `123300` — confirms `PREV_PERIOD(CUMUL_DRAW)` is actually pulling Draw #1's value forward, not just computing in isolation).

**What to check:**
- `RETAIN_HOLD` is exactly 10% of `TOTAL_COST` on both draws, not off by a factor of 100.
- `CUMUL_DRAW` on Draw #2 equals Draw #1's `CUMUL_DRAW` plus Draw #2's own `NET_DRAW` — the actual proof that cross-period roll-forward works.
- Delete Draw #1 and confirm Draw #2's `CUMUL_DRAW` recomputes to just its own `NET_DRAW` (no longer adding a now-deleted prior period) rather than erroring or showing a stale cached total.

---

## Known gaps this plan does not cover (by design, not oversight)

- **No UI path exists** to create a Leveraged_Buyout, Asset_Based_Lending, or Location-subject spread — every section above after #2 requires direct record creation. Adding a category/subject picker to the "New Spread" dialog is a real UI gap, tracked separately, not fixed by this data-load plan.
- **Location spreads show both CRE_NOI_Statement and CRE_Construction_Drawdown statement types unconditionally** — there's no per-category narrowing for Location the way Account narrows by `Leveraged_Buyout`/`Asset_Based_Lending`/default. Sections 5 and 6 above will each show *both* grids regardless of which one you're testing; that's expected today, not a bug in this plan.
- **LBO's cash-sweep waterfall is not automated** — `TLA_SWEEP_PAYDOWN`/`TLB_SWEEP_PAYDOWN`/`REVOLVER_DRAW_PAYDOWN` are plain editable inputs, not calculated from available free cash flow. You enter them by hand in section 3; the app does not compute "how much should sweep to debt given this period's FCF."
- **No conditional cell coloring exists for LBO's leverage ratio** (Debt/EBITDA green/yellow/red thresholds from the original LBO spec) — only BBC's overadvance warning (section 4) was built.
- **No read-only summary cards** (Facility Limit / Cumulative Draws / Remaining Commitment) exist at the top of the Construction Drawdown grid — you read `CUMUL_DRAW` directly from the grid instead.
