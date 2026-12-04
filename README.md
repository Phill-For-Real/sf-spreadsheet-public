# Spreadsheet Workbench

A single Salesforce UI Bundle app (React + AG Grid Community) that packages **20 purpose-built, spreadsheet-style tools** behind one Home page, plus a separate credit-underwriting system ("Financial Spreading") for multi-period statement modeling. Everything reads and writes real Salesforce data — every grid is backed by the same draft-store/autosave/undo engine, and every destructive action (merge, abort, delete) is gated behind an explicit confirmation dialog.

This project is a Salesforce DX project. The UI Bundle (the React app) lives at:

```
force-app/main/default/uiBundles/sfspreadsheet/
```

All application code, tests, and the dev server live inside that directory. See [FEATURES_AND_OBJECTS.md](FEATURES_AND_OBJECTS.md) for the full Financial Spreading reference (statement types, objects, formula engine) and [MARKETING.md](MARKETING.md) for a product-facing tour of every tool.

Released under the [MIT License](LICENSE). See [CONTRIBUTING.md](CONTRIBUTING.md) for development checks and [SECURITY.md](SECURITY.md) for private vulnerability reporting and credential handling. Third-party dependencies retain their own licenses.

## What's here

| Area | Status |
|---|---|
| 20 use-case tools across 6 categories (Home page) | ✅ Implemented, live-org verified |
| Spreadsheet grid, editing, validation, autosave, undo/redo | ✅ Implemented and manually verified in a browser |
| Financial Spreading (6 statement-modeling categories) | ✅ Implemented, deployed to a real org |
| 7 Apex REST services (metadata reads, merge, abort, log parsing) | ✅ Deployed and live-org verified |
| Automated tests (Vitest + RTL) | ✅ 598 tests passing (52 files) |
| Playwright e2e | ⚠️ Written (`e2e/`), not reliably executable in this environment — see "Known limitations" |

## The Home page

Everything starts at `/` — one page, 6 collapsible accordion sections (all collapsed on load, several can be open at once), one per business-function category. Expanding a category reveals its tiles as a tile grid; clicking a tile deep-links straight into that tool, carrying forward the current query string (notably `?mock=1`).

| Category | Tools |
|---|---|
| **Data Governance and Platform Administration** | Duplicate Record Resolution Workbench, Bulk Record Ownership Manager, Setup Audit Trail Explorer, Execution Architecture Navigator, Async Apex Command Center, Event Monitoring Log & API Diagnostics Console |
| **Finance and Commercial Operations** | Financial Spreading (Business / Guarantor / Leveraged Buyout / Asset-Based Lending / CRE Rent Roll-NOI / CRE Construction Drawdown — 6 tiles into one system, see [FEATURES_AND_OBJECTS.md](FEATURES_AND_OBJECTS.md)), Contract and Renewal Review, Subscription Usage Validation |
| **Sales and Revenue Operations** | Forecast Adjustment Studio, Pipeline Hygiene Inspector |
| **Marketing and Customer Success** | Lead Qualification Review, Customer Onboarding Tracker, Customer Health Risk Register |
| **Customer Service and Support** | Support Queue Load Balancer |
| **Internal Operations and Workforce Planning** | *(no tools yet — shows a placeholder)* |

### Real writes vs. read-only

Most tools edit real records directly in the grid, autosaving ~800ms after the last keystroke — the same pattern throughout the app. Three tools perform an explicit, dialog-gated action beyond plain field edits:

| Tool | Action | Reversible? |
|---|---|---|
| Duplicate Record Resolution Workbench | `Database.merge()` — permanently deletes the losing record | **No** |
| Async Apex Command Center | `System.abortJob()` — aborts a running/queued job | **No** |
| Bulk Record Ownership Manager | Bulk `OwnerId` reassignment across Accounts/Opportunities/Cases | Yes (re-assign again) |

Four tools are strictly read-only (no write path at all): Setup Audit Trail Explorer, Execution Architecture Navigator, Event Monitoring Log & API Diagnostics Console, and Customer Health Risk Register (its health scores/risk levels are computed client-side for triage and never saved).

## Quick start — mock mode

No Salesforce org is required to explore the full application.

```bash
cd force-app/main/default/uiBundles/sfspreadsheet
npm install
npm run dev
```

Open the dev server URL (shown in the terminal, typically `http://localhost:5173`) with `?mock=1`, e.g.:

```
http://localhost:5173/?mock=1
```

Mock mode shows a persistent amber banner ("Mock mode active — data is local and not connected to Salesforce") so it's never mistaken for a live connection. Every tool on the Home page works against seeded, deterministic mock data in this mode.

### Mock mode is dev-only by design

`isMockModeActive()` (`src/data/repositories/createRepository.ts`) returns `false` whenever `import.meta.env.PROD` is true — i.e. in any production build — regardless of the `?mock=1` URL parameter or `VITE_SPREADSHEET_MOCK_MODE` env var. A deployed UI Bundle can never accidentally fall back to mock data; it will show real Salesforce errors instead of silently serving fake data.

### A note on the local dev proxy and Apex REST endpoints

6 of the 20 tools (everything in Financial Spreading plus the 5 newest governance tools) call a custom Apex REST service rather than GraphQL/UI API, because the objects involved (Custom Metadata Types, `SetupAuditTrail`, `AsyncApexJob`, `EventLogFile`, `ApexTrigger`/`FlowDefinitionView`, `Database.merge()`) have no GraphQL/UI API exposure at all. **`npm run dev`'s local proxy (`@salesforce/ui-bundle`) does not forward `/services/apexrest/*` paths** — only `/services/data/v*` and `/lwr/apex/*` — so those tools' data-loading will 401 in local dev regardless of org connectivity. This is a known limitation of the dev proxy itself, not a bug in these tools; it reproduces identically on the pre-existing Financial Spreading statement grid. Verify these tools inside a real deployed Salesforce org (Lightning), not the local dev server.

## Connecting a Salesforce org

```bash
sf org login web --alias my-org
cd force-app/main/default/uiBundles/sfspreadsheet
npm install
npm run build
cd ../../../../..
sf project deploy start --source-dir force-app --target-org my-org
sf org assign permset --name Spreadsheet_Workbench_Access --target-org my-org
```

Back in the UI Bundle directory, run `npm run graphql:schema` and `npm run graphql:codegen` after deploying metadata and assigning permissions. The exported `schema.graphql` is specific to your org and is ignored by Git. Checked-in operation types allow mock mode, builds, and tests to run without an org or a schema export.

Then run `npm run dev` (without `?mock=1`) for anything that goes through GraphQL/UI API, or deploy the built UI Bundle into the org (see "Deploying" below) to exercise the Apex-REST-backed tools, since the local dev proxy can't reach them (see above).

Use Node.js 22 or later. Sample datasets are demonstration fixtures; load them only into a development org. The import scripts create records in the currently selected Salesforce org.

### Field metadata and permissions

Field editability (`updateable`, `calculated`, `required`, `length`, picklist values) is fetched live from the UI API object-info endpoints — not hardcoded — so a user with restricted field-level security sees exactly the read-only/editable set their permissions actually grant.

## Building the UI Bundle

```bash
cd force-app/main/default/uiBundles/sfspreadsheet
npm run build   # tsc -b && vite build — must pass with zero TypeScript errors
npm run lint    # ESLint
npm run test -- --run  # Vitest unit + component tests, then exit
```

## Deploying

```bash
# From the project root
sf project deploy start --source-dir force-app --target-org <alias>
sf org assign permset --name Spreadsheet_Workbench_Access --target-org <alias>
```

This deploys the UI Bundle, the `Spreadsheet_Workbench` CustomApplication (surfaces the app in the App Launcher via its `uiBundle` field, pointing at `c__sfspreadsheet`), all 7 Apex REST services, and the `Spreadsheet_Workbench_Access` permission set.

## Granting application access

```bash
sf org assign permset --name Spreadsheet_Workbench_Access --target-org <alias>
```

`Spreadsheet_Workbench_Access` grants exactly what the 20 tools need and nothing more:
- Visibility to the `Spreadsheet_Workbench` app and `API Enabled`.
- Class access to all 7 Apex REST services (`FinancialLineItemRestService`, `SpreadConsolidationService`, `SetupAuditTrailService`, `ExecutionArchitectureService`, `AsyncJobService`, `EventMonitoringService`, `DuplicateMergeService`).
- Read/Edit (no Create/Delete) on `Opportunity`, `Contact`, `Lead`, `Task`, `Contract` — the objects the original 10 business tools edit.
- Read/Create/Edit/Delete on `Case` (Support Queue Load Balancer reassigns; no delete action exists today, but full CRUD is granted for future use) and on the Financial Spreading child objects (`Financial_Period__c`, `Financial_Detail_Item__c`).
- Read/Create/Edit (no Delete) on `Financial_Spread__c`, `Financial_Line_Value__c`, `Financial_Assumption__c`.
- Read/Edit/**Delete** on `Account` — the one standard-object delete grant in this permission set, needed solely because `Database.merge()` deletes the losing record (Duplicate Record Resolution Workbench's merge action).
- Read-only on the setup/governance objects the 4 newest admin tools report on: `SetupAuditTrail`, `AsyncApexJob`, `CronTrigger`, `CronJobDetail`, `ApexTrigger`, `EventLogFile`.
- Setup-level `userPermissions`: `ViewRoles`, `ViewSetup`, `ViewEventLogFiles` — required to read Setup Audit Trail and Event Monitoring data; appropriate here because these are legitimately admin-only tools, not business-user tools.

## Financial Spreading

A structurally different workflow lives inside its own 6-tile category: credit underwriters build **Income Statement / Balance Sheet / Cash Flow Statement / Key Ratios** (Business), **Personal Financial Statement** (Guarantor), **LBO Cash Flow / Debt Schedule / Returns Waterfall** (Leveraged Buyout), **Borrowing Base Certificate / ABL NOLV Waterfall** (Asset-Based Lending), **CRE NOI Statement / Key Ratios** (CRE Rent Roll-NOI), or **CRE Construction Drawdown** spreads for the entity being underwritten — an Account, Contact, or Location. Where the other 17 tools are *rows = records, columns = fields*, this is the transpose: *rows = line items (from a reusable template), columns = periods*.

Supports scenario management (Base/Downside/Stress/Upside, with side-by-side DSCR/Current Ratio comparison), consolidation of child Business spreads onto a parent, live-recomputing Projected periods off growth-rate assumptions, and a full formula engine (`+`/`-`/`*` chains, one top-level `/`, `MIN`/`MAX`, `IRR`, `PREV_PERIOD`, cross-statement `PREFIX.CODE` references).

Rent Roll tenants and Personal Financial Statement holdings use a grid, not a dialog: type into the trailing blank row, and it autosaves as a real record once the required fields are filled in — same pattern as everywhere else in the app.

See **[FEATURES_AND_OBJECTS.md](FEATURES_AND_OBJECTS.md)** for the full reference: every statement type, every object/field, the formula grammar, and known gaps.

## Why Apex, in exactly these places

`sdk.fetch?.()` (the UI Bundle SDK's REST helper) only reaches `/services/apexrest/*`, UI API REST, and Chatter REST — the classic SOQL REST query endpoint 401s from a UI Bundle session, and GraphQL/UI API can't reach Custom Metadata Types or most Setup/system objects at all. Every object below is unreachable any other way, so each gets a small, single-purpose Apex REST class — the only Apex in this app; every other object (`Opportunity`, `Account`, `Contact`, `Lead`, `Task`, `Case`, `Contract`, `Financial_Spread__c` and its children) is read and written exclusively through GraphQL.

| Apex class | Backs | Why Apex |
|---|---|---|
| `FinancialLineItemRestService` | `Financial_Line_Item__mdt`, `Spread_Subject_Mapping__mdt` | Custom Metadata Types aren't queryable via GraphQL/UI API |
| `SpreadConsolidationService` | Consolidation roll-up logic | Needs server-side aggregation across many child records in one transaction |
| `SetupAuditTrailService` | `SetupAuditTrail` | Not exposed via GraphQL/UI API |
| `ExecutionArchitectureService` | `ApexTrigger`, `FlowDefinitionView` | Tooling-adjacent objects, plain SOQL inside Apex works, no GraphQL path |
| `AsyncJobService` | `AsyncApexJob`, `CronTrigger`/`CronJobDetail`, `System.abortJob()` | Job-monitoring objects and the abort action have no GraphQL/UI API surface |
| `EventMonitoringService` | `EventLogFile` (including its `LogFile` CSV blob) | Not exposed via GraphQL/UI API |
| `DuplicateMergeService` | `Database.merge()` | No REST/GraphQL exposure for merge at all, on any object |

## AG Grid: Community only

This application ships with **AG Grid Community only** — no Enterprise license required. One shared grid component (`src/components/SpreadsheetGrid/`) is reused, unmodified, by every one of the 20 tools; a second, purpose-built grid (`src/components/FinancialStatementGrid/`) drives the transposed Financial Spreading statement view. Multi-cell range selection and clipboard copy/paste are reimplemented in application code rather than depending on Enterprise's `CellSelectionModule`/`ClipboardModule`. Row grouping, pivot, and Excel export are not built — see [FEATURES_AND_OBJECTS.md](FEATURES_AND_OBJECTS.md) for the full capability table if you have an Enterprise license and want to add any of these.

## Known limitations

1. **Playwright's browser binaries have not been reliably executable in every environment this app has been developed in.** The e2e spec files (`e2e/*.spec.ts`) are written and type-check; all editing/validation/save/undo/autosave logic is instead covered by the Vitest + React Testing Library suite (598 tests), which exercises the same code paths without needing a browser.
2. **The local dev server's proxy cannot reach `/services/apexrest/*`** (see "A note on the local dev proxy" above) — 6 of the 20 tools' data-loading can only be visually verified inside a real deployed org, not `npm run dev`. Every one of those 6 tools' Apex endpoints and write paths has been independently re-verified live against a real org via direct SOQL query, separately from the (dev-proxy-blocked) UI render.
3. **AG Grid Enterprise features are not implemented** — no license key available. See the capability table above/in FEATURES_AND_OBJECTS.md for exactly what's Community vs. Enterprise in the installed AG Grid version and how to add an Enterprise module later without touching the Community default path.
4. **Financial Spreading's Known Gaps** (4 Key Ratios rows still need a `Financial_Line_Item__mdt` record for a couple of statement types, etc.) are tracked in [FEATURES_AND_OBJECTS.md](FEATURES_AND_OBJECTS.md)'s own "Known gaps" section rather than duplicated here.
