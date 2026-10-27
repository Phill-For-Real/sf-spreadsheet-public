# Use Case: CRE Construction Drawdown Spread (Location)

Exercises construction-loan drawdown tracking with a period-over-period **cumulative** draw roll-forward (`PREV_PERIOD()`). No Key Ratios render for this category — there's no NOI yet while a property is under construction.

**Reachable from the UI today**: Home page → "CRE Construction Drawdown" tile, or New Spread dialog → Location → category "CRE Construction Drawdown".

## Before you start

`load-data.sh` (below) runs this for you, but for reference:

```bash
sf project deploy start --source-dir force-app
sf org assign permset --name Spreadsheet_Workbench_Access
```

## Load the data

`load-data.sh` deploys the metadata (same steps as above) and then runs a single `sf data import tree` against [`cre-construction-spread.json`](./cre-construction-spread.json) — an sObject tree that creates the Location, the `Financial_Spread__c`, **both** Draw #1 and Draw #2 `Financial_Period__c` records, and all 26 `Financial_Line_Value__c` records in one request:

```bash
cd "use cases/06-cre-construction-drawdown"
./load-data.sh
```

Equivalently, if you've already deployed this session and just want the data:

```bash
sf data import tree --files "use cases/06-cre-construction-drawdown/cre-construction-spread.json"
```

(`Statement_Category__c` is exactly `CRE_Construction_Drawdown`.)

**Why 2 periods**: you need at least 2 periods to actually exercise the cumulative roll-forward — this is the one piece of logic in the app whose whole point is "does Draw 2's cumulative total correctly include Draw 1's." Loading both draws together doesn't undercut that check — the "What to check in the app" section below still walks through Draw #1's numbers first and Draw #2's second, so you verify the roll-forward the same way whether the two periods arrived in one request or two.

For reference, here's what the JSON actually sets.

**Draw #1** editable codes: `HC_SITE`, `HC_CONC`, `HC_MASON`, `HC_MEP`, `HC_FIN`, `SC_ARCH`, `SC_PERMIT`, `SC_LEGAL`, `SC_DEV`, `RES_HARD`, `RES_SOFT`, `RES_INT`, `RETAIN_RATE` (decimal — `0.10` for 10%).

```
HC_SITE = 200,000   HC_CONC = 150,000   HC_MASON = 100,000   HC_MEP = 80,000   HC_FIN = 0
SC_ARCH = 50,000   SC_PERMIT = 20,000   SC_LEGAL = 15,000   SC_DEV = 10,000
RES_HARD = 30,000   RES_SOFT = 10,000   RES_INT = 5,000
RETAIN_RATE = 0.10
```

That's 13 `Financial_Line_Value__c` records.

> **Display note**: `RETAIN_RATE` is a decimal rate like the others, but is not currently display-formatted as a percentage in the grid — it'll show as a plain number (e.g. "0.10"), not "10.0%". Cosmetic only; the math below is correct.

**Draw #2** (a smaller follow-up draw) — same codes:

```
HC_SITE = 0   HC_CONC = 0   HC_MASON = 50,000   HC_MEP = 40,000   HC_FIN = 20,000
SC_ARCH = 0   SC_PERMIT = 0   SC_LEGAL = 5,000   SC_DEV = 5,000
RES_HARD = 10,000   RES_SOFT = 5,000   RES_INT = 2,000
RETAIN_RATE = 0.10
```

That's 13 more `Financial_Line_Value__c` records, for 26 total across both periods.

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
