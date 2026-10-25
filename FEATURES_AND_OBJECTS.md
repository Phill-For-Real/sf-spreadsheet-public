# Financial Spreading App — Features & Objects

A reference for everything the app does and every Salesforce object/field it reads or writes. Reflects the app as of the most recent merge (UK terminology, ABL NOLV Waterfall, automated Cash Flow Statement, Scenario Management).

---

## 1. Spread categories (statement types rendered)

Every spread has a **subject** (Account, Contact, or Location) and a **category** (a free-form label on `Financial_Spread__c.Statement_Category__c`). The category determines which statement-type grids actually render — narrowed client-side in `statementTypeNarrowing.ts`, since the Salesforce-side `Spread_Subject_Mapping__mdt` only tracks subject → full superset, not subject + category → narrowed set.

| Category | Subject | Statement types rendered | What it computes |
|---|---|---|---|
| **Business** (default) | Account | Income Statement, Balance Sheet, Cash Flow Statement, Key Ratios | UK-style 3-statement spread (Turnover, Trade Debtors/Creditors, Stock, Shareholders' Funds) plus an auto-derived indirect-method Cash Flow Statement and DSCR / Current Ratio / Debt-to-Equity. |
| **Guarantor** | Contact | Personal Financial Statement | An individual guarantor's assets, liabilities, and net worth (Cash at Bank and in Hand, Real Estate, Investments, Mortgages, Other Liabilities). Key Ratios is intentionally excluded — none of today's ratio formulas reference PFS codes. |
| **Leveraged_Buyout** | Account | LBO Cash Flow, LBO Debt Schedule, LBO Returns Waterfall | Unlevered free cash flow → debt-tranche paydown / cash sweep → sponsor MOIC and IRR. |
| **Asset_Based_Lending** | Account | Borrowing Base Certificate, ABL NOLV Waterfall | **BBC**: AR/Inventory eligible collateral vs. facility limit, with an overadvance warning. **NOLV Waterfall**: applies Orderly/Net-Orderly Liquidation Value rates to raw materials, WIP, and finished goods, nets out auctioneer fees, carve-outs, and admin/wind-down expenses, down to a final Net Collateral Recovery figure — a distressed-liquidation view distinct from BBC's going-concern borrowing base. |
| **CRE_NOI** | Location | CRE NOI Statement, Key Ratios | Rent-roll/NOI underwriting for a stabilized property. Of Key Ratios' 4 CRE-specific rows (CRE DSCR, Debt Yield, Cap Rate, OER), **only these 4 currently render blank in a real org** — see §6, Known Gaps. |
| **CRE_Construction_Drawdown** | Location | CRE Construction Drawdown | Construction-loan drawdown tracking with a period-over-period cumulative-draw roll-forward. Key Ratios excluded — no NOI exists yet mid-construction. |

An unrecognized category string falls back per subject: Account → Business, Contact → Guarantor, Location → CRE_NOI.

---

## 2. Workbench controls (every spread, regardless of category)

In `FinancialStatementWorkbench.tsx`'s header and dialogs:

- **Common-size (%) view** — Income Statement as % of Net Revenue, Balance Sheet as % of Total Assets. Display-only; never touches saved values.
- **Variance view** (off by default) — read-only $ / % change columns between consecutive periods.
- **Units: Actual / Thousands (K) / Millions (M)** — scales currency display only.
- **Scenario: Base / Downside / Stress / Upside** — filters which periods render (see §4).
- **Compare** — appears once more than one scenario has data; toggles a scenario-comparison panel.
- **Add Scenario** — clones the Base scenario's periods and values into a new scenario as a starting point.
- **Undo / Redo** — draft-edit history.
- **Generate Consolidation** — rolls up child Business spreads onto this spread as parent (see §5).
- **Add Period** — new period (label, end date, type: Historical/Interim/Projected), tagged to whichever scenario is currently selected.
- **Delete period** (trash icon) — confirms, then cascades to every value under it.
- **Discard** — clears all unsaved edits.

---

## 3. Entry points

**Home page** — 6 use-case tiles, each deep-linking into the search page with subject kind + category pre-selected: Business, Guarantor, Leveraged Buyout, Asset-Based Lending, CRE Rent Roll/NOI, CRE Construction Drawdown.

**New Spread dialog** (`FinancialSpreadListPage.tsx`) — search/pick a subject (Account/Contact/Location) → category picker (hidden for Contact, always Guarantor) → **Number of years** (1–5, default 3) → **Consolidate Child Accounts** checkbox (Business only, with its own child-spread search) → Create.

**Record buttons** — a "Sheets" WebLink button on Account, Contact, Location, and Financial_Spread__c itself, deep-linking straight into the app (a specific spread for Financial_Spread__c; the subject's existing-spreads list for the other three).

**Deep-link query params** on `/financial-spreading`: `?objectApiName=&recordId=` pre-selects an exact record; `?objectApiName=&category=` (no record yet) pre-sets kind + category only — what the Home tiles use.

---

## 4. Scenario Management

A `Scenario__c` picklist (Base\*/Downside/Stress/Upside) on `Financial_Period__c` lets one spread hold several independent sets of periods — one per scenario — without a separate spread or any risk to the primary actuals.

- **Add Scenario** clones every Base period (same label, end date, type, sequence) plus every line value onto brand-new period records tagged with the target scenario.
- The underwriter then edits the clone directly (e.g. lowers Revenue 15% for a Downside case); every calculated Subtotal/Total/Key Ratio recomputes through the ordinary formula engine — no separate "shock" mechanism.
- The scenario selector filters which periods render anywhere in the workbench, including the live Projected-period recompute (periods from different scenarios are never mixed in one calculation).
- **Scenario Comparison** currently shows only a checklist of which scenarios have a period for each label — it does **not** yet show DSCR/Current Ratio side-by-side, despite that being the original ask. Flagged as a follow-up, not built yet.

---

## 5. Consolidation

A parent spread can roll up one or more child Business spreads: child periods are matched to the parent by (label, end date), line values are summed per matched period + line-item code, and the parent's period/value records are upserted (safe to re-run after a child's numbers change). The parent is flagged `Is_Consolidated__c` and renders fully read-only in the workbench — edit the children, then re-run "Generate Consolidation" to refresh.

## 6. Projections

One `Financial_Assumption__c` per spread holds three growth-rate assumptions (Revenue, COGS as % of Revenue, OpEx growth). Any period marked **Projected** has its Revenue/COGS/OpEx auto-computed live, chaining off the immediately-prior period in the *same scenario* — written into the same draft store a manual edit uses, so it saves/undoes normally. Nothing else on a Projected period is automatic; every other line item is still typed in by hand.

---

## 7. Formula engine

`Formula__c` (and the mock template's matching `formula`) supports:

- `+` / `-` chains, and at most one top-level `/` (for ratios — numerator and denominator are each their own chain).
- Pure `*` product chains (never mixed with `+`/`-` in the same formula).
- `MIN(a, b)` / `MAX(a, b)`.
- `IRR(expr)` — closed-form `expr^(1/N) - 1`, where N is the holding period in years between the earliest and current period.
- `PREV_PERIOD(CODE)` — the same code's value one period earlier.
- `PREFIX.CODE` — a line item in another loaded statement type, for the same period.
- `PREV_PERIOD(PREFIX.CODE)` — a line item in another statement, one period earlier (added for the Cash Flow Statement's working-capital-delta formulas).

Current statement-type prefixes: `IS` → Income Statement, `BS` → Balance Sheet, `PFS` → Personal Financial Statement, `CF` → Cash Flow Statement, `KR` → Key Ratios, `LBO` → LBO Cash Flow, `LBO_DS` → LBO Debt Schedule, `LBO_RW` → LBO Returns Waterfall. No prefix exists yet for CRE NOI, Borrowing Base Certificate, the ABL NOLV Waterfall, or CRE Construction Drawdown — nothing outside the 8 types above can be cross-referenced by a formula today.

---

## 8. Salesforce objects

### Custom objects

**`Financial_Spread__c`** — one record per spread.
`Account__c` / `Contact__c` / `Location__c` (Lookups — exactly one populated, enforced by the `Exactly_One_Subject` validation rule) · `Related_Opportunity__c` (Lookup → Opportunity) · `Statement_Category__c` (free-form Text, no enum — see §1) · `Status__c` (Picklist: Draft\*/In Review/Finalized) · `Spread_Label__c` (Text) · `Parent_Spread__c` (Lookup → itself, for consolidation) · `Is_Consolidated__c` (Checkbox).

**`Financial_Period__c`** — one record per period per spread per scenario; master-detail to `Financial_Spread__c`.
`Period_Label__c` (Text) · `Period_End_Date__c` (Date) · `Period_Type__c` (Picklist: Historical/Interim/Projected) · `Sequence__c` (Number — ordering within a scenario) · `Scenario__c` (Picklist: Base\*/Downside/Stress/Upside).

**`Financial_Line_Value__c`** — one record per entered or saved cell; master-detail to `Financial_Period__c`.
`Line_Item_Code__c` (Text — matches a `Financial_Line_Item__mdt.Code__c`) · `Value__c` (Currency).

**`Financial_Assumption__c`** — one record per spread; master-detail to `Financial_Spread__c`.
`Revenue_Growth_Percent__c` / `COGS_Percent_Of_Revenue__c` / `OpEx_Growth_Percent__c` (Percent).

### Custom Metadata Types (configuration, not data — these define the templates, nobody creates spread-specific records of these)

**`Financial_Line_Item__mdt`** — one record per row of every statement type (205 records across all types). `Statement_Type__c` · `Code__c` · `Label__c` · `Sort_Order__c` · `Indent_Level__c` · `Row_Type__c` (SectionHeader/LineItem/Subtotal/Total) · `Is_Calculated__c` · `Is_Editable__c` · `Formula__c`. This *is* the grid definition — add a row here (and its mock-template twin) to add a line item anywhere in the app.

**`Spread_Subject_Mapping__mdt`** — maps a subject object to the full set of statement types it could ever show. `Subject_Object_Api_Name__c` · `Statement_Type__c` · `Sort_Order__c`. Has no category field — category-based narrowing happens client-side (§1), not here.

### Standard objects

`Account`, `Contact`, `Location` — the three subject types. `Opportunity` — linked only via `Related_Opportunity__c`, no deeper integration. **`Asset` is not integrated anywhere** despite being named in the ABL NOLV Waterfall's original spec — that integration was deliberately documented as a future design, not built in this pass (NOLV/OLV rates come from third-party appraisers, not from any Asset record today).

---

## 9. Supporting metadata

- **Apex**: `FinancialLineItemRestService.cls` (the app's only read path for the two CMT types, since GraphQL can't query Custom Metadata directly) and `SpreadConsolidationService.cls` (§5) — both explicitly-documented exceptions to an otherwise GraphQL-only data layer.
- **Permission set**: `Spreadsheet_Workbench_Access`.
- **App**: `Spreadsheet_Workbench` Custom Application, wrapping the `c__sfspreadsheet` UI Bundle (this React app).
- **Buttons**: "Sheets" WebLink on Account, Contact, Location, Financial_Spread__c.
- **Validation rule**: `Exactly_One_Subject` on `Financial_Spread__c`.

---

## 10. Known gaps (not fixed in this pass, worth tracking)

- **4 Key Ratios rows have no real-org backing.** `CRE_DSCR`, `DEBT_YIELD`, `CAP_RATE`, `OER` exist in the mock template but have no matching `Financial_Line_Item__mdt` record — they're invisible in a real org even though they render in the browser preview.
- **Those same 4 ratios can't resolve correctly even with a CMT record added**, because `CRENOI` is missing from `STATEMENT_PREFIXES` — their formulas reference `CRENOI.NOI` etc., which has no prefix mapping today.
- **Scenario Comparison is a placeholder** — shows which scenarios have data, not the DSCR/Current Ratio side-by-side comparison the feature originally asked for.
- **`Scenario__c` has not been deployed to any real org yet** — the GraphQL schema cache this repo validates against predates the field, so a real-org build will need `sf project deploy` followed by a fresh `npm run graphql:schema && npm run graphql:codegen` before it builds clean again (same step `Location__c` needed earlier).
- **Asset-Based Lending's NOLV Waterfall has no `Asset` object integration**, despite being named in its own spec — appraisal rates are entered directly, not sourced from any Asset record.
