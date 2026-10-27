# Use Case: Support Queue Load Balancer

Reallocate Cases between agents and queues while seeing workload totals, priority mix, and assignment constraints in real time. Monitor live preview of workload distribution as you reassign Cases, then autosave the changes.

## Reachable from the UI

Home page → "Customer Service and Support" category → "Support Queue Load Balancer" tile.

## Before you start

`load-data.sh` (below) runs all of this for you — it loads a set of sample Cases into your org.

## Load the data

Run the data import from the use case directory:

```bash
cd "use cases/13-support-queue-load-balancer"
./load-data.sh
```

Equivalently, if you've already deployed this session and just want the data:

```bash
sf data import tree --files "use cases/13-support-queue-load-balancer/support-cases.json"
```

The script creates one Account and 8 sample Cases with varied Priority (mix of Critical/High/Medium/Low) and Status values, all initially owned by the current running user.

## What to check in the app

1. **Open the tile**: Home → Customer Service and Support → Support Queue Load Balancer. The grid loads the sample Cases from `support-cases.json`.

2. **Observe the initial workload distribution**: The "Workload by Owner" summary table below the grid shows:
   - Owner Name (the assignee)
   - Total: count of Cases owned
   - Critical, High, Medium, Low: breakdown by priority

3. **Reassign Cases to test the live preview**:
   - Click the "Owner" column header to see it's editable (it shows a dropdown of assignee options).
   - Select a Case in an overloaded row (high total count or many Critical/High priorities).
   - Click the Owner cell and pick a different assignee from the dropdown (e.g., another agent or queue).
   - **Before saving**, observe the Workload by Owner table update instantly:
     - The previous owner's total decreases.
     - The new owner's total increases.
     - Priority counts re-tally for both owners.
   - Reassign 2-3 more Cases to see the table respond in real time.

4. **Confirm autosave**:
   - Wait ~1 second after finishing edits.
   - A success message appears: "All changes saved".
   - Reload the page — the new assignments persist.

5. **Test edge cases**:
   - Try creating a new Case and assigning it (if permitted in your org).
   - Reassign a Case to the same owner twice in a row — the preview should stabilize on the first change.
   - Reassign all Cases from one queue/agent to another — the source owner should disappear from the Workload table when they have zero Cases.

## Signature features

- **Live workload preview**: Workload by Owner table updates instantly as you reassign Cases, _before_ you save.
- **Bulk reassignment**: Reassign multiple Cases via the editable OwnerId dropdown column.
- **Owner polymorphism**: OwnerId can be a User or a Group (queue) — both are shown in the picker and Workload table.
- **Priority-aware summaries**: Breakdown by Critical/High/Medium/Low lets you spot overloaded team members with high-priority cases.
- **Autosave**: Changes persist automatically ~1 second after editing stops.
