# Spreadsheet Workbench

A spreadsheet-style workbench for bulk viewing, editing, validating, and saving Salesforce records — built as a React UI Bundle on the Salesforce Multi-Framework platform, using AG Grid Community for the grid. It covers two distinct workflows:

1. **Flat object grids** — bulk view/edit/save for **Opportunity** and **Account** records, one row per record, one column per field.
2. **Financial spreading** — for credit underwriters: Income Statement / Balance Sheet / Personal Financial Statement grids for an **Account** (business) or **Contact** (guarantor), where rows are line items and columns are periods (the transpose of the flat-grid shape). See "Financial Spreading" below.

This project is a Salesforce DX project. The UI Bundle (the React app) lives at:

```
force-app/main/default/uiBundles/sfspreadsheet/
```

All application code, tests, and the dev server live inside that directory — see [its own README](force-app/main/default/uiBundles/sfspreadsheet/README.md) for the original template notes, or read on for the Spreadsheet Workbench specifics.

## What's here

| Area | Status |
|---|---|
| Mock mode (no org required) | ✅ Implemented and manually verified in a browser |
| Spreadsheet grid, editing, validation, undo/redo | ✅ Implemented and manually verified in a browser |
| Multi-cell copy/paste, clear | ✅ Implemented (Community-only, no AG Grid Enterprise) |
| Bulk save with partial-failure handling | ✅ Implemented and manually verified against mock mode |
| Salesforce GraphQL repository (real org) | ✅ Implemented against documented GraphQL/REST APIs; metadata deploys cleanly to a real org (two real deploy-error rounds fixed — see "Known limitations") — full read/edit/save loop not separately confirmed end-to-end against live Opportunity/Account data |
| CustomApplication + permission set metadata | ✅ Deployed to a real org |
| Financial spreading (Account/Contact statement workbench) | ✅ Implemented and manually verified in mock mode; metadata deploys to a real org — see "Financial Spreading" below for real-org status |
| Automated tests (Vitest + RTL) | ✅ 100 tests passing |
| Playwright e2e | ⚠️ Written, but could not execute — browser download hung in this environment (see "Known limitations") |

## Quick start — mock mode

No Salesforce org is required to run and use the full application.

```bash
cd force-app/main/default/uiBundles/sfspreadsheet
npm install
npm run dev
```

Then open the dev server URL (shown in the terminal, typically `http://localhost:5173`) and navigate to:

```
/workbench/opportunities?mock=1
```

or click **"Open Spreadsheet Workbench"** from the home page, then use the **Opportunities** / **Accounts** tabs. Mock mode shows a persistent amber banner ("Mock mode active — data is local and not connected to Salesforce") so it's never mistaken for a live connection.

### Demonstrating 10,000 records

Mock mode's dataset size is configurable via a URL parameter, for the scale demonstration:

```
/workbench/opportunities?mock=1&mockSize=10000
```

This generates 10,000 Opportunities (and a proportional number of linked Accounts) deterministically (seeded, so the same dataset every time) and loads them 100 at a time via the same server-side-pagination code path a real org would use — only the first page is fetched up front; "Load More" pages in the rest. AG Grid's row virtualization means the DOM never renders more than the ~20-40 rows actually visible in the viewport, regardless of how many records have been loaded.

Manually verified in-browser: loading 500 records this way kept the DOM at 23-33 rendered rows and cell-edit latency under 2ms (see "Known limitations" for what wasn't verified at the full 10,000-record scale).

### Mock mode is dev-only by design

`isMockModeActive()` (`src/data/repositories/createRepository.ts`) returns `false` whenever `import.meta.env.PROD` is true — i.e. in any production build — regardless of the `?mock=1` URL parameter or `VITE_SPREADSHEET_MOCK_MODE` env var. A deployed UIBundle can never accidentally fall back to mock data; it will show real Salesforce errors (e.g. a 401 if the user isn't authenticated or the object metadata can't be fetched) instead of silently serving fake data.

## Connecting a Salesforce development org

```bash
sf org login web --alias my-org
cd force-app/main/default/uiBundles/sfspreadsheet
npm install
npm run build
sf project deploy start --source-dir ../../../../force-app --target-org my-org
sf org assign permset --name Spreadsheet_Workbench_Access --target-org my-org
```

Then run `npm run dev` (without `?mock=1`) and open the Opportunities/Accounts tabs — the app will query real Opportunity/Account records through the Data SDK's GraphQL and REST capabilities.

**This flow has not been exercised against a live org in this environment** (none was available — see "Known limitations"). The GraphQL queries/mutations and REST metadata calls were written and type-checked against the installed `@salesforce/sdk-data` package's actual API surface and the official UI API/GraphQL documentation (exact endpoint paths and mutation syntax, including `allOrNone: false` and per-alias error reporting, were confirmed against developer.salesforce.com before being used — see Architecture doc), but the full read → edit → save → refresh loop against a real org is unverified.

### Field metadata and permissions

Field editability (`updateable`, `calculated`, `required`, `length`, picklist values) is fetched live from the UI API object-info endpoints (`/services/data/v{version}/ui-api/object-info/{Object}` and its `/picklist-values/{recordTypeId}` sub-resource) — not hardcoded — so a user with restricted field-level security sees exactly the read-only/editable set their permissions actually grant. If a field can't be read at all, the GraphQL `@optional` directive (mirroring this repo's existing Account-search queries) means the whole record still loads with that one field blank, rather than failing the entire query.

## Building the UIBundle

```bash
cd force-app/main/default/uiBundles/sfspreadsheet
npm run build   # tsc -b && vite build — must pass with zero TypeScript errors
npm run lint    # ESLint
npm run test    # Vitest unit + component tests
```

All three currently pass (see "Known limitations" for the 3 pre-existing lint issues in the `object-search` feature this project shipped with, which are unrelated to the Spreadsheet Workbench code).

## Deploying

```bash
# From the project root
sf project deploy start --source-dir force-app --target-org <alias>
sf org assign permset --name Spreadsheet_Workbench_Access --target-org <alias>
```

This deploys the UIBundle, the `Spreadsheet_Workbench` CustomApplication (which surfaces the app in the App Launcher via its `uiBundle` field, pointing at `c__sfspreadsheet`), and the `Spreadsheet_Workbench_Access` permission set.

**Note:** the CustomApplication's `uiBundle` field requires API version 67.0+ (confirmed against the Metadata API reference for `CustomApplication`); `sfdx-project.json` and `manifest/package.xml` have been bumped to `67.0` accordingly.

## Granting application access

```bash
sf org assign permset --name Spreadsheet_Workbench_Access --target-org <alias>
```

The `Spreadsheet_Workbench_Access` permission set grants:
- Visibility to the `Spreadsheet_Workbench` app in the App Launcher.
- `API Enabled` (required for any UI Bundle, since business-record access goes through the GraphQL/REST APIs — Apex is used in exactly one narrow place, see "Financial Spreading" below, never for business-record reads/writes).
- Read + Edit object permissions on `Opportunity` and `Account` (no Create/Delete/ViewAll/ModifyAll — this app only reads and updates existing records).
- Read + Edit field permissions on every field the grid actually edits (`Opportunity.Name/StageName/Amount/CloseDate/Probability/NextStep`, `Account.Name/Industry/Type/Phone/Website`). Read-only grid columns (`Account.Name` on the Opportunity view, `Owner.Name`, `LastModifiedDate`) aren't included in this permission set — if a user can already read those fields through their profile/other permission sets, they'll show; if not, they'll appear blank via the `@optional` GraphQL directive rather than breaking the query.
- Create + Read + Edit object/field permissions on the financial-spreading objects (`Financial_Spread__c`, `Financial_Period__c`, `Financial_Line_Value__c`) and Apex class access to `FinancialLineItemRestService` — see "Financial Spreading" below.

For a real deployment, you may need to additionally grant read access to the `Owner.Name` lookup depending on your org's sharing model — this permission set intentionally does not widen access beyond what the app's own columns use.

## Financial Spreading

A second, structurally different workflow lives alongside the flat Opportunity/Account grids: credit underwriters can build **Income Statement**, **Balance Sheet**, and **Personal Financial Statement** spreads for the entity actually being underwritten — a business (**Account**) or an individual guarantor (**Contact**) — across multiple periods. Where the flat grids are *rows = records, columns = fields*, this is the transpose: *rows = line items (from a reusable template), columns = periods*, and each cell is one financial value.

### Data model

New custom objects (business records, read/written exclusively via GraphQL, same as Opportunity/Account):

| Object | Purpose |
|---|---|
| `Financial_Spread__c` | One spread = one subject's financials over time. Links to **either** `Account__c` or `Contact__c` (exactly one, enforced by the `Exactly_One_Subject` validation rule) — never both, and a spread belongs to the subject being underwritten, not to a single deal. `Related_Opportunity__c` is an optional, non-owning link for context/traceability. |
| `Financial_Period__c` | One column — a period within a spread (label, end date, period type, sort sequence). |
| `Financial_Line_Value__c` | One cell — a line item's value for one period. |

Two Custom Metadata Types drive the templates, so new statement types/line items/subject mappings are configuration, not a code deploy:

| CMT | Purpose |
|---|---|
| `Financial_Line_Item__mdt` | One row per line item of a statement template (code, label, sort order, indent level, row type, whether it's calculated/editable, and an optional simple `Formula__c` like `NET_REVENUE - COGS` for Subtotal/Total rows). |
| `Spread_Subject_Mapping__mdt` | Maps a subject's object type to which statement types apply to it (e.g. `Account` → Income Statement + Balance Sheet, `Contact` → Personal Financial Statement) — this is what makes "what statements does this subject see" data-driven rather than hardcoded in the UI. |

The `SubjectRef` abstraction (`src/types/financialSpread.ts`, resolved via `src/data/financialSpread/subjectFieldResolver.ts`) is the one place in the app that knows the subject is concretely `Account__c`/`Contact__c` today. Adding a third subject type later means one new lookup field, one CMT mapping row, and one case in that resolver — nothing else changes.

### Why Apex, here specifically

Custom Metadata Types (`__mdt`) are not reachable via GraphQL or UI API REST, and the classic SOQL REST query endpoint (`/services/data/v{version}/query`) does not work from a UI Bundle session — `sdk.fetch?.()`'s documented scope only covers `/services/apexrest/*`, UI API REST, and Chatter REST, so a direct SOQL REST call 401s even with a valid session (confirmed against a real deployed org). `force-app/main/default/classes/FinancialLineItemRestService.cls` is a small Apex REST class (`/services/apexrest/FinancialLineItems`) that exists **only** to read `Financial_Line_Item__mdt` and `Spread_Subject_Mapping__mdt` server-side and return JSON; `src/data/metadata/financialLineItemService.ts` calls it via `sdk.fetch?.()`. This is the one and only place Apex is used in this app — every business-record read/write (`Financial_Spread__c`, `Financial_Period__c`, `Financial_Line_Value__c`, `Opportunity`, `Account`) still goes through GraphQL exclusively.

### UI

- `/workbench/financial-spreads` — search for an Account or Contact, list its existing spreads, create a new one. Creating a spread automatically creates one default period (label "Current Period", today's date, Historical type) so the workbench has a column to type into immediately, without a separate manual step.
- `/workbench/financial-spreads/:spreadId` — the statement workbench: one `FinancialStatementGrid` per statement type applicable to the spread's subject (driven by `Spread_Subject_Mapping__mdt`), each with one column per period. Subtotal/Total rows recompute live from `Formula__c` as the user types (`src/editing/formulaEvaluator.ts`), before anything is saved. Reuses the same draft/undo/validation engine as the flat grids (`src/editing/draftStore.ts` et al.) by repurposing the record-key convention: `{objectApiName: "Financial_Line_Value__c", recordId: <periodId>, fieldApiName: <lineItemCode>}` — a period plays the "record" role, the line-item code plays the "field" role.
- "Add Period" adds further periods manually; save/undo/redo/discard and partial-failure handling on save work the same way as the flat grids.

### Status

Implemented and manually verified end-to-end in mock mode (`?mock=1`), including the formula-recomputation and mapping-driven statement-type selection. Deployed to a real org; a real-org bug (the SOQL REST 401 described above, which produced a blank workbench page with no visible error) was found, root-caused, and fixed by moving the CMT reads to the Apex REST class described above. The Apex class and permission-set grant have not yet been separately re-verified against a live org after that fix — redeploy and retest before relying on it in production:
```bash
sf project deploy start --source-dir force-app --target-org <alias>
sf org assign permset --name Spreadsheet_Workbench_Access --target-org <alias>
```

## Enabling optional AG Grid Enterprise features

This application ships with **AG Grid Community only** — no Enterprise license is required to run or build it. Community (free) in this AG Grid version (36.2.0) includes: row model, row selection, cell editing, client-side sort/filter, and all the Community-tier cell editors (text, number, date, select, checkbox, large-text). Verified directly against this installed version's module list:
- `AllCommunityModule` — registered in `src/components/SpreadsheetGrid/gridSetup.ts`.
- `CellSelectionModule` (multi-cell *range* selection) and `ClipboardModule` (native Ctrl+C/V) are **Enterprise-only** in this version. Rather than depend on them, this app implements its own range-selection tracking (`src/hooks/spreadsheet/useCellRangeSelection.ts`, using only Community mouse/focus events) and its own clipboard handling (`src/hooks/spreadsheet/useGridClipboard.ts`, using the browser's native Clipboard API plus the pure, AG-Grid-independent paste logic in `src/editing/clipboard.ts`).

If your organization has an AG Grid Enterprise license, you can additionally register:
- `CellSelectionModule` — native multi-cell range selection with fill handles.
- `ClipboardModule` — native OS clipboard integration (this app's current copy/paste would become redundant, though it would continue to work).
- Row grouping, pivot tables, and Excel export modules.

**No Enterprise module is registered anywhere in this codebase.** To add one, create a new file under `src/features/enterprise/` that calls `ModuleRegistry.registerModules([...])` with the Enterprise module(s) and your license key (`LicenseManager.setLicenseKey(...)`), import it only from a code path gated behind an explicit "Enterprise features enabled" check, and keep the default Community path (`gridSetup.ts`) untouched. This was not implemented in this pass since no license key was available to verify it against — see "Known limitations."

## Community vs. Enterprise capability list

| Capability | Community (used here) | Enterprise (optional, not implemented) |
|---|---|---|
| Virtualized rows | ✅ | — |
| Row selection (single/multi, checkboxes) | ✅ | — |
| Cell editing (text/number/date/select/checkbox/textarea editors) | ✅ | — |
| Sorting, client-side filtering | ✅ | — |
| Column resize/visibility | ✅ | — |
| Multi-cell range selection | Reimplemented in application code (mouse drag + Shift+Arrow) | Native, with fill handle |
| Copy/paste | Reimplemented in application code (Clipboard API + `editing/clipboard.ts`) | Native OS clipboard integration |
| Row grouping / pivot | ❌ not built | Available |
| Excel export | ❌ not built (CSV export is implemented, with formula-injection protection) | Available, richer formatting |
| Advanced/floating filters | ❌ not built (client-side simple filter via toolbar search box) | Available |

## Known limitations

These are the specific things this implementation does **not** claim to have verified, stated plainly per the engineering rule against claiming untested behavior works:

1. **No live Salesforce org is available in this development environment.** The `SalesforceRecordRepository`, GraphQL queries/mutations, and UI API metadata fetches were written against the Data SDK's actual installed type definitions and the official GraphQL/UI API documentation (endpoint paths, mutation aliasing syntax, `allOrNone: false` partial-failure semantics, and object-info/picklist-values response shapes were all fetched and confirmed from developer.salesforce.com, not guessed). Metadata (CustomObject/CustomMetadata/PermissionSet/ApexClass) has been deployed and fixed against two rounds of real deploy errors reported by the user — a GraphQL `orderBy` type mismatch and a PermissionSet `fieldPermissions`-on-a-required-field rejection — but the full Opportunity/Account query → edit → save → refresh loop has not been separately confirmed end-to-end against live business data from this environment.
2. **Playwright's browser binaries could not be installed in this environment.** `npx playwright install chromium` downloaded successfully three separate times but hung indefinitely during local extraction each time (not a network issue — the download reached 100% each time). The e2e test file (`e2e/workbench.spec.ts`) is written and type-checks, but was never executed. All editing/validation/save/undo logic is instead covered by the Vitest + React Testing Library suite (100 tests, all passing), which exercises the same code paths without needing a browser.
3. **AG Grid Enterprise features are not implemented or tested** — no license key was available. The README above documents exactly what's Community vs. Enterprise in this AG Grid version and how to add the Enterprise module later.
4. **Manual browser verification was done against mock mode only** (via an embedded preview browser, not Playwright): cell editing (double-click, Enter-to-edit, Escape-to-cancel, read-only cells never entering edit mode), the dirty/error cell highlighting, the validation summary, the Save dialog's record counts (including a bug found and fixed during this process — see below), undo, the Accounts/Opportunities tab switch preserving `?mock=1` (also a bug found and fixed), row virtualization at 500 loaded records, CSV export triggering without errors, and (for financial spreading) spread/period creation, live formula recomputation, and mapping-driven statement-type selection. Multi-cell drag-select and the picklist dropdown editor could not be reliably exercised through the headless preview browser's synthetic event dispatch (AG Grid's virtual list expects real pointer events) — these are instead covered by unit tests against the pure `editing/clipboard.ts` and `editing/validation.ts` logic, which is what actually drives their behavior.
5. **One pre-existing issue in the base template**, unrelated to this feature, was left as found: 3 ESLint errors / 7 warnings in `src/features/object-search/hooks/*` and `src/features/object-search/components/filters/*` (pre-existing React-hooks lint rule violations from the original `reactinternalapp` scaffold, not touched by this work).

### Bugs found and fixed via real-org/manual verification

Real bugs caught by actually deploying and using the app, rather than trusting the code:
- The Save dialog counted a record as "will be updated" even when that record's only edit had a validation error (so it should have been skipped). Fixed in `src/components/SaveDialog/SaveDialog.tsx` by deriving the confirmation counts from the same `buildSavePlan()` the save itself uses, instead of the raw modified-record count.
- Switching between the Opportunities/Accounts tabs via the in-app nav dropped the `?mock=1` query parameter, silently switching back to the (unavailable) real Salesforce repository. Fixed in `src/features/WorkbenchLayout.tsx` by preserving `location.search` on tab navigation.
- A GraphQL `orderBy` argument was built as a list (`[Account_OrderBy!]`) when the UI API expects a single `*_OrderBy` object — fixed in the relevant `.graphql` query files and `SalesforceRecordRepository.ts`'s `buildOrderByClause`.
- The permission set declared explicit `fieldPermissions` for several fields that are `required="true"` in the schema, which Salesforce rejects at deploy time ("You cannot deploy to a required field") — fixed by removing those entries from `Spreadsheet_Workbench_Access.permissionset-meta.xml` (required fields get implicit FLS).
- Creating a financial spread for a real-org Account produced a silent blank workbench page: the CMT-reading code called the classic SOQL REST query endpoint via `sdk.fetch?.()`, which 401s from a UI Bundle session (that endpoint isn't in `sdk.fetch?.()`'s supported scope), and the failure was an unhandled promise rejection with no error UI. Fixed by replacing the SOQL REST call with the `FinancialLineItemRestService` Apex REST class described in "Financial Spreading" above, and adding a try/catch so any future failure in that path shows a visible error instead of a blank page.
- A formula referencing another calculated row (e.g. Net Income referencing the Gross Profit subtotal, or Net Worth referencing both Total Assets and Total Liabilities) could silently resolve to 0 — `evaluateRowForPeriod`'s cycle-detection `visiting` set never removed a row once evaluated, so evaluating a calculated row as a sibling lookup permanently (and wrongly) marked it as cyclical. Fixed with a `try/finally` that removes the row from `visiting` on return, so it only guards the current call stack, not every row ever visited.

## Performance targets and results

| Scenario | Target | Result |
|---|---|---|
| Initial page load (100-record first page) | Grid interactive in well under 1s | Confirmed in manual browser testing — grid rendered and interactive immediately after the ~180ms simulated mock-repository latency |
| DOM rows rendered vs. records loaded | DOM rows bounded regardless of loaded count (AG Grid virtualization) | Confirmed: 500 records loaded → 23-33 `.ag-row` elements in the DOM at any scroll position |
| Cell edit → edit mode latency | Sub-frame (<16ms) | Measured ~1.6-2ms in manual browser testing with 500 records loaded |
| Mock dataset generation (10,000 Accounts + 10,000 Opportunities) | Comfortably fast for local dev/test | Measured and asserted in `src/tests/mockDataGenerator.test.ts`: well under 2 seconds, no DOM involved |
| Heap usage with 500 records loaded + full grid rendered | Reasonable for a data-dense SPA | ~41MB (`performance.memory.usedJSHeapSize`), measured in manual browser testing |

Paste latency for 100 cells and memory usage at the full 10,000-record scale were not separately measured — the dataset-size mechanism (`?mockSize=10000`) exists and loads correctly (confirmed: "100 records loaded of 10,000"), but a 100-cell paste operation and heap measurement at that specific scale were not isolated and timed in this pass.
