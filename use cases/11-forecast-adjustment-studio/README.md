# Use Case: Forecast Adjustment Studio

Bulk edit Opportunity fields (Probability, Amount, CloseDate, StageName) and see live what-if forecast calculations showing the impact on your sales pipeline.

**Reachable from the UI today**: Home page → Sales and Revenue Operations → Forecast Adjustment Studio tile. Click it to open the studio with sample Opportunities ready to edit.

## Before you start

`load-data.sh` (below) runs all of this for you — you don't need to do anything else. Unlike the Financial Spreading use cases, the Forecast Adjustment Studio does NOT re-deploy metadata or rebuild the UI Bundle; all prerequisites are already handled by the operator.

## Load the data

`load-data.sh` runs a single `sf data import tree` against [`forecast-opportunities.json`](./forecast-opportunities.json), creating one Account (TechVision Solutions Inc) and five Opportunities with varied StageName/Probability/Amount combinations:

```bash
cd "use cases/11-forecast-adjustment-studio"
./load-data.sh
```

Equivalently, if you prefer to run just the data import without the script wrapper:

```bash
sf data import tree --files "use cases/11-forecast-adjustment-studio/forecast-opportunities.json"
```

The data creates:
- **TechVision Solutions Inc** (Account)
  - Enterprise Platform Implementation: $450k @ 25% probability → $112.5k projected
  - Data Analytics Module Expansion: $275k @ 40% → $110k projected
  - Annual Maintenance Renewal: $125k @ 75% → $93.75k projected
  - Custom Integration Services: $185k @ 50% → $92.5k projected
  - Cloud Migration Consulting: $325k @ 100% (Closed Won) → $325k projected

**Committed (Original) Total Projected Revenue = $734k**

## What to check in the app

1. **Open the studio**: Home page → Sales and Revenue Operations → Forecast Adjustment Studio tile
2. **Verify the grid loads**: The five Opportunities appear with Name, Account.Name, StageName, Amount, CloseDate, Probability, NextStep, and Owner.Name columns
3. **Check the summary numbers**:
   - Projected Revenue (Committed): Shows ~$734k (the sum of original saved values: 112.5 + 110 + 93.75 + 92.5 + 325)
   - Projected Revenue (Draft): Also shows ~$734k initially (no unsaved edits yet)
4. **Edit a Probability**: Click the Probability cell for "Enterprise Platform Implementation" and change 25 to 75
   - Projected Revenue (Committed) should stay at ~$734k
   - Projected Revenue (Draft) should jump to ~$886k (450k*0.75 = 337.5k instead of 112.5k; gain of 225k)
   - The impact line should show +$151.5k
5. **Edit an Amount**: Change the Amount for "Data Analytics Module Expansion" from 275000 to 400000
   - Projected Revenue (Draft) should update again (275*0.4 = 110 → 400*0.4 = 160; gain of 50k from original 734k = 784k)
   - Impact line reflects all cumulative edits
6. **Observe autosave**: After a few seconds of inactivity, a "All changes saved" message appears at the top, and the Committed number updates to reflect the saved values
7. **Confirm the values are saved**: Refresh the page — the grid reloads and shows your edited values in the Probability and Amount columns
8. **Try another edit**: Change StageName for any Opportunity, watch the Draft number update, confirm autosave fires after 800ms of inactivity

## Expected values after the demo edits

Starting from the committed state (734k), if you make the two edits above:
- Enterprise Platform Implementation Probability: 25 → 75 (450k * 0.75 = 337.5k vs 112.5k; +225k)
- Data Analytics Module Expansion Amount: 275k → 400k (400k * 0.4 = 160k vs 110k; +50k)
- Annual Maintenance Renewal (no edit): 93.75k
- Custom Integration Services (no edit): 92.5k
- Cloud Migration Consulting (no edit): 325k
- **Projected Revenue (Draft) = 337.5 + 160 + 93.75 + 92.5 + 325 = 1,008.75k**
- **Impact = +274.75k from Committed**

## How the calculation works

- **Committed Projected Revenue** = sum of (Amount × Probability / 100) for each Opportunity, using ORIGINAL saved values
- **Draft Projected Revenue** = sum of (Amount × Probability / 100) for each Opportunity, using CURRENT (possibly edited, not-yet-saved) values
- Both are calculated live as you edit cells; the numbers update in real time
- When autosave fires (~800ms after your last edit), the Committed number updates to match the Draft if all edits saved successfully
- The **Impact** line shows Draft − Committed to highlight the net change to your forecast
