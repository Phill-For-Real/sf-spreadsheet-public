# Use Case: Customer Onboarding Tracker

Track customer onboarding milestones across many Accounts. Edit task owners, planned dates, and completion status inline with grouped rows showing onboarding Tasks under their parent Accounts.

**Reachable from the UI today**: Home page → "Marketing and Customer Success" category → "Customer Onboarding Tracker" tile.

## Before you start

`load-data.sh` (below) runs all of this for you, but for reference, it imports sample Account and Task data into your org. The data consists of 3 Accounts with 7 onboarding Tasks total, each Task genuinely linked to its parent Account via `Task.WhatId`.

## Load the data

`load-data.sh` runs a single `sf data import tree` against [`onboarding-accounts-tasks.json`](./onboarding-accounts-tasks.json) — Tasks are nested under their parent Account via the `Tasks` child-relationship name (the same nested-tree pattern `use cases/01-business` uses for its Financial Periods), so every created Task's `WhatId` points at its real parent Account's Id in one request, with no manual follow-up step:

```bash
cd "use cases/15-customer-onboarding-tracker"
./load-data.sh
```

Equivalently, if you've already run the script and just want to re-import the data:

```bash
sf data import tree --files "use cases/15-customer-onboarding-tracker/onboarding-accounts-tasks.json"
```

The data creates:
- **TechCorp Global** - 3 Tasks (mix of statuses and due dates)
- **FinanceHub Inc** - 2 Tasks
- **RetailCo Partners** - 2 Tasks

Tasks have a mix of statuses and due dates:
- Some Tasks are already marked "Completed"
- Some Tasks have `ActivityDate` in the past and `Status` NOT "Completed" (these will show an "Overdue" visual indicator in the grid)
- Some Tasks have future due dates

## What to check in the app

1. **Navigate to the tile**: Home → "Marketing and Customer Success" → "Customer Onboarding Tracker"
2. **See grouped rows**: The grid displays Accounts as header rows, each followed by its child Task rows (grouped by Account, matched via Task.WhatId)
3. **Identify overdue tasks**: Look for Task rows with a visual "Overdue" indicator (red or highlighted styling) — these are Tasks where `Status` is NOT "Completed" AND `ActivityDate` is in the past
4. **Edit inline**:
   - Click a Task row's "Status" cell and change it from "Not Started" to "Completed" — the row should autosave and the overdue indicator (if present) should clear
   - Click a Task's "Assigned To" (OwnerId) cell and reassign it to a different owner — verify autosave
   - Click a Task's "Due Date" cell and change the date — verify autosave
5. **See autosave in action**: Every inline edit should save automatically after a brief pause (~800ms) without requiring a manual "Save" button
6. **Account columns stay visible**: Even though Accounts are grouped with their Tasks, Account-only columns (like "Industry", "Type", "Phone") should render visibly for Account rows but remain blank for Task rows (not cause errors)

## Data details

The JSON file creates standard Salesforce objects, one Account tree per account with its Tasks nested inside:

**TechCorp Global** (Industry: Technology):
1. "Call" – Status "In Progress", ActivityDate 2026-10-20 (past → Overdue)
2. "Call" – Status "Not Started", ActivityDate 2026-10-18 (past → Overdue)
3. "Other" – Status "Completed", ActivityDate 2026-10-15 (not overdue because completed)

**FinanceHub Inc** (Industry: Banking):
4. "Other" – Status "Not Started", ActivityDate 2026-11-15 (future → not overdue)
5. "Call" – Status "Completed", ActivityDate 2026-10-10 (not overdue because completed)

**RetailCo Partners** (Industry: Retail):
6. "Send Quote" – Status "Not Started", ActivityDate 2026-10-22 (past → Overdue)
7. "Other" – Status "In Progress", ActivityDate 2026-11-05 (future → not overdue)

Task `Subject` values use the org's actual Subject picklist (`Call`/`Send Letter`/`Send Quote`/`Other`) rather than free text.
