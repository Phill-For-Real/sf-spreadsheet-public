# Use Case: CRE Construction Drawdown Spread (Location)

Exercises construction-loan drawdown tracking with a period-over-period **cumulative** draw roll-forward (`PREV_PERIOD()`). No Key Ratios render for this category — there's no NOI yet while a property is under construction.

**Reachable from the UI today**: Home page → "CRE Construction Drawdown" tile, or New Spread dialog → Location → category "CRE Construction Drawdown".

## Before you start

```bash
sf project deploy start --source-dir force-app
sf org assign permset --name Spreadsheet_Workbench_Access
```

## 1. Create the Location

```bash
sf data create record --sobject Location --values "Name='Oakwood Commons - Under Construction'"
```

Note the Id as `<LOCATION_ID>`.

## 2. Create the spread

```bash
sf data create record --sobject Financial_Spread__c --values \
  "Location__c='<LOCATION_ID>' Spread_Label__c='Oakwood Commons - Construction Drawdown' Statement_Category__c='CRE_Construction_Drawdown' Status__c='Draft'"
```

Note the Id as `<SPREAD_ID>`. (`Statement_Category__c` is exactly `CRE_Construction_Drawdown`.)

## 3. Create two periods (two draw requests)

**You need at least 2 periods** to actually exercise the cumulative roll-forward — this is the one piece of logic in the app whose whole point is "does Draw 2's cumulative total correctly include Draw 1's."

```bash
sf data create record --sobject Financial_Period__c --values \
  "Financial_Spread__c='<SPREAD_ID>' Period_Label__c='Draw #1' Period_End_Date__c='2026-02-15' Period_Type__c='Historical' Sequence__c='1' Scenario__c='Base'"
# note <DRAW_1_ID>

sf data create record --sobject Financial_Period__c --values \
  "Financial_Spread__c='<SPREAD_ID>' Period_Label__c='Draw #2' Period_End_Date__c='2026-03-15' Period_Type__c='Historical' Sequence__c='2' Scenario__c='Base'"
# note <DRAW_2_ID>
```

## 4. Enter Draw #1 values

Editable codes: `HC_SITE`, `HC_CONC`, `HC_MASON`, `HC_MEP`, `HC_FIN`, `SC_ARCH`, `SC_PERMIT`, `SC_LEGAL`, `SC_DEV`, `RES_HARD`, `RES_SOFT`, `RES_INT`, `RETAIN_RATE` (decimal — `0.10` for 10%).

```
HC_SITE = 200,000   HC_CONC = 150,000   HC_MASON = 100,000   HC_MEP = 80,000   HC_FIN = 0
SC_ARCH = 50,000   SC_PERMIT = 20,000   SC_LEGAL = 15,000   SC_DEV = 10,000
RES_HARD = 30,000   RES_SOFT = 10,000   RES_INT = 5,000
RETAIN_RATE = 0.10
```

```bash
sf data create record --sobject Financial_Line_Value__c --values \
  "Financial_Period__c='<DRAW_1_ID>' Line_Item_Code__c='<CODE>' Value__c='<AMOUNT>'"
```
(13 calls)

> **Display note**: `RETAIN_RATE` is a decimal rate like the others, but is not currently display-formatted as a percentage in the grid — it'll show as a plain number (e.g. "0.10"), not "10.0%". Cosmetic only; the math below is correct.

## 5. Enter Draw #2 values (a smaller follow-up draw)

```
HC_SITE = 0   HC_CONC = 0   HC_MASON = 50,000   HC_MEP = 40,000   HC_FIN = 20,000
SC_ARCH = 0   SC_PERMIT = 0   SC_LEGAL = 5,000   SC_DEV = 5,000
RES_HARD = 10,000   RES_SOFT = 5,000   RES_INT = 2,000
RETAIN_RATE = 0.10
```

(13 more calls, on `<DRAW_2_ID>`)

## What to check in the app

Open the spread. One grid renders: **CRE Construction Drawdown**.

**Draw #1**:
- `Total Hard Costs` = 200,000+150,000+100,000+80,000+0 = **530,000**.
- `Total Soft Costs` = 50,000+20,000+15,000+10,000 = **95,000**.
- `Total Contingency & Reserves` = 30,000+10,000+5,000 = **45,000**.
- `Gross Project Costs Incurred` = 530,000+95,000+45,000 = **670,000**.
- `Retainage Amount Withheld` = 670,000 × 0.10 = **67,000**.
- `Net Approved Draw Request` = 670,000 − 67,000 = **603,000**.
- `Cumulative Disbursements to Date` = **603,000** (no prior period, so it's just this draw's own net draw).

**Draw #2**:
- `Gross Project Costs Incurred` = (0+0+50,000+40,000+20,000) + (0+0+5,000+5,000) + (10,000+5,000+2,000) = 110,000+10,000+17,000 = **137,000**.
- `Retainage Amount Withheld` = 137,000 × 0.10 = **13,700**.
- `Net Approved Draw Request` = 137,000 − 13,700 = **123,300**.
- `Cumulative Disbursements to Date` = **726,300** — this MUST equal Draw #1's own cumulative (603,000) plus Draw #2's own net draw (123,300). This is the actual proof the `PREV_PERIOD()` roll-forward is pulling Draw #1's value forward, not just computing Draw #2 in isolation.
- **Delete Draw #1** and confirm Draw #2's `Cumulative Disbursements to Date` recomputes to just its own `Net Approved Draw Request` (123,300) — no longer adding a now-deleted prior period, and no stale cached total left behind.
