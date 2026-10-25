# Use Case: Leveraged Buyout Spread (Account)

Exercises the LBO Cash Flow, LBO Debt Schedule, and LBO Returns Waterfall — unlevered free cash flow → multi-tranche debt paydown → sponsor MOIC/IRR. No Income Statement, Balance Sheet, or Key Ratios render for this category.

**Not reachable with real data from the UI's search-driven flow alone** — the New Spread dialog lets you pick "Leveraged Buyout (LBO)" as a category, but you still have to enter every value by hand once the spread is created; there's no seed data. This plan creates everything directly.

## Before you start

```bash
sf project deploy start --source-dir force-app
sf org assign permset --name Spreadsheet_Workbench_Access
```

## 1. Create the Account

```bash
sf data create record --sobject Account --values "Name='Ironclad Industrial Holdings'"
```

Note the Id as `<ACCOUNT_ID>`.

## 2. Create the spread

```bash
sf data create record --sobject Financial_Spread__c --values \
  "Account__c='<ACCOUNT_ID>' Spread_Label__c='Ironclad - LBO Waterfall (5-Year Hold)' Statement_Category__c='Leveraged_Buyout' Status__c='Draft'"
```

Note the Id as `<SPREAD_ID>`. (`Statement_Category__c` is exactly `Leveraged_Buyout` — underscore, capital L and B.)

## 3. Create two periods: entry and exit

The Returns Waterfall's `SPONSOR_IRR` needs a real holding period — it annualizes using the number of years between the **earliest** period's end date and the current period's end date. Use a 5-year gap.

```bash
sf data create record --sobject Financial_Period__c --values \
  "Financial_Spread__c='<SPREAD_ID>' Period_Label__c='Year 0 (Entry)' Period_End_Date__c='2020-12-31' Period_Type__c='Historical' Sequence__c='1' Scenario__c='Base'"
# note <PERIOD_ENTRY_ID>

sf data create record --sobject Financial_Period__c --values \
  "Financial_Spread__c='<SPREAD_ID>' Period_Label__c='Year 5 (Exit)' Period_End_Date__c='2025-12-31' Period_Type__c='Projected' Sequence__c='2' Scenario__c='Base'"
# note <PERIOD_EXIT_ID>
```

## 4. Enter LBO Cash Flow values (both periods)

Editable: `REV`, `EBITDA`, `LESS_CAPEX`, `LESS_NWC`, `LESS_TAXES`. Calculated: `FCF_UNLEVERED`.

Entry (`<PERIOD_ENTRY_ID>`):
```
REV = 8,000,000   EBITDA = 2,000,000   LESS_CAPEX = 300,000   LESS_NWC = 100,000   LESS_TAXES = 400,000
```
Exit (`<PERIOD_EXIT_ID>`):
```
REV = 10,500,000   EBITDA = 3,000,000   LESS_CAPEX = 400,000   LESS_NWC = 150,000   LESS_TAXES = 600,000
```

```bash
sf data create record --sobject Financial_Line_Value__c --values \
  "Financial_Period__c='<PERIOD_ID>' Line_Item_Code__c='<CODE>' Value__c='<AMOUNT>'"
```
(repeat for each code/period/value above — 5 codes × 2 periods = 10 calls)

## 5. Enter LBO Debt Schedule values (exit period only)

The debt schedule's beginning balances represent balances as of exit — enter all debt-tranche values on `<PERIOD_EXIT_ID>` only (this app has no automatic cash-sweep calculation; `*_SWEEP_PAYDOWN`/`*_DRAW_PAYDOWN` are plain editable inputs you set by hand to model the paydown you want to test).

Editable: `REVOLVER_BEG_BAL`, `REVOLVER_DRAW_PAYDOWN`, `REVOLVER_INTEREST`, `TLA_BEG_BAL`, `TLA_MANDATORY_AMORT`, `TLA_SWEEP_PAYDOWN`, `TLA_INTEREST`, `TLB_BEG_BAL`, `TLB_MANDATORY_AMORT`, `TLB_SWEEP_PAYDOWN`, `TLB_INTEREST`, `MEZZ_BEG_BAL`, `MEZZ_PIK_INTEREST`, `MEZZ_CASH_PAYDOWN`.

```
REVOLVER_BEG_BAL = 0   REVOLVER_DRAW_PAYDOWN = 0   REVOLVER_INTEREST = 0
TLA_BEG_BAL = 5,000,000   TLA_MANDATORY_AMORT = 250,000   TLA_SWEEP_PAYDOWN = 500,000   TLA_INTEREST = 400,000
TLB_BEG_BAL = 3,000,000   TLB_MANDATORY_AMORT = 0   TLB_SWEEP_PAYDOWN = 200,000   TLB_INTEREST = 250,000
MEZZ_BEG_BAL = 1,000,000   MEZZ_PIK_INTEREST = 100,000   MEZZ_CASH_PAYDOWN = 0
```

That's 14 `Financial_Line_Value__c` records.

## 6. Enter LBO Returns Waterfall values

Editable: `EXIT_EBITDA`, `EXIT_MULTIPLE` (on the exit period — exit valuation only makes sense there), `PLUS_CASH` (exit period), `ENTRY_EQUITY` (either period, read purely by code — put it on the entry period for clarity).

```bash
sf data create record --sobject Financial_Line_Value__c --values \
  "Financial_Period__c='<PERIOD_EXIT_ID>' Line_Item_Code__c='EXIT_EBITDA' Value__c='3000000'"
sf data create record --sobject Financial_Line_Value__c --values \
  "Financial_Period__c='<PERIOD_EXIT_ID>' Line_Item_Code__c='EXIT_MULTIPLE' Value__c='7'"
sf data create record --sobject Financial_Line_Value__c --values \
  "Financial_Period__c='<PERIOD_EXIT_ID>' Line_Item_Code__c='PLUS_CASH' Value__c='500000'"
sf data create record --sobject Financial_Line_Value__c --values \
  "Financial_Period__c='<PERIOD_ENTRY_ID>' Line_Item_Code__c='ENTRY_EQUITY' Value__c='5000000'"
```

## What to check in the app

Open the spread. Three grids should render: **LBO Cash Flow**, **LBO Debt Schedule**, **LBO Returns Waterfall**. No Income Statement/Balance Sheet/Key Ratios.

- **LBO Cash Flow**: `Free Cash Flow Available for Debt Service (FCFADS)` = Exit period 3,000,000 − 400,000 − 150,000 − 600,000 = **1,850,000**.
- **LBO Debt Schedule** (exit period): `TLA Ending Balance` = 5,000,000 − 250,000 − 500,000 = **4,250,000**. `TLB Ending Balance` = 3,000,000 − 0 − 200,000 = **2,800,000**. `Mezzanine Ending Balance` = 1,000,000 + 100,000 − 0 = **1,100,000**. `Total Debt Ending Balance` = 0 + 4,250,000 + 2,800,000 + 1,100,000 = **8,150,000**. `Total Cash Interest Expense` = 0 + 400,000 + 250,000 = **650,000**. `Total Mandatory Amortization` = 250,000 + 0 = **250,000**. `FCF After Mandatory Amort & Interest` = 1,850,000 − 250,000 − 650,000 = **950,000** (this row cross-references `LBO_CashFlow`'s FCFADS via the `LBO.FCF_UNLEVERED` prefix — confirms cross-statement resolution is working).
- **LBO Returns Waterfall** (exit period): `Enterprise Value` = 3,000,000 × 7 = **21,000,000**. `Total Debt at Exit` = **8,150,000** (cross-references the Debt Schedule's `TOTAL_DEBT_ENDING`). `Net Debt` = 8,150,000 − 500,000 = **7,650,000**. `Ending Sponsor Equity Value` = 21,000,000 − 7,650,000 = **13,350,000**. `Multiple on Invested Capital (MOIC)` = 13,350,000 / 5,000,000 = **2.67x** (renders with an "x" suffix, not as currency). `Sponsor IRR (%)` = 2.67^(1/5) − 1 ≈ **21.7%** (renders as a percentage).
- On the **entry period**, `Sponsor IRR` and `MOIC` will show nonsensical/blank values — expected, since exit valuation inputs only exist on the exit period.
- Delete the exit period and confirm `MOIC`/`Sponsor IRR` correctly disappear rather than showing a stale cached number.
