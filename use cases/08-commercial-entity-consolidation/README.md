# Use Case: Commercial Entity Consolidation (Holding Company)

Exercises two features that already exist in the app but have no use-case coverage anywhere else: **spread consolidation** (`Parent_Spread__c`, the "Generate Consolidation" workbench action) across multiple subsidiary Accounts, and the **`Related_Opportunity__c`** lookup on `Financial_Spread__c`. Nothing here is a new feature — this use case just demonstrates real, already-built behavior with a more realistic commercial structure than any of the single-entity use cases (01-07) show.

**Reachable from the UI today**: Home page → "Business" tile (or New Spread dialog → Account → category "Business") for each of the 4 spreads this loads; the consolidation step itself is the **Generate Consolidation** button in the workbench header, visible on any Business spread.

## Structure

- **Meridian Holdings Group** (parent Account) — one empty `Financial_Spread__c`, with no periods/values of its own and a `Related_Opportunity__c` link to a **Meridian Holdings Group - Dividend Recapitalization** Opportunity.
- **Riverside Manufacturing**, **Summit Logistics**, **Atlas Distribution** (3 subsidiary Accounts) — each its own full Business spread (Income Statement + Balance Sheet), with FY2024 and FY2025 periods using the **same labels and end dates** across all three (`FY2024`/`2024-12-31`, `FY2025`/`2025-12-31`). This is required: the workbench's consolidation logic matches child periods onto the parent by `Period_Label__c` + `Period_End_Date__c`, not by any explicit mapping.

## Before you start

```bash
sf project deploy start --source-dir force-app
sf org assign permset --name Spreadsheet_Workbench_Access
```

## Load the data

```bash
cd "use cases/08-commercial-entity-consolidation"
./load-data.sh
```

This creates, in one `sf data import tree` call: 1 Opportunity, 4 Accounts, 4 `Financial_Spread__c` records (1 empty parent + 3 fully-populated subsidiaries), 6 `Financial_Period__c` records, and 66 `Financial_Line_Value__c` records (11 codes × 2 periods × 3 subsidiaries). Note the returned Id for **Meridian Holdings Group**'s own spread (the parent, not a subsidiary) as `<PARENT_SPREAD_ID>` — you'll search for it by label in the next step if you don't want to parse the command's JSON output.

Each subsidiary's FY2024/FY2025 figures (Income Statement + Balance Sheet) balance independently:

| | Riverside Mfg FY2025 | Summit Logistics FY2025 | Atlas Distribution FY2025 |
|---|---|---|---|
| Net Turnover | 2,000,000 | 1,500,000 | 1,000,000 |
| Total Assets | 3,000,000+400,000+300,000+600,000 = 4,300,000 | 2,000,000+300,000+150,000+450,000 = 2,900,000 | 1,500,000+200,000+100,000+300,000 = 2,100,000 |
| Total Liab + Equity | 1,500,000+250,000+2,550,000 = 4,300,000 | 1,000,000+180,000+1,720,000 = 2,900,000 | 700,000+120,000+1,280,000 = 2,100,000 |
| Profit for the Year | (2,000,000−1,200,000)−400,000−100,000 = 300,000 | (1,500,000−900,000)−300,000−80,000 = 220,000 | (1,000,000−650,000)−200,000−50,000 = 100,000 |

## What to check in the app

### 1. Each subsidiary loads independently

Open each of the 3 subsidiary spreads on its own first. Three grids each: **Profit and Loss Account**, **Balance Sheet**, **Key Ratios**. Confirm the FY2025 figures above tie out (Gross Profit/Profit for the Year/Total Assets) for each one individually — this is just use case 01's pattern repeated 3 times, nothing new yet.

### 2. Run the consolidation

Open **Meridian Holdings Group**'s own spread (search "Meridian" or find it in Recent spreads — it has no periods yet, so its grids will be empty). Click **Generate Consolidation**. In the picker, search for and select all 3 subsidiary spreads (**Riverside Manufacturing**, **Summit Logistics**, **Atlas Distribution**). Click the consolidate action.

This is the app's real `consolidateSpread` logic: it finds every distinct `(Period_Label__c, Period_End_Date__c)` pair across the 3 selected spreads' periods, creates one matching period on the parent for each (here: FY2024 and FY2025 — 2 new periods), and for every editable line-item code present, writes the **sum across all 3 subsidiaries** for that period onto the parent. It also marks the parent `Is_Consolidated__c = true` and sets each subsidiary's `Parent_Spread__c` back to the parent — so if you reopen a subsidiary afterward, it still behaves like a normal editable spread (consolidation doesn't lock the children).

### 3. Verify the parent's rolled-up totals

The parent spread should now show periods FY2024 and FY2025, with the Income Statement + Balance Sheet (and Key Ratios) grids populated. These are the **real, summed** editable inputs (`NET_REVENUE`, `COGS`, `OPEX`, `DandA`, `CASH`, `AR`, `INVENTORY`, `FIXED_ASSETS`, `AP`, `LT_DEBT`, `EQUITY`), not a copy of any one subsidiary — only `isCalculated` rows like `Gross Profit`/`Total Assets`/`Profit for the Year` are then (re)computed live by the grid's own formula engine from those summed inputs, exactly as they would be on any ordinary spread.

**FY2025** (sum of all 3 subsidiaries' FY2025 figures):
- Net Turnover: 2,000,000+1,500,000+1,000,000 = **4,500,000**
- Cost of Goods Sold: 1,200,000+900,000+650,000 = **2,750,000** → **Gross Profit** = **1,750,000**
- Operating Expenses: 400,000+300,000+200,000 = **900,000**; D&A: 100,000+80,000+50,000 = **230,000** → **Profit for the Year** = 1,750,000−900,000−230,000 = **620,000**
- Total Assets: (600,000+400,000+300,000+3,000,000) + (450,000+300,000+150,000+2,000,000) + (300,000+200,000+100,000+1,500,000) = **9,300,000**
- Total Liabilities + Equity: (250,000+1,500,000+2,550,000) + (180,000+1,000,000+1,720,000) + (120,000+700,000+1,280,000) = **9,300,000** — balances, confirming the roll-up summed both sides of the balance sheet consistently across all 3 subsidiaries.

**FY2024** totals (same method): Net Turnover **4,250,000**, Gross Profit **1,630,000**, Profit for the Year **565,000**, Total Assets = Total Liab+Equity = **8,865,000**.

- Confirm **Key Ratios** on the parent now computes from the *consolidated* figures (e.g. Current Ratio from the summed Cash/AR/Inventory/AP), not from any single subsidiary.
- Reopen one subsidiary (e.g. Riverside Manufacturing) after consolidating — its own FY2025 Profit for the Year should still read **300,000**, unchanged by consolidation; only the parent's figures are additive roll-ups.

### 4. The Opportunity linkage

`Related_Opportunity__c` on the parent spread's record now points at the **Meridian Holdings Group - Dividend Recapitalization** Opportunity — query it directly (`sf data query --query "SELECT Id, Related_Opportunity__c FROM Financial_Spread__c WHERE Spread_Label__c LIKE 'Meridian%'"`) to confirm the link, since **the workbench UI doesn't currently render this field anywhere on screen**. This is intentionally flagged rather than glossed over: `Related_Opportunity__c` is real, queryable, and already wired through every GraphQL query/mutation this app uses (`getSpreadById`, `createSpread`, `listRecentSpreads`, etc. — see `src/data/mappers/financialSpreadMapper.ts`), but today it's a data-model-only linkage with no corresponding UI surface. If you expected to *see* the linked Opportunity somewhere in the workbench, that's a legitimate gap to flag, not something you did wrong.
