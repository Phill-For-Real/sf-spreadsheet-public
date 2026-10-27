# Use Case: Scenario Management (Base / Downside / Stress / Upside)

Exercises Base/Downside/Stress/Upside scenario modeling on a **Business** spread — one spread holding several independent sets of periods, without corrupting the primary (Base) data. This is a cross-cutting feature, not its own statement type, so it's layered on top of the Business use case's data.

**Known requirement before this works at all**: `Scenario__c` is a new field that must be deployed to your org before anything below will succeed — if you haven't already run this once this session:

```bash
sf project deploy start --source-dir force-app/main/default/objects/Financial_Period__c/fields/Scenario__c.field-meta.xml
cd force-app/main/default/uiBundles/sfspreadsheet
npm run graphql:schema
npm run graphql:codegen
npm run build
cd ../../../../..
sf project deploy start --source-dir force-app
sf org assign permset --name Spreadsheet_Workbench_Access
```

(`Scenario__c` needs no separate permission-set entry — it's a `required="true"` field, and Salesforce implicitly grants FLS on required fields to anyone with object-level access, the same as `Period_Type__c`.) Option B's `load-data.sh` runs these same steps for you; Option A (the UI) still needs them done once, manually, first.

## Reachable from the UI today

Open any Business spread with at least one period → **Add Scenario** button in the workbench header → dialog titled "Add scenario" → pick `Downside`, `Stress`, or `Upside` (Base is the source, not an option here) → **Create Scenario**. This clones every Base period (same label/end date/type/sequence) plus every line value onto brand-new period records tagged with your chosen scenario. You then edit the clone directly — e.g. lower `NET_REVENUE` 15% for a Downside case — and every calculated row recomputes through the ordinary formula engine. No special "shock" mechanism exists or is needed.

## Option A: Use the UI (recommended — this is what real users will do)

1. Use the **Business** use case (`use cases/01-business/`) to create a spread with FY2024/FY2025 Base periods and values, if you don't have one already.
2. Open the spread. Click **Add Scenario**. Pick **Downside**. Click **Create Scenario**.
3. The **Scenario: Base / Downside / Stress / Upside** selector in the header switches to "Downside" automatically. The grid now shows the cloned FY2024/FY2025 periods — identical numbers to Base, for now.
4. Edit the Downside scenario's FY2025 `NET_REVENUE` down from 1,100,000 to **935,000** (a 15% decline) directly in the grid. Watch `Gross Profit` and `Profit for the Year` recompute live.
5. Switch the Scenario selector back to **Base** — confirm FY2025's `NET_REVENUE` is still **1,100,000**, completely unaffected by your Downside edit.
6. Click **Compare** (appears once more than one scenario has data) — today this shows which scenarios have a period for each label, not a DSCR/Current Ratio side-by-side table. That richer comparison is a documented follow-up, not built yet — don't expect ratio numbers in this view.

## Option B: Create the second scenario's data directly (to see exactly what "clone" does under the hood)

Bypassing the "Add Scenario" button and creating matching records directly produces an equivalent result to cloning — **except** you have to create the line values yourself too; raw record creation doesn't copy them for you the way the "Add Scenario" button does.

This needs the Business use case's `<SPREAD_ID>` — an **existing** `Financial_Spread__c` Id, not one created in this same step. Find it with:

```bash
sf data query --query "SELECT Id FROM Financial_Spread__c WHERE Spread_Label__c = 'Granite Manufacturing - FY24-FY25'"
```

`load-data.sh` takes that Id as an argument, deploys the `Scenario__c` prerequisite (same steps as above), and runs `sf data import tree` against a generated copy of [`downside-scenario.template.json`](./downside-scenario.template.json):

```bash
cd "use cases/07-scenario-management"
./load-data.sh <SPREAD_ID>
```

**Why this needs a template instead of a plain JSON file**: an sObject tree normally links a child to its parent by *nesting* the child under the parent in the same tree — but here the parent (`Financial_Spread__c`) already exists from the Business use case, and sObject tree import has no syntax for "nest this new record under a parent that already exists in the org." The only way to point a new `Financial_Period__c` at a pre-existing `Financial_Spread__c` is to set its `Financial_Spread__c` lookup to that record's real, already-known Salesforce Id directly — which means the Id has to be known and substituted in before the import runs, not discovered during it. `load-data.sh` does this with a simple `sed` substitution: `downside-scenario.template.json` has `__SPREAD_ID__` everywhere the real Id belongs, and the script writes a copy with that placeholder replaced by your `<SPREAD_ID>` argument to a temp file before calling `sf data import tree --files` on it.

The template creates both Downside `Financial_Period__c` records (FY2024/FY2025, same labels/end dates as the Business use case's Base periods) with all 22 `Financial_Line_Value__c` children — every value from the Business use case's FY2024/FY2025 data, except FY2025's `NET_REVENUE` is lowered to `935,000` instead of `1,100,000` to model a 15% decline.

The `Scenario__c` value is what makes these periods independent from the Base ones that already exist on the same spread — same label/end date is fine and expected (that's exactly what lets the UI match "FY2025 Base" against "FY2025 Downside" as the same nominal period, shown side by side).

## What to check in the app

- Opening the spread with **Base** selected shows only Base's periods/values. Switching to **Downside** shows only Downside's — the two never mix in the same grid.
- Every calculated row (Gross Profit, Profit for the Year, Total Assets, Key Ratios, the Cash Flow Statement) recomputes correctly and independently for whichever scenario is selected. If you also built the Business use case's Cash Flow Statement, confirm Downside's Cash Flow Statement figures reflect Downside's own period-over-period deltas, not Base's.
- If the spread has a **Projected** period, confirm the live revenue/COGS/opex auto-fill (see `Financial_Assumption__c` in the Business use case) chains correctly within each scenario and never pulls a "previous period" from the other scenario — this exact cross-contamination was a real bug found and fixed while building this feature; if you see a Projected period's figures look implausible after switching scenarios, that would be a regression worth reporting.
- **Add Period** while viewing a non-Base scenario — the new period should land in that scenario, not silently default to Base.
