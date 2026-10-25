# Use Case: Asset-Based Lending Spread (Account)

Exercises **two** statement types together: the **Borrowing Base Certificate** (going-concern collateral availability) and the **ABL NOLV Waterfall** (distressed liquidation recovery). No Income Statement/Balance Sheet/Key Ratios render for this category.

**Not reachable with real data from the UI's search-driven flow alone** — the New Spread dialog lets you pick "Asset-Based Lending (ABL)" as a category, but every value still has to be entered by hand. This plan creates everything directly.

## Before you start

```bash
sf project deploy start --source-dir force-app
sf org assign permset --name Spreadsheet_Workbench_Access
```

## 1. Create the Account

```bash
sf data create record --sobject Account --values "Name='Riverside Distribution Co'"
```

Note the Id as `<ACCOUNT_ID>`.

## 2. Create the spread

```bash
sf data create record --sobject Financial_Spread__c --values \
  "Account__c='<ACCOUNT_ID>' Spread_Label__c='Riverside Distribution - ABL Monitoring' Statement_Category__c='Asset_Based_Lending' Status__c='Draft'"
```

Note the Id as `<SPREAD_ID>`. (`Statement_Category__c` is exactly `Asset_Based_Lending`.)

## 3. Create a period

```bash
sf data create record --sobject Financial_Period__c --values \
  "Financial_Spread__c='<SPREAD_ID>' Period_Label__c='Week of 2026-03-01' Period_End_Date__c='2026-03-01' Period_Type__c='Historical' Sequence__c='1' Scenario__c='Base'"
```

Note the Id as `<PERIOD_ID>`. (ABL monitoring is typically weekly/monthly — `Period_Type__c` has no dedicated "Weekly" value, so `Historical` is the correct choice for a dated snapshot.)

## 4. Borrowing Base Certificate values

Editable codes: `AR_GROSS`, `AR_INEL_90`, `AR_INEL_CONC`, `AR_INEL_FOR`, `AR_INEL_OTH`, `AR_ADV_RATE` (decimal — `0.85` for 85%), `INV_RAW`, `INV_WIP`, `INV_FG`, `INV_ADV_RATE` (decimal), `INV_CAP`, `FACILITY_LIMIT`, `REVOLVER_DRAW`, `LC_LETTERS`, `AVAIL_RESERVES`.

```
AR_GROSS = 500,000   AR_INEL_90 = 50,000   AR_INEL_CONC = 0   AR_INEL_FOR = 0   AR_INEL_OTH = 0   AR_ADV_RATE = 0.85
INV_RAW = 40,000   INV_WIP = 15,000   INV_FG = 20,000   INV_ADV_RATE = 0.5   INV_CAP = 25,000
FACILITY_LIMIT = 400,000   REVOLVER_DRAW = 420,000   LC_LETTERS = 10,000   AVAIL_RESERVES = 5,000
```

```bash
sf data create record --sobject Financial_Line_Value__c --values \
  "Financial_Period__c='<PERIOD_ID>' Line_Item_Code__c='<CODE>' Value__c='<AMOUNT>'"
```
(14 calls, one per code above)

Note `REVOLVER_DRAW` is deliberately set higher than the facility can support, to exercise the overadvance warning (see below).

## 5. ABL NOLV Waterfall values

Editable codes: `INV_RAW`, `INV_WIP`, `INV_FG` (same codes as the BBC above, but this is a **separate statement type** — you must enter them again here, they are not shared), `OLV_RAW_PCT`, `OLV_WIP_PCT`, `OLV_FG_PCT`, `NOLV_RAW_PCT`, `NOLV_WIP_PCT`, `NOLV_FG_PCT` (all decimals), `AUCTIONEER_FEE_PCT` (decimal), `CARVEOUT_AMOUNT`, `ADMIN_EXPENSES`.

```
INV_RAW = 100,000   INV_WIP = 50,000   INV_FG = 150,000
OLV_RAW_PCT = 0.80   OLV_WIP_PCT = 0.40   OLV_FG_PCT = 0.85
NOLV_RAW_PCT = 0.65   NOLV_WIP_PCT = 0.25   NOLV_FG_PCT = 0.70
AUCTIONEER_FEE_PCT = 0.05   CARVEOUT_AMOUNT = 15,000   ADMIN_EXPENSES = 10,000
```

(12 more `Financial_Line_Value__c` calls, same pattern.)

> **Display note**: `AR_ADV_RATE`/`INV_ADV_RATE` on the Borrowing Base Certificate correctly render as percentages (e.g. "85.0%"). The NOLV Waterfall's own rate fields (`OLV_*_PCT`, `NOLV_*_PCT`, `AUCTIONEER_FEE_PCT`) do **not** — they're stored the same way (as decimals) but the grid currently formats them as plain numbers (e.g. "0.80" rather than "80.0%"). This is a cosmetic display gap, not a calculation error — the underlying math (shown below) is correct either way.

## What to check in the app

Open the spread. Two grids should render: **Borrowing Base Certificate** and **ABL NOLV Waterfall**.

### Borrowing Base Certificate
- `Total Ineligible AR` = **50,000**. `Net Eligible Accounts Receivable` = 500,000 − 50,000 = **450,000**. `AR Borrowing Base Availability` = 450,000 × 0.85 = **382,500**.
- `Net Eligible Inventory` = 40,000 + 20,000 = **60,000** (WIP is excluded by design). `Inventory Availability` = MIN(60,000 × 0.5, 25,000) = MIN(30,000, 25,000) = **25,000** (capped).
- `Total Gross Borrowing Base` = 382,500 + 25,000 = **407,500**. `Maximum Allowable Availability` = MIN(407,500, 400,000) = **400,000** (capped by facility limit).
- `Total Facility Obligations` = 420,000 + 10,000 + 5,000 = **435,000**.
- `Net Excess Availability / (Deficit)` = 400,000 − 435,000 = **−35,000** — this should render **red and bold**, the overadvance warning. Lower `REVOLVER_DRAW` to e.g. `350,000` and re-check — `Net Excess Availability` becomes positive (+35,000 before resaving: MIN(407,500,400,000) − (350,000+10,000+5,000) = 400,000−365,000 = 35,000) and should render in normal black text.

### ABL NOLV Waterfall
- `Raw Materials Gross Liquidation Value` = 100,000 × 0.80 = **80,000**. `WIP Gross Liquidation Value` = 50,000 × 0.40 = **20,000**. `Finished Goods Gross Liquidation Value` = 150,000 × 0.85 = **127,500**. `Total Gross Liquidation Proceeds` = **227,500**.
- `Auctioneer Commission Amount` = 227,500 × 0.05 = **11,375**. `Total Deductions` = 11,375 + 15,000 + 10,000 = **36,375**.
- `Raw Materials Net Recovery Value` = 100,000 × 0.65 = **65,000**. `WIP Net Recovery Value` = 50,000 × 0.25 = **12,500**. `Finished Goods Net Recovery Value` = 150,000 × 0.70 = **105,000**. `Total Net Liquidation Value` = **182,500**.
- `Net Collateral Recovery Amount` = 182,500 − 36,375 = **146,125**.
- Compare this to the Borrowing Base Certificate's `Maximum Allowable Availability` (400,000) — the NOLV Waterfall's distressed recovery figure (146,125) is meaningfully lower, which is the whole point of the feature: a going-concern borrowing base can overstate what's actually recoverable in a liquidation.
