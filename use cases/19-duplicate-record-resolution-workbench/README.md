# Use Case: Duplicate Record Resolution Workbench

This tool helps users review and compare duplicate record candidates side by side, selecting preferred field values for merge planning. It is a **staging and review tool only** — no merges are executed here. Finalizing a merge requires a separately validated server operation.

## Reachable from the UI

Home page → "Data Governance and Platform Administration" → "Duplicate Record Resolution Workbench" tile. The tool displays all DuplicateRecordSet records with their candidate records (Accounts or Contacts).

## Before you start

`load-data.sh` (below) runs the data import for you. It requires the Salesforce CLI (`sf`) to be installed and authenticated to your org.

## Load the data

`load-data.sh` imports sample duplicate candidate data in two phases:

1. **Phase 1**: Imports two similar Account records (`duplicate-accounts.json`) and captures their real IDs.
2. **Phase 2**: Creates a DuplicateRecordSet with DuplicateRecordItem records that reference the real Account IDs from Phase 1.

Run it from this directory:

```bash
cd "use cases/19-duplicate-record-resolution-workbench"
./load-data.sh
```

The script outputs the JSON responses from both `sf data import tree` calls, plus a final `sf data query` confirming that the DuplicateRecordItem.RecordId values genuinely point to the created Account IDs.

### What gets imported

**Accounts:**
- **Acme Corporation** (Phone: +1-555-0100, Website: https://www.acmecorp.com)
- **Acme Corp** (Phone: +1-555-0101, Website: https://www.acme-corp.com)

Both are in Manufacturing, type Customer - Direct. Their names, phone numbers, and websites are deliberately similar but not identical, simulating a realistic duplicate scenario.

**DuplicateRecordSet:**
- **Acme Duplicate Set** — a single DuplicateRecordSet (with DuplicateRuleId pointing to the org's standard Account duplicate rule) with 2 DuplicateRecordItem records pointing to the two Account IDs created above.

## What to check in the app

1. **Open the Duplicate Record Resolution Workbench** from the Home page.
2. **See a comparison card** titled "Acme Duplicate Set" with two columns (one per candidate Account).
3. **Compare fields side by side:**
   - Name: "Acme Corporation" vs. "Acme Corp"
   - Phone: "+1-555-0100" vs. "+1-555-0101"
   - Website: "https://www.acmecorp.com" vs. "https://www.acme-corp.com"
   - Industry: "Manufacturing" (same for both)
   - Type: "Customer - Direct" (same for both)
4. **Click to mark preferred values:**
   - Click any field cell (e.g., the Name cell under "Acme Corporation") to mark it as preferred.
   - A radio button appears, and the cell highlights in blue to show it's selected.
5. **Confirm the staging note:**
   - At the top of the page, a yellow banner reads: "This tool compares candidates and lets you select preferred values for planning. Finalizing a merge requires a separately validated server operation that is not performed here."
6. **Verify NO merge happens:**
   - There is no "Merge" button, no "Save" button, and no autosave.
   - Your selections stay in local browser state only — they do not persist to Salesforce.
   - Close the page and re-open it; your preferred-value selections will be gone.

## Stage-Only Design

This tool is designed to be **completely non-destructive**:

- **No Salesforce writes** — nothing is saved to the org.
- **Local state only** — all preferred-value selections live in React useState and disappear on page reload.
- **No merge execution** — even a theoretical "Merge" button does not exist; the tool does not call any Salesforce merge APIs.

If you want to actually merge records in Salesforce, you must use a separately validated server-side operation (e.g., an Apex batch job, a managed package merge feature, or direct Account record consolidation outside this tool).

## Data structure details

### Two-phase import approach (critical: sf data import tree bug)

The `sf data import tree` CLI has a known bug: it fails with a misleading `FlsError` when a JSON file has 2+ distinct top-level sObject types, even if permissions are correctly granted. To work around this:

- **Phase 1** (`duplicate-accounts.json`): Creates only Account records (one top-level type).
- **Phase 2** (`duplicate-record-sets.json`): Creates DuplicateRecordSet and DuplicateRecordItem as a properly nested tree (DuplicateRecordItem is the child relationship under DuplicateRecordSet).

`load-data.sh` runs Phase 1, parses the resulting Account IDs from the JSON output using `jq`, then substitutes those real IDs into Phase 2 (via `sed` substitution into a template file) before importing the duplicate set. This ensures DuplicateRecordItem.RecordId references real Account IDs created by Phase 1, and the final `sf data query` confirms it.

### Permissions already granted

The org's `Spreadsheet_Workbench_Access` permission set already includes:
- Account: Read + Edit
- Contact: Read
- DuplicateRecordSet: Read + Create (NOT Edit — these are immutable in Salesforce once created)
- DuplicateRecordItem: Read + Create (NOT Edit)

No further permission setup is needed.
