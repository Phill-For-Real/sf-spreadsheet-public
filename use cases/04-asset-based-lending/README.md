# Use Case: Asset-Based Lending Spread (Account)

Exercises **two** statement types together: the **Borrowing Base Certificate** (going-concern collateral availability) and the **ABL NOLV Waterfall** (distressed liquidation recovery). No Income Statement/Balance Sheet/Key Ratios render for this category.

**Not reachable with real data from the UI's search-driven flow alone** — the New Spread dialog lets you pick "Asset-Based Lending (ABL)" as a category, but every value still has to be entered by hand. This plan creates everything directly.

## Before you start

`load-data.sh` (below) runs this for you, but for reference:

```bash
sf project deploy start --source-dir force-app
sf org assign permset --name Spreadsheet_Workbench_Access
```

## Load the data

`load-data.sh` deploys the metadata (same steps as above) and then runs a single `sf data import tree` against [`abl-spread.json`](./abl-spread.json) — an sObject tree that creates the Account, the `Financial_Spread__c`, one `Financial_Period__c`, and all 27 `Financial_Line_Value__c` records (15 Borrowing Base Certificate + 12 ABL NOLV Waterfall) in one request:

```bash
cd "use cases/04-asset-based-lending"
./load-data.sh
```

Equivalently, if you've already deployed this session and just want the data:

```bash
sf data import tree --files "use cases/04-asset-based-lending/abl-spread.json"
```

(`Statement_Category__c` is exactly `Asset_Based_Lending`. ABL monitoring is typically weekly/monthly — `Period_Type__c` has no dedicated "Weekly" value, so the JSON uses `Historical` for this dated snapshot.)

For reference, here's what the JSON actually sets.

**Borrowing Base Certificate** editable codes: `AR_GROSS`, `AR_INEL_90`, `AR_INEL_CONC`, `AR_INEL_FOR`, `AR_INEL_OTH`, `AR_ADV_RATE` (decimal — `0.85` for 85%), `INV_RAW`, `INV_WIP`, `INV_FG`, `INV_ADV_RATE` (decimal), `INV_CAP`, `FACILITY_LIMIT`, `REVOLVER_DRAW`, `LC_LETTERS`, `AVAIL_RESERVES`.

```
AR_GROSS = 500,000   AR_INEL_90 = 50,000   AR_INEL_CONC = 0   AR_INEL_FOR = 0   AR_INEL_OTH = 0   AR_ADV_RATE = 0.85
INV_RAW = 40,000   INV_WIP = 15,000   INV_FG = 20,000   INV_ADV_RATE = 0.5   INV_CAP = 25,000
FACILITY_LIMIT = 400,000   REVOLVER_DRAW = 420,000   LC_LETTERS = 10,000   AVAIL_RESERVES = 5,000
```

That's 15 `Financial_Line_Value__c` records. Note `REVOLVER_DRAW` is deliberately set higher than the facility can support, to exercise the overadvance warning (see below).

**ABL NOLV Waterfall** editable codes: `INV_RAW`, `INV_WIP`, `INV_FG` (same code strings as the BBC above, but this is a **separate statement type** — the JSON creates 3 additional `Financial_Line_Value__c` records with these codes, distinct from the BBC's own 3, all 6 sharing the same `Financial_Period__c`; see the known-gap callout below), `OLV_RAW_PCT`, `OLV_WIP_PCT`, `OLV_FG_PCT`, `NOLV_RAW_PCT`, `NOLV_WIP_PCT`, `NOLV_FG_PCT` (all decimals), `AUCTIONEER_FEE_PCT` (decimal), `CARVEOUT_AMOUNT`, `ADMIN_EXPENSES`.

```
INV_RAW = 100,000   INV_WIP = 50,000   INV_FG = 150,000
OLV_RAW_PCT = 0.80   OLV_WIP_PCT = 0.40   OLV_FG_PCT = 0.85
NOLV_RAW_PCT = 0.65   NOLV_WIP_PCT = 0.25   NOLV_FG_PCT = 0.70
AUCTIONEER_FEE_PCT = 0.05   CARVEOUT_AMOUNT = 15,000   ADMIN_EXPENSES = 10,000
```

That's 12 more `Financial_Line_Value__c` records, for 27 total on the one period.

> **Known gap: BBC's and NOLV's `INV_RAW`/`INV_WIP`/`INV_FG` cells may not display independently**. The schema has no database-level uniqueness constraint on `(Financial_Period__c, Line_Item_Code__c)` — the `Line_Item_Code__c` field description says as much — so creating both a BBC `INV_RAW` record and an NOLV `INV_RAW` record on the same period is accepted by the database. However, the workbench's client-side cache (`FinancialStatementWorkbench.tsx`'s per-period `loadRecords` call, and `financialGridColumnBuilder.tsx`'s `getRowValueForPeriod`) keys a cell by **period + `Line_Item_Code__c` alone** — it has no statement-type dimension. When two statement types reuse the same code on the same period, as BBC and NOLV both do here for inventory, only one of the two values will actually be visible in the grid for that code (whichever record the load query returns last wins, silently overwriting the other in the per-period field map) — both grids would then show the **same** number for `INV_RAW`/`INV_WIP`/`INV_FG`, not the two distinct values the math below assumes. This is a pre-existing characteristic of this use case's sample data design (and arguably a gap in the app itself), not something introduced by how the data is loaded — it would happen identically whether you create the records via `sf data import tree` or one-by-one with `sf data create record`. If you see BBC's and NOLV's inventory figures matching each other instead of the values shown below, this is why — flagged in `FEATURES_AND_OBJECTS.md`-style fashion here rather than treated as a loading mistake.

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
