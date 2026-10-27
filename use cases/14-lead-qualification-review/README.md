# Use Case: Lead Qualification Review

Review and normalize Lead details before routing or conversion, with multi-row validation and lead-scoring comparisons. Identifies leads missing critical information (company, contact details, or a rating score), suggests bulk reassignments to sales owners, and provides inline corrections with autosave.

**Reachable from the UI**: Home page → "Marketing and Customer Success" → "Lead Qualification Review" tile.

## Before you start

`load-data.sh` (below) runs all of this for you, but for reference, it creates the sample Lead records via `sf data import tree` against a single sObject tree:

```bash
cd "use cases/14-lead-qualification-review"
./load-data.sh
```

## Load the data

`load-data.sh` creates 6 standalone Lead records in a single sObject tree import:

```bash
cd "use cases/14-lead-qualification-review"
./load-data.sh
```

The data includes:
- **1 lead with both Email and Phone empty** (triggers "Missing Contact Info" warning)
- **1 lead with Rating omitted** (triggers "Unqualified but not Converted" info flag)
- **4 fully clean leads** (all required/recommended fields present) to show a non-flagged row

## Demo Walkthrough

1. **Navigate to Lead Qualification Review**
   - From the Home page, click "Marketing and Customer Success" category
   - Click the "Lead Qualification Review" tile

2. **Observe the flagged rows**
   - The grid displays all leads with a "Flags" column on the left
   - Hover over the flag icons to see the violation messages:
     - Red error icon (⛔): Company is required / missing (not applicable — Company is required in Salesforce)
     - Yellow warning icon (⚠️): At least email or phone is required
     - Blue info icon (ℹ️): Rating not yet assigned

3. **Fix a row inline**
   - Click a cell in the "Email" or "Phone" column to add contact info
   - The row's warning flag disappears once one of these is filled
   - Alternatively, click "Rating" and select "Hot", "Warm", or "Cool" to clear the info flag
   - Watch the "unsaved changes" counter increase and, after ~800ms of no edits, autosave kicks in ("All changes saved" appears)

4. **Bulk-assign leads to an owner**
   - Click the checkbox in any row to select it (hold Shift/Cmd for multi-select)
   - In the toolbar above the grid, enter an Owner ID in the text input (e.g., paste `005MOCK000000001AAA` for a mock owner, or a real Salesforce User ID from your org)
   - Click "Assign Selected (N) to Owner"
   - The OwnerId column updates for all selected rows in one undo-able action
   - Autosave persists the changes

5. **Undo/Redo**
   - Use Ctrl+Z (Cmd+Z on Mac) to undo any edit or bulk action
   - Use Ctrl+Y (Cmd+Y on Mac) to redo

## Notes

- **Mock mode**: If you run this against a sandboxed dev org with `?mock=1` (or if mock mode is your local default), the 6 leads are generated in-memory with deterministic pseudo-random data. Editing and autosaving work the same way, but changes do not persist across page reloads.
- **Live org mode**: Without `?mock=1`, the sample data from `lead-qualification-leads.json` (created by `./load-data.sh`) is loaded from Salesforce and edited in place.
- **Permissions**: The Spreadsheet_Workbench_Access permission set grants Read and Edit access to the Lead object and to Phone, Email, LeadSource, and Rating fields. Company, Status, and OwnerId are implicitly grantable once Lead Read/Edit is present.
