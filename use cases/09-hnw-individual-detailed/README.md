# Use Case: High-Net-Worth Individual (Itemized Real Estate / Investment Holdings)

Exercises the **itemized detail list** feature on a Personal Financial Statement — a new `Financial_Detail_Item__c` child object that lets a `Real Estate Owned` or `Stocks, Bonds, and Other Investments` total be built from individually-named holdings (a specific property, a specific brokerage account) instead of one opaque number. This is a genuinely new mechanism, not a richer version of use case 02's data: `PFS_REAL_ESTATE`/`PFS_INVESTMENTS` are no longer manually-entered cells at all — they're now **calculated** (`isDetailAggregated`), summed live from however many holding rows exist for that period.

**Reachable from the UI today**: Home page → "Guarantor" tile, or New Spread dialog → Contact → category "Guarantor" (the only option). Once the Personal Financial Statement grid renders, two itemized lists ("Real Estate Holdings" and "Investment Holdings") appear directly beneath it with their own **Add Holding** buttons — these are the only way to change `Real Estate Owned`/`Stocks, Bonds, and Other Investments` now; both cells are read-only in the grid itself.

## Before you start

```bash
sf project deploy start --source-dir force-app
sf org assign permset --name Spreadsheet_Workbench_Access
```

## Load the data

```bash
cd "use cases/09-hnw-individual-detailed"
./load-data.sh
```

This creates one Contact (**Victoria Ashford**), one `Financial_Spread__c` (category `Guarantor`), one `Financial_Period__c` ("Current"), 3 `Financial_Line_Value__c` records (`PFS_CASH`, `PFS_MORTGAGES`, `PFS_OTHER_LIAB` — the 3 codes that are still plain manual entry), and 5 `Financial_Detail_Item__c` records:

| Holding | Target | Amount |
|---|---|---|
| Primary Residence - 48 Birchwood Lane | `PFS_REAL_ESTATE` | $1,200,000 |
| Lake Tahoe Vacation Home | `PFS_REAL_ESTATE` | $850,000 |
| Morgan Stanley Brokerage Account | `PFS_INVESTMENTS` | $680,000 |
| Meridian Growth Partners III (PE Stake) | `PFS_INVESTMENTS` | $400,000 |
| 42ft Sailboat "Windward" | `PFS_INVESTMENTS` | $220,000 |

## What to check in the app

Open Victoria Ashford's spread. One grid renders: **Personal Financial Statement**, followed immediately by two itemized lists.

- `Real Estate Owned` = 1,200,000 + 850,000 = **$2,050,000.00** — computed, not entered; the cell itself is grayed out/read-only in the grid (it has no "Add" affordance in the grid — editing happens only in the list below).
- `Stocks, Bonds, and Other Investments` = 680,000 + 400,000 + 220,000 = **$1,300,000.00**.
- `Total Assets` = 150,000 (cash) + 2,050,000 + 1,300,000 = **$3,500,000.00**.
- `Total Liabilities` = 620,000 + 45,000 = **$665,000.00**.
- `Net Worth` = 3,500,000 − 665,000 = **$2,835,000.00**.
- The **"Real Estate Holdings"** list shows "Holdings (2) — Total: $2,050,000.00" with both properties listed by name, each with its own delete (trash) button.
- The **"Investment Holdings"** list shows "Holdings (3) — Total: $1,300,000.00" similarly.
- Click **Add Holding** on either list — a dialog opens asking for Name, Amount, Sub-Type, Location, and Acquired (the same 5 fields every holding above was seeded with, labeled for the HNW context). Add a holding (e.g. a $50,000 "Classic Car Collection") and confirm `Real Estate Owned`/`Stocks, Bonds, and Other Investments` (whichever list you added to) and `Net Worth` update immediately — no page reload, no separate save step.
- Delete one of the seeded holdings and confirm the corresponding total — and `Net Worth` — drops by exactly that holding's amount.
- This is the same generic `Financial_Detail_Item__c` mechanism used by use case 10's Rent Roll tenants — one object, one UI component (`DetailItemList.tsx`), configured by `Detail_Type__c`/`Target_Line_Item_Code__c` rather than two bespoke features. Compare the two use cases if you want to see the same list UI driving a completely different statement type.
