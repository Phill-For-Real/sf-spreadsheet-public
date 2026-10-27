# Use Case: Bulk Record Ownership Manager

Review and stage reassignment of record ownership across teams using a mixed grid of Account, Opportunity, and Case records. Preview distribution changes before executing (which requires an approved service outside this tool).

**Reachable from the UI**: Home page → "Data Governance and Platform Administration" → "Bulk Record Ownership Manager" tile.

## Before you start

`load-data.sh` (below) runs all of this for you, but for reference, it deploys the metadata and then creates sample records:

```bash
sf data import tree --files "use cases/20-bulk-record-ownership-manager/ownership-records.json"
```

## Load the data

`load-data.sh` runs a single `sf data import tree` against [`ownership-records.json`](./ownership-records.json) — an sObject tree that creates one Account root with both Opportunities and Cases nested under it:

```bash
cd "use cases/20-bulk-record-ownership-manager"
./load-data.sh
```

The Account is created fresh (`TechVenture Solutions`) with 3 Opportunities and 2 Cases — all pre-populated with realistic owners and data.

## Demo walkthrough

1. **Open the tile**: Home page → "Data Governance and Platform Administration" → "Bulk Record Ownership Manager"
2. **See the grid**: The grid loads with 6 rows:
   - 1 Account row (TechVenture Solutions)
   - 3 Opportunity rows (all related to that Account)
   - 2 Case rows (all related to that Account)
3. **Review current owners**: The "Owner.Name" and "OwnerId" columns show each record's current owner across the mixed set of objects.
4. **Select rows and stage a change**:
   - Select 3-4 rows across different object types (e.g., 1 Opportunity, 1 Case, 1 Account)
   - Enter a target owner ID or name in the toolbar (e.g., `005MOCK000000001AAA` or `Alex Rivera`)
   - Click "Stage Ownership Change for Selected"
5. **See the Proposed Owner column**: The new "Proposed Owner" column populates for the selected rows with the value you entered.
6. **Watch the Distribution Preview**:
   - The "Before" section shows the original owner counts
   - The "After" section updates to reflect the staged changes, demonstrating how ownership would be redistributed
7. **Note the warning banner**: Ownership changes staged here are for planning and review only. No actual Salesforce records are modified. Executing a real ownership change requires an approved service or process.
8. **Clear or modify staged changes** by selecting different rows and entering a different target owner, or by refreshing the page to discard all staged changes.

## Important note

This tool is explicitly **STAGE-ONLY**. It allows you to plan, preview, and review bulk ownership changes across Account, Opportunity, and Case records in one interface. However:

- **No Salesforce records are modified** by staging changes in this tool
- The "Proposed Owner" column is a local planning view only
- Executing a real ownership reassignment — which can trigger sharing rule cascades, notification workflows, and audit logs — requires an approved external service or workflow process outside this tool

Use this tool to validate your redistribution strategy, then hand off the final changeset to an approved ownership-management service for execution.
