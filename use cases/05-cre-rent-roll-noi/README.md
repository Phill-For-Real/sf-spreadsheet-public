# Use Case: CRE Rent Roll / NOI Spread (Location)

Exercises the CRE NOI Statement — rent roll aggregation, vacancy/concessions, operating expenses, NOI, and capital reserves for a stabilized commercial property.

**Reachable from the UI today**: Home page → "CRE Rent Roll / NOI" tile, or New Spread dialog → Location → category "CRE Rent Roll / NOI".

## Before you start

`load-data.sh` (below) runs this for you, but for reference:

```bash
sf project deploy start --source-dir force-app
sf org assign permset --name Spreadsheet_Workbench_Access
```

This app only reads/writes `Name` on `Location` for search and display — `Name` alone is enough for this app's purposes. Standard `Location` may have its own org-specific required fields beyond `Name`; if `load-data.sh` fails because of this, check your org's Location page layout/validation rules and add whatever fields it requires to the `Location` record in [`cre-noi-spread.json`](./cre-noi-spread.json).

## Load the data

`load-data.sh` deploys the metadata (same steps as above, now including the `Financial_Detail_Item__c` object — see the note below) and then runs a single `sf data import tree` against [`cre-noi-spread.json`](./cre-noi-spread.json) — an sObject tree that creates the Location, the `Financial_Spread__c`, one `Financial_Period__c`, 14 `Financial_Line_Value__c` records, and 1 `Financial_Detail_Item__c` record in one request:

```bash
cd "use cases/05-cre-rent-roll-noi"
./load-data.sh
```

Equivalently, if you've already deployed this session and just want the data:

```bash
sf data import tree --files "use cases/05-cre-rent-roll-noi/cre-noi-spread.json"
```

(`Statement_Category__c` is exactly `CRE_NOI`.)

For reference, here's what the JSON actually sets. Editable codes: `REV_REIMB`, `REV_OTHER`, `VAC_CREDIT`, `CONCESS`, `EXP_TAX`, `EXP_INS`, `EXP_UTIL`, `EXP_MAINT`, `EXP_MGMT`, `EXP_GA`, `CAP_REPLACE`, `CAP_TI`, `CAP_LC`, `CAP_EX`.

```
REV_REIMB = 150,000   REV_OTHER = 20,000
VAC_CREDIT = 60,000   CONCESS = 10,000
EXP_TAX = 180,000   EXP_INS = 40,000   EXP_UTIL = 90,000   EXP_MAINT = 70,000   EXP_MGMT = 55,000   EXP_GA = 25,000
CAP_REPLACE = 50,000   CAP_TI = 30,000   CAP_LC = 10,000   CAP_EX = 20,000
```

**`Gross Potential Rent (GPR)` is not a plain editable code anymore** — it's `isDetailAggregated` (summed live from `Financial_Detail_Item__c` child rows, see use case 10's own README for the feature this introduced). This use case seeds exactly one detail item (`Whole-Building Gross Rent`, $1,200,000) rather than a plain `REV_GPR` line value, so the math below still ties out identically to before — if you want to see the same total broken out across several named tenants instead of one lump sum, see **use case 10 (`10-cre-rent-roll-multi-tenant`)**, which uses this exact same Location/spread shape with 5 itemized tenants summing to the same $1,200,000.

## What to check in the app

Open the spread. **Two** grids render: **CRE NOI Statement** and **Key Ratios**, followed by a one-item "Rent Roll" itemized list beneath the NOI grid.

- `Gross Potential Rent (GPR)` = **1,200,000** — shown as a read-only (grayed-out) cell in the grid; the single "Whole-Building Gross Rent" row in the Rent Roll list below is what actually produces this number now, not a typed value in the grid itself.
- `Total Potential Gross Income` = 1,200,000 + 150,000 + 20,000 = **1,370,000**.
- `Effective Gross Income (EGI)` = 1,370,000 − 60,000 − 10,000 = **1,300,000**.
- `Total Operating Expenses` = 180,000+40,000+90,000+70,000+55,000+25,000 = **460,000**.
- `Net Operating Income (NOI)` = 1,300,000 − 460,000 = **840,000**.
- `Total Capital Costs` = 50,000+30,000+10,000+20,000 = **110,000**.
- `Net Cash Flow (NCF / Below-the-line)` = 840,000 − 110,000 = **730,000**.

### Known gap: 4 Key Ratios rows will show "—" here, and that's expected

The Key Ratios grid shows 7 rows total, but only 3 of them (`Debt Service Coverage Ratio`, `Current Ratio`, `Debt-to-Equity`) have a real Custom Metadata record deployed — those 3 reference Income Statement/Balance Sheet codes that don't exist on a Location spread anyway, so they'll show "—" too. The 4 CRE-specific rows (`CRE Debt Service Coverage Ratio`, `Debt Yield %`, `Capitalization Rate %`, `Operating Expense Ratio`) exist in the app's mock/demo data but have **no deployed `Financial_Line_Item__mdt` record at all** — they simply won't appear in a real org's Key Ratios grid. Even if you created one yourself with a formula like `CRENOI.NOI / BS.LT_DEBT`, it still wouldn't resolve: the `CRENOI` statement-type prefix doesn't exist in the app's prefix table (`STATEMENT_PREFIXES` in `financialGridColumnBuilder.tsx`) today. This isn't something you did wrong — it's a feature gap in the current app, flagged in `FEATURES_AND_OBJECTS.md`.

If you want to see the full Key Ratios grid attempt to render all 7 rows anyway (e.g. to confirm the "—" behavior rather than a missing row), you can reproduce it in **mock mode** (`?mock=1` in the URL) instead, where all 7 rows exist regardless of CMT deployment.
