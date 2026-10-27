# Use Case: Guarantor Spread (Contact)

Exercises the Personal Financial Statement for an individual guarantor. Key Ratios is intentionally excluded from this category — none of its ratio formulas reference Personal Financial Statement codes, so it would only ever render blank.

**Reachable from the UI today**: Home page → "Guarantor" tile, or New Spread dialog → Contact → category is always "Guarantor" (no picker shown, it's the only option for a Contact).

## Before you start

`load-data.sh` (below) runs this for you, but for reference:

```bash
sf project deploy start --source-dir force-app
sf org assign permset --name Spreadsheet_Workbench_Access
```

A Contact needs an Account in most orgs (depends on your org's Contact page layout/validation) — if `load-data.sh` fails because of this, create an Account first and add an `AccountId` field (set to that Account's Id) to the `Contact` record in [`guarantor-spread.json`](./guarantor-spread.json).

## Load the data

`load-data.sh` deploys the metadata (same steps as above, now including the `Financial_Detail_Item__c` object — see the note below) and then runs a single `sf data import tree` against [`guarantor-spread.json`](./guarantor-spread.json) — an sObject tree that creates the Contact, the `Financial_Spread__c`, one `Financial_Period__c`, 3 `Financial_Line_Value__c` records, and 2 `Financial_Detail_Item__c` records in one request:

```bash
cd "use cases/02-guarantor"
./load-data.sh
```

Equivalently, if you've already deployed this session and just want the data:

```bash
sf data import tree --files "use cases/02-guarantor/guarantor-spread.json"
```

One period is enough — nothing on this statement type uses `PREV_PERIOD()`.

For reference, here's what the JSON actually sets. Editable codes: `PFS_CASH`, `PFS_MORTGAGES`, `PFS_OTHER_LIAB`. Calculated: `PFS_TOTAL_ASSETS`, `PFS_TOTAL_LIAB`, `PFS_NET_WORTH`, and (as of this session) `PFS_REAL_ESTATE`/`PFS_INVESTMENTS` — these two are now `isDetailAggregated`, summed live from `Financial_Detail_Item__c` child rows rather than entered directly (see use case 09's own README for the feature this introduced). This use case seeds one detail item for each (same $450,000/$120,000 totals as before), rather than a plain line value, so the math below ties out identically. If you want to see those same totals broken out across several individually-named holdings instead of one lump sum each, see **use case 09 (`09-hnw-individual-detailed`)**.

```
PFS_CASH = 85,000   PFS_REAL_ESTATE = 450,000 (itemized)   PFS_INVESTMENTS = 120,000 (itemized)
PFS_MORTGAGES = 280,000   PFS_OTHER_LIAB = 15,000
```

## What to check in the app

Open the spread. Exactly **one** grid should render: **Personal Financial Statement**, followed by two one-item itemized lists ("Real Estate Holdings" and "Investment Holdings") beneath it. No Key Ratios grid at all — this is correct, not a bug.

- `Real Estate Owned` and `Stocks, Bonds, and Other Investments` are read-only cells in the grid now — their values come from the itemized lists below, not direct entry.
- `Total Assets` = 85,000 + 450,000 + 120,000 = **655,000**
- `Total Liabilities` = 280,000 + 15,000 = **295,000**
- `Net Worth` = 655,000 − 295,000 = **360,000**
- Line item labels use UK terminology: "Cash at Bank and in Hand" (not "Cash on Hand and in Banks").
- Toggle Common-size (%) view — "Cash at Bank and in Hand" should show as a % of Total Assets (≈13.0%).
