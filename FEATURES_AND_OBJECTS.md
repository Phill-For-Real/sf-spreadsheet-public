# Financial Spreading App — Features & Objects

A reference for everything the Financial Spreading sub-system does and every Salesforce object/field it reads or writes. Scoped to Financial Spreading specifically — it's one of 20 use-case tools in this app (see [README.md](README.md) for the full app and [MARKETING.md](MARKETING.md) for a product-facing tour); the 5 Apex classes backing the other 19 tools are mentioned only in passing in §10, since they share this app's one permission set but have no other connection to Financial Spreading. Reflects the app as of the most recent merge (UK terminology, ABL NOLV Waterfall, automated Cash Flow Statement, Scenario Management, grid-based autosaving detail-item entry).

---

## 1. Spread categories (statement types rendered)

Every spread has a **subject** (Account, Contact, or Location) and a **category** (a free-form label on `Financial_Spread__c.Statement_Category__c`). The category determines which statement-type grids actually render — narrowed client-side in `statementTypeNarrowing.ts`, since the Salesforce-side `Spread_Subject_Mapping__mdt` only tracks subject → full superset, not subject + category → narrowed set.

| Category | Subject | Statement types rendered | What it computes |
|---|---|---|---|
| **Business** (default) | Account | Income Statement, Balance Sheet, Cash Flow Statement, Key Ratios | UK-style 3-statement spread (Turnover, Trade Debtors/Creditors, Stock, Shareholders' Funds) plus an auto-derived indirect-method Cash Flow Statement and DSCR / Current Ratio / Debt-to-Equity. |
| **Guarantor** | Contact | Personal Financial Statement | An individual guarantor's assets, liabilities, and net worth (Cash at Bank and in Hand, Real Estate, Investments, Mortgages, Other Liabilities). Real Estate and Investments are itemized line-by-line via the detail-item grid (§3) rather than typed as one lump sum. Key Ratios is intentionally excluded — none of today's ratio formulas reference PFS codes. |
| **Leveraged_Buyout** | Account | LBO Cash Flow, LBO Debt Schedule, LBO Returns Waterfall | Unlevered free cash flow → debt-tranche paydown / cash sweep → sponsor MOIC and IRR. |
| **Asset_Based_Lending** | Account | Borrowing Base Certificate, ABL NOLV Waterfall | **BBC**: AR/Inventory eligible collateral vs. facility limit, with an overadvance warning. **NOLV Waterfall**: applies Orderly/Net-Orderly Liquidation Value rates to raw materials, WIP, and finished goods, nets out auctioneer fees, carve-outs, and admin/wind-down expenses, down to a final Net Collateral Recovery figure — a distressed-liquidation view distinct from BBC's going-concern borrowing base. |
| **CRE_NOI** | Location | CRE NOI Statement, Key Ratios | Rent-roll/NOI underwriting for a stabilized property. Gross Potential Rent is itemized tenant-by-tenant via the detail-item grid (§3). Of Key Ratios' 4 CRE-specific rows (CRE DSCR, Debt Yield, Cap Rate, OER), **only these 4 currently render blank in a real org** — see §10, Known Gaps. |
| **CRE_Construction_Drawdown** | Location | CRE Construction Drawdown | Construction-loan drawdown tracking with a period-over-period cumulative-draw roll-forward. Key Ratios excluded — no NOI exists yet mid-construction. |

An unrecognized category string falls back per subject: Account → Business, Contact → Guarantor, Location → CRE_NOI.

---

## 2. Workbench controls (every spread, regardless of category)

In `FinancialStatementWorkbench.tsx`'s header and dialogs:

- **Common-size (%) view** — Income Statement as % of Net Revenue, Balance Sheet as % of Total Assets. Display-only; never touches saved values.
- **Variance view** (off by default) — read-only $ / % change columns between consecutive periods.
- **Units: Actual / Thousands (K) / Millions (M)** — scales currency display only.
- **Scenario: Base / Downside / Stress / Upside** — filters which periods render (see §5).
- **Compare** — appears once more than one scenario has data; toggles a scenario-comparison panel.
- **Add Scenario** — clones the Base scenario's periods and values into a new scenario as a starting point.
- **Undo / Redo** — draft-edit history.
- **Generate Consolidation** — rolls up child Business spreads onto this spread as parent (see §6).
- **Add Period** — new period (label, end date, type: Historical/Interim/Projected), tagged to whichever scenario is currently selected.
- **Delete period** (trash icon) — confirms, then cascades to every value under it.
- **Discard** — clears all unsaved edits.

---

## 3. Itemized detail entry (Rent Roll tenants, PFS holdings)

Two line items — Gross Potential Rent on the CRE NOI Statement, and Real Estate / Investments on the Personal Financial Statement — are backed not by one typed-in number but by a itemized list of child `Financial_Detail_Item__c` records (§9), one per tenant or per holding. The aggregate row itself (`isDetailAggregated` on its `Financial_Line_Item__mdt` template row) is **read-only** in the main statement grid; it can only change by adding, editing, or deleting rows in its detail-item grid.

The detail-item grid (`DetailItemList.tsx`) is a small, self-contained `SpreadsheetGrid` instance, not a dialog:

- Every existing item is one grid row — delete via a trash icon per row (immediate, no confirmation).
- A trailing **blank row** is always present. Typing into it behaves exactly like any other cell; once both required fields (Name and Amount) have a value, the next autosave tick (~800ms after the last keystroke, same debounce as everywhere else in this app) creates the real record and a fresh blank row appears in its place.
- Columns differ by type: **PFS holdings** show only Name and Amount (the object's `Detail_1__c`/`Detail_2__c`/`Detail_3__c` fields are not surfaced for this type — they have no meaningful interpretation for a holdings list). **Rent Roll tenants** additionally show Suite, Sq Ft, and Lease End (`Detail_1__c`–`Detail_3__c`, all plain text fields).
- The aggregate total recomputes live as you type — before any autosave round-trip completes — the same draft-over-baseline precedence every ordinary cell in the app already has.
- Each statement's detail-item grids autosave independently per instance; editing one tenant never triggers a save of unrelated in-progress edits elsewhere on the page, and a single detail-item save never clears the page's broader undo/redo history.

---

## 4. Entry points

**Home page** — 6 use-case tiles, each deep-linking into the search page with subject kind + category pre-selected: Business, Guarantor, Leveraged Buyout, Asset-Based Lending, CRE Rent Roll/NOI, CRE Construction Drawdown.

**New Spread dialog** (`FinancialSpreadListPage.tsx`) — search/pick a subject (Account/Contact/Location) → category picker (hidden for Contact, always Guarantor) → **Number of years** (1–5, default 3) → **Consolidate Child Accounts** checkbox (Business only, with its own child-spread search) → Create.

**Record buttons** — a "Sheets" WebLink button on Account, Contact, Location, and Financial_Spread__c itself, deep-linking straight into the app (a specific spread for Financial_Spread__c; the subject's existing-spreads list for the other three).

**Deep-link query params** on `/financial-spreading`: `?objectApiName=&recordId=` pre-selects an exact record; `?objectApiName=&category=` (no record yet) pre-sets kind + category only — what the Home tiles use.

---

## 5. Scenario Management

A `Scenario__c` picklist (Base\*/Downside/Stress/Upside) on `Financial_Period__c` lets one spread hold several independent sets of periods — one per scenario — without a separate spread or any risk to the primary actuals.

- **Add Scenario** clones every Base period (same label, end date, type, sequence) plus every line value onto brand-new period records tagged with the target scenario.
- The underwriter then edits the clone directly (e.g. lowers Revenue 15% for a Downside case); every calculated Subtotal/Total/Key Ratio recomputes through the ordinary formula engine — no separate "shock" mechanism.
- The scenario selector filters which periods render anywhere in the workbench, including the live Projected-period recompute (periods from different scenarios are never mixed in one calculation).
- **Scenario Comparison** shows every scenario that has data side-by-side, including DSCR and Current Ratio per scenario for the latest matching period — not just a which-scenarios-have-data checklist.

---

## 6. Consolidation

A parent spread can roll up one or more child Business spreads: child periods are matched to the parent by (label, end date), line values are summed per matched period + line-item code, and the parent's period/value records are upserted (safe to re-run after a child's numbers change). The parent is flagged `Is_Consolidated__c` and renders fully read-only in the workbench — edit the children, then re-run "Generate Consolidation" to refresh.

---

## 7. Projections

One `Financial_Assumption__c` per spread holds three growth-rate assumptions (Revenue, COGS as % of Revenue, OpEx growth). Any period marked **Projected** has its Revenue/COGS/OpEx auto-computed live, chaining off the immediately-prior period in the *same scenario* — written into the same draft store a manual edit uses, so it saves/undoes normally. Nothing else on a Projected period is automatic; every other line item is still typed in by hand.

---

## 8. Formula engine

`Formula__c` (and the mock template's matching `formula`) supports:

- `+` / `-` chains, and at most one top-level `/` (for ratios — numerator and denominator are each their own chain).
- Pure `*` product chains (never mixed with `+`/`-` in the same formula).
- `MIN(a, b)` / `MAX(a, b)`.
- `IRR(expr)` — closed-form `expr^(1/N) - 1`, where N is the holding period in years between the earliest and current period.
- `PREV_PERIOD(CODE)` — the same code's value one period earlier.
- `PREFIX.CODE` — a line item in another loaded statement type, for the same period.
- `PREV_PERIOD(PREFIX.CODE)` — a line item in another statement, one period earlier (added for the Cash Flow Statement's working-capital-delta formulas).

Current statement-type prefixes: `IS` → Income Statement, `BS` → Balance Sheet, `PFS` → Personal Financial Statement, `CF` → Cash Flow Statement, `KR` → Key Ratios, `LBO` → LBO Cash Flow, `LBO_DS` → LBO Debt Schedule, `LBO_RW` → LBO Returns Waterfall, `CRENOI` → CRE NOI Statement. No prefix exists yet for the Borrowing Base Certificate, the ABL NOLV Waterfall, or CRE Construction Drawdown — nothing outside the 9 types above can be cross-referenced by a formula today.

---

## 9. Salesforce objects

### Custom objects

**`Financial_Spread__c`** — one record per spread.
`Account__c` / `Contact__c` / `Location__c` (Lookups — exactly one populated, enforced by the `Exactly_One_Subject` validation rule) · `Related_Opportunity__c` (Lookup → Opportunity) · `Statement_Category__c` (free-form Text, no enum — see §1) · `Status__c` (Picklist: Draft\*/In Review/Finalized) · `Spread_Label__c` (Text) · `Parent_Spread__c` (Lookup → itself, for consolidation) · `Is_Consolidated__c` (Checkbox).

**`Financial_Period__c`** — one record per period per spread per scenario; master-detail to `Financial_Spread__c`.
`Period_Label__c` (Text) · `Period_End_Date__c` (Date) · `Period_Type__c` (Picklist: Historical/Interim/Projected) · `Sequence__c` (Number — ordering within a scenario) · `Scenario__c` (Picklist: Base\*/Downside/Stress/Upside).

**`Financial_Line_Value__c`** — one record per entered or saved cell; master-detail to `Financial_Period__c`.
`Line_Item_Code__c` (Text — matches a `Financial_Line_Item__mdt.Code__c`) · `Value__c` (Currency).

**`Financial_Assumption__c`** — one record per spread; master-detail to `Financial_Spread__c`.
`Revenue_Growth_Percent__c` / `COGS_Percent_Of_Revenue__c` / `OpEx_Growth_Percent__c` (Percent).

**`Financial_Detail_Item__c`** — one record per itemized row backing a detail-aggregated line item (§3); master-detail to `Financial_Period__c`.
`Detail_Type__c` (Picklist: `HNW_Holding` / `Rent_Roll_Tenant` — which detail-item grid this row belongs to) · `Target_Line_Item_Code__c` (Text — matches a `Financial_Line_Item__mdt.Code__c`, same convention as `Financial_Line_Value__c.Line_Item_Code__c`; e.g. `PFS_REAL_ESTATE`, `PFS_INVESTMENTS`, `REV_GPR`) · `Item_Name__c` (Text, required — holding or tenant name) · `Amount__c` (Currency, required) · `Detail_1__c` / `Detail_2__c` / `Detail_3__c` (Text, optional, generic — relabeled per `Detail_Type__c`; unused for `HNW_Holding`, Suite/Sq Ft/Lease End for `Rent_Roll_Tenant`). Create/Update/Delete all go through plain GraphQL mutations, same as every other object in this list — no Apex involved.

### Custom Metadata Types (configuration, not data — these define the templates, nobody creates spread-specific records of these)

**`Financial_Line_Item__mdt`** — one record per row of every statement type (209 records across all types). `Statement_Type__c` · `Code__c` · `Label__c` · `Sort_Order__c` · `Indent_Level__c` · `Row_Type__c` (SectionHeader/LineItem/Subtotal/Total) · `Is_Calculated__c` · `Is_Editable__c` · `Is_Detail_Aggregated__c` (drives §3's read-only-plus-detail-grid behavior) · `Formula__c`. This *is* the grid definition — add a row here (and its mock-template twin) to add a line item anywhere in the app.

**`Spread_Subject_Mapping__mdt`** — maps a subject object to the full set of statement types it could ever show. `Subject_Object_Api_Name__c` · `Statement_Type__c` · `Sort_Order__c`. Has no category field — category-based narrowing happens client-side (§1), not here.

### Standard objects

`Account`, `Contact`, `Location` — the three subject types. `Opportunity` — linked only via `Related_Opportunity__c`, no deeper integration. **`Asset` is not integrated anywhere** despite being named in the ABL NOLV Waterfall's original spec — that integration was deliberately documented as a future design, not built in this pass (NOLV/OLV rates come from third-party appraisers, not from any Asset record today).

---

## 10. Supporting metadata

- **Apex (Financial Spreading's own)**: `FinancialLineItemRestService.cls` (the app's only read path for the two CMT types, since GraphQL can't query Custom Metadata directly) and `SpreadConsolidationService.cls` (§6) — both explicitly-documented exceptions to an otherwise GraphQL-only data layer. `Financial_Detail_Item__c` (§3, §9) does **not** need its own Apex — standard GraphQL mutations cover it.
- **Apex (the other 19 use-case tools, not Financial Spreading)**: 5 more classes (`SetupAuditTrailService`, `ExecutionArchitectureService`, `AsyncJobService`, `EventMonitoringService`, `DuplicateMergeService`) exist in this same app for unrelated governance/admin tools and share Financial Spreading's one permission set — see [README.md](README.md)'s "Why Apex, in exactly these places" table if you need them; they're out of scope for this document.
- **Permission set**: `Spreadsheet_Workbench_Access`.
- **App**: `Spreadsheet_Workbench` Custom Application, wrapping the `c__sfspreadsheet` UI Bundle (this React app).
- **Buttons**: "Sheets" WebLink on Account, Contact, Location, Financial_Spread__c.
- **Validation rule**: `Exactly_One_Subject` on `Financial_Spread__c`.

---

## 11. Known gaps (not fixed in this pass, worth tracking)

- **4 Key Ratios rows have no real-org backing.** `CRE_DSCR`, `DEBT_YIELD`, `CAP_RATE`, `OER` exist in the mock template but have no matching `Financial_Line_Item__mdt` record — they're invisible in a real org even though they render in the browser preview. Their formulas (`CRENOI.NOI` etc.) now resolve correctly once a CMT record exists, since `CRENOI` is a valid prefix (§8) — adding the 4 CMT records is the only remaining step.
- **Asset-Based Lending's NOLV Waterfall has no `Asset` object integration**, despite being named in its own spec — appraisal rates are entered directly, not sourced from any Asset record.
