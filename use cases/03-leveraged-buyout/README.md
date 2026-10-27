# Use Case: Leveraged Buyout Spread (Account)

Exercises the LBO Cash Flow, LBO Debt Schedule, and LBO Returns Waterfall — unlevered free cash flow → multi-tranche debt paydown → sponsor MOIC/IRR. No Income Statement, Balance Sheet, or Key Ratios render for this category.

**Not reachable with real data from the UI's search-driven flow alone** — the New Spread dialog lets you pick "Leveraged Buyout (LBO)" as a category, but you still have to enter every value by hand once the spread is created; there's no seed data. This plan creates everything directly.

## Before you start

`load-data.sh` (below) runs this for you, but for reference:

```bash
sf project deploy start --source-dir force-app
sf org assign permset --name Spreadsheet_Workbench_Access
```

## Load the data

`load-data.sh` deploys the metadata (same steps as above) and then runs a single `sf data import tree` against [`lbo-spread.json`](./lbo-spread.json) — an sObject tree that creates the Account, the `Financial_Spread__c`, the entry and exit `Financial_Period__c` records, and all 28 `Financial_Line_Value__c` records (across LBO Cash Flow, LBO Debt Schedule, and LBO Returns Waterfall) in one request:

```bash
cd "use cases/03-leveraged-buyout"
./load-data.sh
```

Equivalently, if you've already deployed this session and just want the data:

```bash
sf data import tree --files "use cases/03-leveraged-buyout/lbo-spread.json"
```

(`Statement_Category__c` is exactly `Leveraged_Buyout` — underscore, capital L and B.)

**Why a 5-year entry/exit gap**: the Returns Waterfall's `SPONSOR_IRR` needs a real holding period — it annualizes using the number of years between the **earliest** period's end date and the current period's end date. The JSON uses `2020-12-31` (entry) and `2025-12-31` (exit) for exactly this reason.

For reference, here's what the JSON actually sets.

**LBO Cash Flow** (both periods) — editable: `REV`, `EBITDA`, `LESS_CAPEX`, `LESS_NWC`, `LESS_TAXES`. Calculated: `FCF_UNLEVERED`.

Entry:
```
REV = 8,000,000   EBITDA = 2,000,000   LESS_CAPEX = 300,000   LESS_NWC = 100,000   LESS_TAXES = 400,000
```
Exit:
```
REV = 10,500,000   EBITDA = 3,000,000   LESS_CAPEX = 400,000   LESS_NWC = 150,000   LESS_TAXES = 600,000
```

**LBO Debt Schedule** (exit period only) — the debt schedule's beginning balances represent balances as of exit, so all debt-tranche values live on the exit period only (this app has no automatic cash-sweep calculation; `*_SWEEP_PAYDOWN`/`*_DRAW_PAYDOWN` are plain editable inputs you set by hand to model the paydown you want to test).

Editable: `REVOLVER_BEG_BAL`, `REVOLVER_DRAW_PAYDOWN`, `REVOLVER_INTEREST`, `TLA_BEG_BAL`, `TLA_MANDATORY_AMORT`, `TLA_SWEEP_PAYDOWN`, `TLA_INTEREST`, `TLB_BEG_BAL`, `TLB_MANDATORY_AMORT`, `TLB_SWEEP_PAYDOWN`, `TLB_INTEREST`, `MEZZ_BEG_BAL`, `MEZZ_PIK_INTEREST`, `MEZZ_CASH_PAYDOWN`.

```
REVOLVER_BEG_BAL = 0   REVOLVER_DRAW_PAYDOWN = 0   REVOLVER_INTEREST = 0
TLA_BEG_BAL = 5,000,000   TLA_MANDATORY_AMORT = 250,000   TLA_SWEEP_PAYDOWN = 500,000   TLA_INTEREST = 400,000
TLB_BEG_BAL = 3,000,000   TLB_MANDATORY_AMORT = 0   TLB_SWEEP_PAYDOWN = 200,000   TLB_INTEREST = 250,000
MEZZ_BEG_BAL = 1,000,000   MEZZ_PIK_INTEREST = 100,000   MEZZ_CASH_PAYDOWN = 0
```

That's 14 `Financial_Line_Value__c` records.

**LBO Returns Waterfall** — editable: `EXIT_EBITDA`, `EXIT_MULTIPLE` (on the exit period — exit valuation only makes sense there), `PLUS_CASH` (exit period), `ENTRY_EQUITY` (either period, read purely by code — the JSON puts it on the entry period for clarity).

```
EXIT_EBITDA = 3,000,000 (exit)   EXIT_MULTIPLE = 7 (exit)   PLUS_CASH = 500,000 (exit)   ENTRY_EQUITY = 5,000,000 (entry)
```

## What to check in the app

Open the spread. Three grids should render: **LBO Cash Flow**, **LBO Debt Schedule**, **LBO Returns Waterfall**. No Income Statement/Balance Sheet/Key Ratios.

- **LBO Cash Flow**: `Free Cash Flow Available for Debt Service (FCFADS)` = Exit period 3,000,000 − 400,000 − 150,000 − 600,000 = **1,850,000**.
- **LBO Debt Schedule** (exit period): `TLA Ending Balance` = 5,000,000 − 250,000 − 500,000 = **4,250,000**. `TLB Ending Balance` = 3,000,000 − 0 − 200,000 = **2,800,000**. `Mezzanine Ending Balance` = 1,000,000 + 100,000 − 0 = **1,100,000**. `Total Debt Ending Balance` = 0 + 4,250,000 + 2,800,000 + 1,100,000 = **8,150,000**. `Total Cash Interest Expense` = 0 + 400,000 + 250,000 = **650,000**. `Total Mandatory Amortization` = 250,000 + 0 = **250,000**. `FCF After Mandatory Amort & Interest` = 1,850,000 − 250,000 − 650,000 = **950,000** (this row cross-references `LBO_CashFlow`'s FCFADS via the `LBO.FCF_UNLEVERED` prefix — confirms cross-statement resolution is working).
- **LBO Returns Waterfall** (exit period): `Enterprise Value` = 3,000,000 × 7 = **21,000,000**. `Total Debt at Exit` = **8,150,000** (cross-references the Debt Schedule's `TOTAL_DEBT_ENDING`). `Net Debt` = 8,150,000 − 500,000 = **7,650,000**. `Ending Sponsor Equity Value` = 21,000,000 − 7,650,000 = **13,350,000**. `Multiple on Invested Capital (MOIC)` = 13,350,000 / 5,000,000 = **2.67x** (renders with an "x" suffix, not as currency). `Sponsor IRR (%)` = 2.67^(1/5) − 1 ≈ **21.7%** (renders as a percentage).
- On the **entry period**, `Sponsor IRR` and `MOIC` will show nonsensical/blank values — expected, since exit valuation inputs only exist on the exit period.
- Delete the exit period and confirm `MOIC`/`Sponsor IRR` correctly disappear rather than showing a stale cached number.
