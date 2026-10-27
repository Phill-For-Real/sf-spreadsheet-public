# Use Case: Customer Onboarding Tracker

Track customer onboarding milestones across many Accounts. Edit task owners, planned dates, and completion status inline with grouped rows showing onboarding Tasks under their parent Accounts.

**Reachable from the UI today**: Home page → "Marketing and Customer Success" category → "Customer Onboarding Tracker" tile.

## Before you start

`load-data.sh` (below) runs all of this for you, but for reference, it imports sample Account and Task data into your org.

## Load the data

`load-data.sh` imports sample Accounts with onboarding Tasks (`onboarding-accounts-tasks.json`) into your org:

```bash
cd "use cases/15-customer-onboarding-tracker"
./load-data.sh
```

Equivalently, if you've already built this session and just want the data:

```bash
sf data import tree --files "use cases/15-customer-onboarding-tracker/onboarding-accounts-tasks.json"
```

The JSON creates 3 Accounts, each with 2-3 onboarding Tasks. Tasks have a mix of statuses and due dates:
- Some Tasks are already marked "Completed"
- Some Tasks have `ActivityDate` in the past and `Status` NOT "Completed" (these will show an "Overdue" visual indicator in the grid)
- Some Tasks have future due dates

## What to check in the app

1. **Navigate to the tile**: Home → "Marketing and Customer Success" → "Customer Onboarding Tracker"
2. **See grouped rows**: The grid displays Accounts as header rows, each followed by its child Task rows (grouped by Account)
3. **Identify overdue tasks**: Look for Task rows with a visual "Overdue" indicator (red or highlighted styling) — these are Tasks where `Status` is NOT "Completed" AND `ActivityDate` is in the past
4. **Edit inline**: 
   - Click a Task row's "Status" cell and change it from "Not Started" to "Completed" — the row should autosave and the overdue indicator (if present) should clear
   - Click a Task's "Assigned To" (OwnerId) cell and reassign it to a different owner — verify autosave
   - Click a Task's "Due Date" cell and change the date — verify autosave
5. **See autosave in action**: Every inline edit should save automatically after a brief pause (~800ms) without requiring a manual "Save" button
6. **Account columns stay visible**: Even though Accounts are grouped with their Tasks, Account-only columns (like "Industry", "Type", "Phone") should render visibly for Account rows but remain blank for Task rows (not cause errors)

## Data details

The JSON creates:
- **Account 1**: "TechCorp Global"
  - Task 1: "Complete onboarding" – Status "In Progress", ActivityDate in the past → **shows Overdue**
  - Task 2: "Schedule kickoff call" – Status "Not Started", ActivityDate in the past → **shows Overdue**
  - Task 3: "Collect documentation" – Status "Completed", ActivityDate in the past → does NOT show Overdue (already completed)

- **Account 2**: "FinanceHub Inc"
  - Task 4: "Verify account setup" – Status "Not Started", ActivityDate in the future → no Overdue
  - Task 5: "Assign users" – Status "Completed", ActivityDate in the past → no Overdue

- **Account 3**: "RetailCo Partners"
  - Task 6: "Process initial order" – Status "Not Started", ActivityDate in the past → **shows Overdue**
  - Task 7: "Deploy integration" – Status "In Progress", ActivityDate in the future → no Overdue
