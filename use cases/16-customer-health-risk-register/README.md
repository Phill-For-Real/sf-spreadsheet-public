# Use Case: Customer Health Risk Register

Exercises the Customer Health Risk Register — a planning-only dashboard for reviewing Account health, identifying risks, proposing interventions, and tracking ownership of corrective actions. All fields are synthetic (computed on the client and never saved to Salesforce) and designed for collaboration and scenario planning.

**Reachable from the UI today**: Home page → "Marketing and Customer Success" category → "Customer Health Risk Register" tile.

## Before you start

`load-data.sh` (below) runs all of this for you, but for reference:

```bash
sf data import tree --files "use cases/16-customer-health-risk-register/health-register-accounts.json"
```

(No metadata deploy, schema rebuild, or codegen — this use case uses only real Account fields and creates only Accounts via the tree import. All risk/health/action fields are computed and staged purely in the browser.)

## Load the data

`load-data.sh` runs a single `sf data import tree` against [`health-register-accounts.json`](./health-register-accounts.json) — an sObject tree that creates 5 new Account records:

```bash
cd "use cases/16-customer-health-risk-register"
./load-data.sh
```

Equivalently, if you just want the data without redeploying:

```bash
sf data import tree --files "use cases/16-customer-health-risk-register/health-register-accounts.json"
```

The JSON creates new Accounts with varied `Industry` and `Type` values so the mock health scores (computed deterministically from Account ID) will show visual variance. Names are descriptive enough to find them quickly in the UI.

## What to check in the app

1. **Open the Customer Health Risk Register tile** from Home → Marketing and Customer Success category.
2. **Observe computed columns**:
   - **Health Score** (read-only): automatically computed for each Account, range 0-100, deterministically derived from the Account's ID (same Account always has the same score, different Accounts have different scores). No formula exists in Salesforce; this is pure client-side logic.
   - **Risk Level** (editable): pre-populated based on Health Score (score < 40 → "Critical", < 60 → "High", < 80 → "Medium", else "Low"). Rendered as a picklist dropdown, fully editable per-row.
   - **Proposed Action** (editable): free-text field for documenting the intervention plan.
   - **Intervention Owner** (editable): free-text field for the name/email of the person responsible.
3. **Bulk action**: Select 2 or 3 accounts (using the checkbox column) and click "Set Risk Level for Selected" → choose a level (e.g., "Critical") → all selected rows update in one undo-able action.
4. **Edit inline**: Double-click or click any editable cell and modify Risk Level, Proposed Action, or Intervention Owner. Dirty cells are visually highlighted.
5. **Undo/Redo**: Use Ctrl+Z / Ctrl+Y (or Cmd+Z / Cmd+Y on Mac) to undo/redo any change, including bulk actions.
6. **Reload the page**: All changes (Risk Level, Proposed Action, Intervention Owner, Health Score) reset to defaults — nothing is persisted to Salesforce. The information banner at the top confirms this: "Changes here are for planning only and are not saved to Salesforce."

## Design decisions

- **No Salesforce persistence**: Risk Level, Proposed Action, Intervention Owner, and Health Score are all **synthetic fields** that exist only in the browser draft store. They are never sent to `Account.updateRecords()`. This page is intentionally a **staging/planning tool**, not a real system-of-record update.
- **Deterministic Health Scores**: Each Account's Health Score is computed the same way every page load using a deterministic hash of the Account ID (no database round-trip), ensuring consistency without requiring a custom field or calculation.
- **Account-only grid**: The grid shows only Accounts (no child records or related objects) — simple 1:1 flat record representation using the shared SpreadsheetGrid foundation.
- **No Save button**: Because there is nothing to save, the toolbar only offers bulk-edit actions, not a Save or Autosave mechanism. This makes it clear the tool is read-only at the Salesforce level.

## Known limitations / by design

- Reloading the page clears all staged changes — there is no session persistence beyond the current page load.
- The Health Score formula is deliberately simple (deterministic hash) to keep mock data realistic but not overly complex. A real implementation could derive it from a ScorecardMetric object, CRM Analytics dataset, or a custom formula if those objects are available.
- No export/download of the risk register — the focus is on inline collaboration (bulk edits, multi-user input) rather than reporting.
