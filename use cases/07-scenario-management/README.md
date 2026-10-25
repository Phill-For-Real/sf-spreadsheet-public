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

(`Scenario__c` needs no separate permission-set entry — it's a `required="true"` field, and Salesforce implicitly grants FLS on required fields to anyone with object-level access, the same as `Period_Type__c`.)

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

Bypassing the "Add Scenario" button and creating matching records by hand produces an equivalent result to cloning — **except** you have to create the line values yourself too; raw record creation doesn't copy them for you the way the "Add Scenario" button does.

Using the same `<SPREAD_ID>` and the FY2024/FY2025 period labels/dates from the Business use case:

```bash
sf data create record --sobject Financial_Period__c --values \
  "Financial_Spread__c='<SPREAD_ID>' Period_Label__c='FY2024' Period_End_Date__c='2024-12-31' Period_Type__c='Historical' Sequence__c='1' Scenario__c='Downside'"
# note <DOWNSIDE_PERIOD_1_ID>

sf data create record --sobject Financial_Period__c --values \
  "Financial_Spread__c='<SPREAD_ID>' Period_Label__c='FY2025' Period_End_Date__c='2025-12-31' Period_Type__c='Historical' Sequence__c='2' Scenario__c='Downside'"
# note <DOWNSIDE_PERIOD_2_ID>
```

Then re-enter every value from the Business use case's FY2024/FY2025 data onto these two new period Ids (11 codes × 2 periods), with FY2025's `NET_REVENUE` lowered to `935000` instead of `1100000` to model the 15% decline:

```bash
sf data create record --sobject Financial_Line_Value__c --values \
  "Financial_Period__c='<DOWNSIDE_PERIOD_ID>' Line_Item_Code__c='<CODE>' Value__c='<AMOUNT>'"
```

The `Scenario__c` value is what makes these periods independent from the Base ones that already exist on the same spread — same label/end date is fine and expected (that's exactly what lets the UI match "FY2025 Base" against "FY2025 Downside" as the same nominal period, shown side by side).

## What to check in the app

- Opening the spread with **Base** selected shows only Base's periods/values. Switching to **Downside** shows only Downside's — the two never mix in the same grid.
- Every calculated row (Gross Profit, Profit for the Year, Total Assets, Key Ratios, the Cash Flow Statement) recomputes correctly and independently for whichever scenario is selected. If you also built the Business use case's Cash Flow Statement, confirm Downside's Cash Flow Statement figures reflect Downside's own period-over-period deltas, not Base's.
- If the spread has a **Projected** period, confirm the live revenue/COGS/opex auto-fill (see `Financial_Assumption__c` in the Business use case) chains correctly within each scenario and never pulls a "previous period" from the other scenario — this exact cross-contamination was a real bug found and fixed while building this feature; if you see a Projected period's figures look implausible after switching scenarios, that would be a regression worth reporting.
- **Add Period** while viewing a non-Base scenario — the new period should land in that scenario, not silently default to Base.
