---
Target Model: Haiku
Prompt Type: Feature Specification & Implementation Guide
Feature: Cross-Object Duplicate Consolidation Workbench
---

# Feature Implementation: Cross-Object Duplicate Consolidation Workbench

## 1. Context & Objective
Data stewards spend hours merging duplicate records using the slow, record-by-record standard Salesforce merge UI. 
Build a bulk consolidation workbench that queries `DuplicateRecordSet` and `DuplicateRecordItem` to present a side-by-side field survivorship grid, enabling mass deduplication of Accounts, Contacts, and Leads.

## 2. Salesforce Schema & Backend Architecture
- **Target Objects:** `DuplicateRecordSet` (The parent warning), `DuplicateRecordItem` (The specific duplicate records).
- **Merge Engine:** Utilize the Apex `Database.merge(masterRecord, duplicateRecords)` method. Note: Lead-to-Contact matching requires standard conversion, while Lead-to-Lead uses merge.

## 3. UI & Grid Features (AG Grid)
1. **Master Grid:** Displays a list of `DuplicateRecordSet` records (e.g., "2 Contacts match John Doe").
2. **Survivorship Matrix (Transposed Grid):**
   - When a set is selected, open a transposed grid.
   - **Rows:** Object Fields (First Name, Last Name, Email, Phone).
   - **Columns:** Record A, Record B, Record C, and a final "Surviving Record" column.
   - **Cells:** Field values. Users can click a cell in Record A or B to "push" that value into the Surviving Record column.
3. **Bulk Merge Execution:**
   - A "Merge" button that packages the surviving field values, updates the chosen Master record, and executes the Apex merge command to delete the duplicate(s) and reparent related lists.

## 4. Instructions for LLM Implementation
Please generate:
1. The Apex controller that fetches the fields dynamically for the matched records in a `DuplicateRecordSet`.
2. The React UI for the "Survivorship Matrix", configuring AG Grid to transpose fields as rows and records as columns.
3. The Apex Merge handler that applies the surviving field values to the master record and executes `Database.merge()`.