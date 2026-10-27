# Use Case: CRE Multi-Tenant Rent Roll (Itemized Gross Potential Rent)

Exercises the same **itemized detail list** feature as use case 09, configured for Rent Roll tenants instead of HNW holdings — `Gross Potential Rent (GPR)` on the Net Operating Income Statement is now **calculated** (`isDetailAggregated`), summed live from however many named tenant rows exist for the period, instead of one opaque "whole-building rent" number. Everything downstream (Total Potential Gross Income, EGI, NOI, NCF) recomputes through the exact same formula chain use case 05 already exercises — this use case proves that chain still works unchanged when its top input becomes a roll-up instead of a typed cell.

**Reachable from the UI today**: Home page → "CRE Rent Roll / NOI" tile, or New Spread dialog → Location → category "CRE Rent Roll / NOI". Once the grid renders, an itemized "Rent Roll" list with its own **Add Tenant** button appears directly beneath the Net Operating Income Statement grid, one per period — this is the only way to change `Gross Potential Rent (GPR)` now; that cell is read-only in the grid itself.

## Before you start

```bash
sf project deploy start --source-dir force-app
sf org assign permset --name Spreadsheet_Workbench_Access
```

## Load the data

```bash
cd "use cases/10-cre-rent-roll-multi-tenant"
./load-data.sh
```

This creates one Location (**Harborview Corporate Center**), one `Financial_Spread__c` (category `CRE_NOI`), one `Financial_Period__c` ("FY2026"), 14 `Financial_Line_Value__c` records (every CRE_NOI code except `REV_GPR`, which is no longer a plain line value), and 5 `Financial_Detail_Item__c` records:

| Tenant | Suite | Sq Ft | Lease End | Annual Rent |
|---|---|---|---|---|
| Pinnacle Law Group | 500 | 18,000 | 2029-08-31 | $420,000 |
| Meridian Financial Advisors | 400 | 13,000 | 2027-11-30 | $310,000 |
| Coastal Design Studio | 210 | 7,500 | 2026-05-31 | $215,000 |
| Sunrise Medical Partners | 310 | 6,200 | 2028-02-28 | $180,000 |
| Oak & Iron Coffee Co. | 105 | 1,800 | 2026-09-30 | $75,000 |

(These 5 tenants and the other 14 line items were deliberately chosen to sum to the exact same figures as use case 05's `Riverfront Plaza` spread, so the math below reads identically to that use case's own README — the only thing that's changed is *how* Gross Potential Rent is built up.)

## What to check in the app

Open the Harborview Corporate Center spread. Two grids render: **Net Operating Income Statement** and **Key Ratios**, followed by the itemized Rent Roll list.

- `Gross Potential Rent (GPR)` = 420,000 + 310,000 + 215,000 + 180,000 + 75,000 = **$1,200,000.00** — computed, not entered; the cell is read-only in the grid.
- `Total Potential Gross Income` = 1,200,000 + 150,000 (reimbursements) + 20,000 (other income) = **$1,370,000.00**.
- `Effective Gross Income (EGI)` = 1,370,000 − 60,000 (vacancy) − 10,000 (concessions) = **$1,300,000.00**.
- `Total Operating Expenses` = 180,000+40,000+90,000+70,000+55,000+25,000 = **$460,000.00**.
- `Net Operating Income (NOI)` = 1,300,000 − 460,000 = **$840,000.00**.
- `Net Cash Flow (NCF)` = 840,000 − 110,000 (total capital costs) = **$730,000.00**.
- The **"Rent Roll"** list shows "Tenants (5) — Total: $1,200,000.00" with every tenant's suite/sq ft/lease end shown inline and its own delete (trash) button.
- Click **Add Tenant** and add a 6th tenant (e.g. $60,000, Suite 600) — confirm `Gross Potential Rent (GPR)` immediately becomes $1,260,000.00 and `NOI` recomputes to $900,000.00, with no page reload or separate save step.
- Delete one of the 5 seeded tenants and confirm `Gross Potential Rent (GPR)` drops by exactly that tenant's rent, and `NOI` drops by the same amount (nothing else in the chain changed).
- Compare against use case 05 (`Riverfront Plaza`) side by side if you want to see the exact same NOI/EGI/NCF figures produced two different ways — use case 05 seeds a single "Whole-Building Gross Rent" detail item for the full $1,200,000, while this use case breaks the identical total out across 5 named tenants. Both are itemized (neither writes a plain `REV_GPR` line value anymore — that would simply be ignored, since the field no longer reads from one), just at different levels of granularity.
