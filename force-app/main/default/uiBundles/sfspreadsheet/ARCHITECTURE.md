# Spreadsheet Workbench — Architecture

## Layering

```
features/            Pages that compose everything else for one Salesforce object
  SpreadsheetWorkbench.tsx   Shared view: toolbar + grid + status bar + save dialog
  opportunities/, accounts/  Thin per-object wrappers (object API name + repository)
  WorkbenchLayout.tsx        Top nav shell: title, object selector, settings menu

components/           Presentation only — no Salesforce or editing-engine knowledge
  SpreadsheetGrid/     AG Grid wrapper; reads/writes cells through the draft store
  SpreadsheetToolbar/  Search, columns, undo/redo, save/discard, export, refresh
  StatusBar/, ValidationSummary/, SaveDialog/

editing/               Pure, framework-independent editing engine (see below)
  draftStore.ts         Zustand store: baseline + drafts + undo/redo + save status
  validation.ts         Zod-backed per-field validation against FieldMetadata
  clipboard.ts          TSV parse/build, paste planning, CSV formula-injection guard
  commands.ts           Multi-cell edits as one undo-able unit
  saveCoordinator.ts     Groups drafts into RecordChange[], calls the repository
  csvExport.ts

data/                  Everything Salesforce-shaped
  repositories/         RecordRepository implementations + factory
  graphql/               .graphql query files + mutation builder
  mappers/               GraphQL response → LoadedRecord
  metadata/              UI API object-info → FieldMetadata

mocks/                 Deterministic local dataset + hand-authored field metadata
types/                 Shared types: record.ts, query.ts (the RecordRepository contract)
hooks/spreadsheet/     Range-selection tracking, clipboard wiring, data-loading hook
```

The dependency direction is one-way: `features` → `components` + `editing` + `data`; `components` → `editing`; `editing` and `types` depend on nothing else in the app. `editing/*.ts` has zero imports from `ag-grid-*`, `react`, or `@salesforce/*` — it's unit-testable in isolation, which is exactly what `src/tests/*.test.ts` does.

## The draft/baseline/validation split

Every cell value the UI shows comes from `useDraftStore.getState().getCellValue(key)`, which resolves in this order:

1. **Draft** — an unsaved edit for this exact `{objectApiName, recordId, fieldApiName}`, if one exists.
2. **Baseline** — the value from the last successful `loadPage`/`refresh`/save.

Editing a cell back to its original value removes the draft entirely (not a no-op edit) — see `applyCommand` in `draftStore.ts`. This means `draftCount()` and `modifiedRecordCount()` are always an accurate measure of *actual* pending changes, and a user who edits, undoes, and re-edits back to the original sees "0 unsaved" rather than a stale dirty flag.

Validation runs synchronously on every `applyCommand` / `setCellValue`, against the field's `FieldMetadata` (`editing/validation.ts`). A draft with errors stays in the store (so the user sees it and can fix it) but is excluded from the save plan entirely by `buildSavePlan()` in `saveCoordinator.ts`.

## Save flow and partial failure

```
SaveDialog → buildSavePlan() → groups drafts by record, drops any record
           with a validation error into blockedRecordKeys
         → saveChanges(repository) → repository.updateRecords(changes)
         → draftStore.markSaved(successes, refreshedRecords)
```

`markSaved` clears drafts *only* for the records in `successes` and advances their baseline to the freshly-returned server values. Anything not in `successes` — whether it failed outright or was never sent because of a validation error — keeps its draft untouched. This is the mechanism behind the partial-failure requirement: an 18-success/2-failure save clears 18 drafts and leaves exactly 2 in place, each annotated with its server error via `rowStatus`.

A successful save also clears the undo/redo stacks (`markSaved` resets both), establishing the "can't undo past a committed Salesforce transaction" history boundary.

## Why the SalesforceRecordRepository batches and aliases mutations

The UI API GraphQL schema has no bulk-update operation — each record update is its own `<Object>Update` mutation field. To update N records in one HTTP round trip, `data/graphql/buildMutation.ts` builds a single request with N aliased mutations (`u0: OpportunityUpdate(...)`, `u1: OpportunityUpdate(...)`, ...) under `uiapi(input: { allOrNone: false })`. Per the official mutations documentation, `allOrNone: false` means a failing aliased mutation is rolled back *on its own* without rolling back the others — this is what makes partial success possible within a single request.

Each failed aliased mutation shows up two ways in the response: `data.uiapi.<alias>` is `null`, and the top-level `errors` array has an entry whose `path` ends in that alias. `SalesforceRecordRepository.updateRecords` reads both to build `successes`/`failures`.

Separately, `data/repositories/concurrency.ts` chunks a very large change-set into batches of 20 aliased mutations each, run with a concurrency cap of 3 batches in flight — this keeps an individual GraphQL request from growing unbounded on a huge bulk save, without serializing every batch one at a time. Two separate batch requests are never assumed to be one atomic transaction; each batch's successes/failures are independent.

## Field metadata: real org vs. mock

Both repositories implement `getFieldMetadata(objectApiName): Promise<FieldMetadata[]>`, and neither the grid nor the editing engine ever branches on which one is active.

- **Mock**: `mocks/mockFieldMetadata.ts` hand-authors metadata shaped exactly like the real UI API response — same `updateable`/`calculated`/`required`/`picklistValues` fields — so validation and column-editability logic is identical in both modes without the mock repository special-casing anything.
- **Salesforce**: `data/metadata/salesforceMetadataService.ts` calls `GET /services/data/v{version}/ui-api/object-info/{objectApiName}` via `sdk.fetch?.()`, then — only if the object has a picklist field — `GET .../picklist-values/{recordTypeId}` using the object's `defaultRecordTypeId` (falling back to the documented master record type ID `012000000000000AAA` when there's no explicit default).

Relationship columns that are read-only in this release (`Account.Name` on the Opportunity grid, `Owner.Name`) aren't real fields on the object's own object-info response, so they're synthesized as non-editable `FieldMetadata` entries by both repositories rather than requiring a second REST call per relationship.

## Grid ↔ draft-store wiring

AG Grid's `ColDef.valueGetter`/`valueSetter` (built per-field in `gridColumnBuilder.ts`) read and write through `useDraftStore.getState()` directly — AG Grid itself never holds the authoritative value, it just renders whatever the store currently reports. Because a Zustand state change doesn't automatically trigger an AG Grid re-render (the grid only re-pulls values when *it* decides to, e.g. on `rowData`/`columnDefs` change), `SpreadsheetGrid.tsx` subscribes to the store's `drafts` map and calls `gridApi.refreshCells({ force: true })` on every change — this is what makes the dirty/error highlighting and displayed value update the instant a cell commits, undoes, or redoes.

## Range selection and clipboard without AG Grid Enterprise

AG Grid Community (this project's AG Grid version, 36.2.0) does not include `CellSelectionModule` (multi-cell range selection) or `ClipboardModule` (native OS clipboard) — both are Enterprise-licensed. Rather than depend on either:

- `hooks/spreadsheet/useCellRangeSelection.ts` tracks a rectangular selection using only Community events (`onCellMouseDown` + `onCellMouseOver` while the mouse button is held, plus Shift+Arrow/Shift+click via `onCellFocused`), computing `{startRow, endRow, colIds}` from an anchor cell.
- `hooks/spreadsheet/useGridClipboard.ts` intercepts Ctrl/Cmd+C and Ctrl/Cmd+V on `onCellKeyDown`, and does the actual copy/paste work using the browser's native Clipboard API plus the pure functions in `editing/clipboard.ts` (`parseTsv`, `toTsv`, `planPaste`).
- `planPaste` is a pure function — no AG Grid, no Salesforce — that maps a parsed TSV block onto destination `{objectApiName, recordId, fieldApiName}` cells, checks each destination's editability, converts the pasted string to the field's Salesforce type (`coerceValueForField` in `validation.ts`), and returns `{accepted, rejected}` without writing anything. The caller applies `accepted` as a single `EditCommand` via `applyBulkEdit`, which is what makes an entire paste undo in one step.

## Security notes

- **Formula-injection protection**: `sanitizeForSpreadsheetExport` (`editing/clipboard.ts`) prefixes any value starting with `=`, `+`, `-`, `@`, tab, or CR with a single quote before it's placed on the clipboard or exported to CSV — the standard OWASP mitigation for CSV/spreadsheet formula injection. Applied in both the copy path and `csvExport.ts`.
- **No raw HTML from record data**: every rendered cell value goes through AG Grid's default text rendering or this app's own formatter functions (`formatCurrency`, `formatDate`, etc.) — nothing is ever passed through `dangerouslySetInnerHTML` or similar.
- **No tokens in storage**: the Data SDK (`createDataSDK()`) owns all authentication; this app never reads, stores, or forwards a session token itself.
- **Read-only enforcement is structural, not just visual**: a column's `editable` ColDef flag is derived directly from `FieldMetadata.updateable && !calculated` (`gridColumnBuilder.ts`), and `valueSetter` additionally checks `isEditable` before writing — so even a crafted `cellStartedEdit` call can't write to a read-only column, because the setter itself refuses.
