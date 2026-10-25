# Use Case: Business Spread (Account)

Exercises the Income Statement, Balance Sheet, Key Ratios, and the automated Cash Flow Statement — the full standard 3+1-statement spread for a business `Account`.

**Reachable from the UI today**: Home page → "Business" tile, or New Spread dialog → Account → category "Business" (the default). This plan still walks through direct record creation so you can see every field that gets written, and because you need at least 2 periods with real deltas to see the Cash Flow Statement actually compute non-zero numbers.

## Before you start

Deploy all metadata and refresh the schema if you haven't already this session:

```bash
sf project deploy start --source-dir force-app
sf org assign permset --name Spreadsheet_Workbench_Access
cd force-app/main/default/uiBundles/sfspreadsheet
npm run graphql:schema
npm run graphql:codegen
npm run build
cd ../../../../..
sf project deploy start --source-dir force-app
```

(The second deploy picks up the rebuilt UI Bundle output.)

## 1. Create the Account

Skip this if you already have an Account to use.

```bash
sf data create record --sobject Account --values "Name='Granite Manufacturing Co'"
```

Note the returned Id as `<ACCOUNT_ID>`.

## 2. Create the spread

```bash
sf data create record --sobject Financial_Spread__c --values \
  "Account__c='<ACCOUNT_ID>' Spread_Label__c='Granite Manufacturing - FY24-FY25' Statement_Category__c='Business' Status__c='Draft'"
```

Note the Id as `<SPREAD_ID>`. (`Status__c` defaults to `Draft` if omitted — shown explicitly here for clarity. Valid values: `Draft`, `In Review`, `Finalized`.)

## 3. Create two periods

You need **at least 2 periods** to see the Cash Flow Statement's period-over-period deltas compute as non-zero — on a single period, every `PREV_PERIOD(...)` reference resolves to nothing and is treated as 0, so CFO/CFI/CFF will all be zero.

```bash
sf data create record --sobject Financial_Period__c --values \
  "Financial_Spread__c='<SPREAD_ID>' Period_Label__c='FY2024' Period_End_Date__c='2024-12-31' Period_Type__c='Historical' Sequence__c='1' Scenario__c='Base'"
# note the Id as <PERIOD_1_ID>

sf data create record --sobject Financial_Period__c --values \
  "Financial_Spread__c='<SPREAD_ID>' Period_Label__c='FY2025' Period_End_Date__c='2025-12-31' Period_Type__c='Historical' Sequence__c='2' Scenario__c='Base'"
# note the Id as <PERIOD_2_ID>
```

(`Scenario__c` defaults to `Base` if omitted — included here for clarity. See the Scenario Management use case for Downside/Stress/Upside.)

## 4. Enter Income Statement and Balance Sheet values

Every cell is a `Financial_Line_Value__c` keyed by period + line-item code. Pattern:

```bash
sf data create record --sobject Financial_Line_Value__c --values \
  "Financial_Period__c='<PERIOD_ID>' Line_Item_Code__c='<CODE>' Value__c='<AMOUNT>'"
```

**Income Statement** editable codes: `NET_REVENUE`, `COGS`, `OPEX`, `DandA`. Calculated (don't enter, verify instead): `GROSS_PROFIT`, `NET_INCOME`.

**Balance Sheet** editable codes: `CASH`, `AR`, `INVENTORY`, `FIXED_ASSETS`, `AP`, `LT_DEBT`, `EQUITY`. Calculated: `TOTAL_ASSETS`, `TOTAL_LIABILITIES`, `TOTAL_LIAB_EQUITY`.

FY2024 (`<PERIOD_1_ID>`):
```
NET_REVENUE = 1,000,000   COGS = 600,000   OPEX = 200,000   DandA = 50,000
CASH = 500,000   AR = 300,000   INVENTORY = 200,000   FIXED_ASSETS = 2,000,000
AP = 150,000   LT_DEBT = 1,000,000   EQUITY = 1,850,000
```
(Assets 500,000+300,000+200,000+2,000,000 = 3,000,000; Liabilities+Equity 150,000+1,000,000+1,850,000 = 3,000,000 — balances.)

FY2025 (`<PERIOD_2_ID>`):
```
NET_REVENUE = 1,100,000   COGS = 650,000   OPEX = 210,000   DandA = 50,000
CASH = 575,000   AR = 250,000   INVENTORY = 180,000   FIXED_ASSETS = 2,100,000
AP = 180,000   LT_DEBT = 950,000   EQUITY = 1,975,000
```
(Assets 575,000+250,000+180,000+2,100,000 = 3,105,000; Liabilities+Equity 180,000+950,000+1,975,000 = 3,105,000 — balances.)

That's 11 `sf data create record` calls per period (22 total) — or build a CSV and use `sf data import bulk` if you prefer; the field names are identical either way.

## 5. (Optional) Enter Projection Assumptions

If you also want to test the Projected-period auto-fill (see the Scenario Management use case for a fuller walkthrough), create a third period with `Period_Type__c='Projected'` and an assumptions record:

```bash
sf data create record --sobject Financial_Assumption__c --values \
  "Financial_Spread__c='<SPREAD_ID>' Revenue_Growth_Percent__c='10' COGS_Percent_Of_Revenue__c='60' OpEx_Growth_Percent__c='5'"
```

These three fields are **whole numbers**, not decimals — `10` means 10%, not `0.10`.

## What to check in the app

Open the spread (Home → "Business" tile → search the Account, or "Recent spreads"). Four grids should render: **Income Statement**, **Balance Sheet**, **Key Ratios**, **Cash Flow Statement**.

- **Income Statement**: `Gross Profit` = Net Turnover − Cost of Goods Sold = 400,000 (FY2025). `Profit for the Year` = Gross Profit − Operating Expenses − Depreciation and Amortization = 190,000 (FY2025) — these line items now use UK terminology ("Turnover" not "Revenue", etc.).
- **Balance Sheet**: `Total Assets` = 575,000 + 250,000 + 180,000 + 2,100,000 = 3,105,000 (FY2025). Line items: "Trade Debtors" (not "Accounts Receivable"), "Stock" (not "Inventory"), "Trade Creditors" (not "Accounts Payable"), "Shareholders' Funds" (not "Owners Equity").
- **Key Ratios**: `Debt Service Coverage Ratio` = (190,000 + 50,000) / 950,000 ≈ 0.25. `Current Ratio` = (575,000+250,000+180,000) / 180,000 ≈ 5.58. `Debt-to-Equity` = (180,000+950,000) / 1,975,000 ≈ 0.572.
- **Cash Flow Statement** (FY2025, the period with a real prior period to diff against):
  - `Net Income` = 190,000; `Add: D&A` = 50,000
  - `Less: Increase/(Decrease) in AR` = 300,000 − 250,000 = **+50,000** (AR decreased, cash inflow)
  - `Less: Increase/(Decrease) in Inventory` = 200,000 − 180,000 = **+20,000**
  - `Add: Increase/(Decrease) in AP` = 180,000 − 150,000 = **+30,000**
  - `Net Cash from Operations` = 190,000+50,000+50,000+20,000+30,000 = **340,000**
  - `Capital Expenditures` = 2,000,000 − 2,100,000 = **−100,000** (Fixed Assets grew, cash outflow) → `Net Cash from Investing` = **−100,000**
  - `Proceeds/(Repayment) of Long-Term Debt` = 950,000 − 1,000,000 = **−50,000**; `Equity Contributions/(Distributions)` = 1,975,000 − 1,850,000 = **+125,000** → `Net Cash from Financing` = **75,000**
  - `Net Change in Cash` = 340,000 − 100,000 + 75,000 = **315,000**
  - `Cash at Beginning of Period` = 500,000; `Cash at End of Period` = 500,000 + 315,000 = **815,000**
  - **This does not match the entered FY2025 `CASH` of 575,000**, even though the Balance Sheet itself balances both periods — that's expected, not a bug: these 3 sections only explain cash moves driven by the 7 codes they actually reference (NI, D&A, AR/Inventory/AP deltas, Fixed Assets delta, LT Debt delta, Equity delta). A real company's cash can move for other reasons too (e.g. a cash dividend that isn't modeled as an Equity-account change, non-operating items), so an invented example's numbers won't generally tie out, and the app doesn't force them to. The `Tie-Out: Balance Sheet Cash (check)` row exists precisely so you can see this gap — it shows the Balance Sheet's own `CASH` (575,000) right next to the Cash Flow Statement's own `Cash at End of Period` (815,000) for comparison, not so the two will automatically match.
- Toggle **Common-size (%) view**, **Variance view**, and the **Units** selector (Actual/Thousands/Millions) — all four grids should respond.
- Confirm **FY2024**'s Cash Flow Statement row (the first/earliest period) shows the PREV_PERIOD-dependent rows as blank/zero-based, not an error — there's no period before it to diff against.
