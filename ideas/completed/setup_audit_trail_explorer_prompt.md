---
Target Model: Haiku
Prompt Type: Feature Specification & Implementation Guide
Feature: Enhanced Setup Audit Trail Explorer
---

# Feature Implementation: Enhanced Setup Audit Trail Explorer

## 1. Context & Objective
Salesforce administrators and platform governance teams need a better way to search, filter, and compare historical metadata changes than the standard 6-month Setup Audit Trail CSV export.
Build a spreadsheet-style explorer that queries the `SetupAuditTrail` object, allowing full-text search, column-based filtering, and a metadata diff viewer to see exactly what changed.

## 2. Salesforce Schema & Backend Architecture
- **Target Object:** Standard `SetupAuditTrail`
- **Data Fetching:** Create an Apex controller (`AuditTrailExplorerService.cls`) or use GraphQL to query `SetupAuditTrail`.
  - Fields required: `Id`, `CreatedDate`, `CreatedBy.Name`, `Action`, `Section`, `Display`, `DelegateUser`.
- **Challenges:** `SetupAuditTrail` only stores the last 6 months natively. The UI must support querying and rendering this data efficiently in a flat grid.

## 3. UI & Grid Features (AG Grid)
1. **Grid Layout (Flat Record Grid):**
   - Columns: Date (Sortable, Descending by default), User, Action, Section, Description (`Display`).
   - Enable AG Grid Quick Filter for full-text searching across all text columns.
   - Enable column filters (e.g., filter by Section = "Manage Users").
2. **Metadata Diff View (Bonus Feature):**
   - If a change is detected (e.g., "Changed Profile X"), provide a row-level action (Context Menu or Button).
   - Display a modal showing a JSON/XML diff if the historical metadata can be retrieved via the Metadata API (or simulate this UI for when a custom snapshotting architecture is introduced).

## 4. Instructions for LLM Implementation
Please generate:
1. The Apex controller required to query `SetupAuditTrail` securely (enforcing `ViewSetup` permissions).
2. The React UI component and AG Grid `columnDefs` to render the logs.
3. A React-based search bar component that wires into AG Grid's `api.setQuickFilter(text)` to enable instant full-text search across the audit logs.