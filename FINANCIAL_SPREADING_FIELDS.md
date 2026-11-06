# Financial Spreading — Field Reference by Use Case

Every `Financial_Line_Item__mdt` row (209 total), grouped by use case (`Financial_Spread__c.Statement_Category__c`) and the statement-type grid it belongs to. Generated directly from the deployed `force-app/main/default/customMetadata/Financial_Line_Item.*.md-meta.xml` files — verified byte-identical to the mock-mode template (`src/mocks/mockLineItemTemplates.ts`) and this app's own passing test suite as of 2026-11-05.

**How to read each table:**
- **Code** — `Line_Item_Code__c` / `Financial_Line_Item__mdt.Code__c`. What a `Financial_Line_Value__c` row's `Line_Item_Code__c` must match to populate that cell.
- **Editable** rows are typed in directly by a user (or a data loader) as a `Financial_Line_Value__c`.
- **_Calculated_** rows are never stored directly — their value is computed live in the browser from the `Formula__c` expression shown, every time the grid renders. Nothing in Salesforce persists a calculated value unless something (e.g. a one-time data-load script) explicitly writes it as a `Financial_Line_Value__c` too.
- **detail-aggregated** rows (`Is_Detail_Aggregated__c=true`) are calculated by summing `Financial_Detail_Item__c` child records filtered to that code, not from a formula and not from a single stored value at all. There are only 3 in the whole system: `REV_GPR`, `PFS_REAL_ESTATE`, `PFS_INVESTMENTS`.
- **Formula** is the literal `Formula__c` string. `PREFIX.CODE` means "this code, on another loaded statement type, for the same period" — see the prefix table below. `PREV_PERIOD(CODE)` means "this code, one period earlier by `Sequence__c` order."

## Cross-statement prefixes

| Prefix | Statement type |
|---|---|
| `IS` | Income Statement (`IncomeStatement`) |
| `BS` | Balance Sheet (`BalanceSheet`) |
| `PFS` | Personal Financial Statement (`PersonalFinancialStatement`) |
| `CF` | Cash Flow Statement (`CashFlowStatement`) |
| `KR` | Key Ratios (`KeyRatios`) |
| `LBO` | LBO Cash Flow (`LBO_CashFlow`) |
| `LBO_DS` | LBO Debt Schedule (`LBO_DebtSchedule`) |
| `LBO_RW` | LBO Returns Waterfall (`LBO_ReturnsWaterfall`) |
| `CRENOI` | CRE NOI Statement (`CRE_NOI_Statement`) |

No prefix exists for `BorrowingBaseCertificate`, `ABL_NOLV_Waterfall`, or `CRE_Construction_Drawdown` — nothing outside the 9 statement types above can be cross-referenced by a formula.

---

## Contents

- [Business](#business) (Account subject)
- [Guarantor](#guarantor) (Contact subject)
- [Leveraged_Buyout](#leveraged-buyout) (Account subject)
- [Asset_Based_Lending](#asset-based-lending) (Account subject)
- [CRE_NOI](#cre-noi) (Location subject)
- [CRE_Construction_Drawdown](#cre-construction-drawdown) (Location subject)

---

## Business

**Subject:** Account  
**Statement types shown:** `IncomeStatement`, `BalanceSheet`, `CashFlowStatement`, `KeyRatios`

UK-style 3-statement spread (Turnover, Trade Debtors/Creditors, Stock, Shareholders' Funds) plus an auto-derived indirect-method Cash Flow Statement and 3 Key Ratios.

### Income Statement (`IncomeStatement`)

| Code | Label | Type | Kind | Formula |
|---|---|---|---|---|
| `IS_REVENUE_HEADER` | Turnover | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`NET_REVENUE` | Net Turnover | LineItem | editable |  |
| &nbsp;&nbsp;`COGS` | Cost of Goods Sold | LineItem | editable |  |
| `GROSS_PROFIT` | Gross Profit | Subtotal | _calculated_ | `NET_REVENUE - COGS` |
| &nbsp;&nbsp;`OPEX` | Operating Expenses | LineItem | editable |  |
| &nbsp;&nbsp;`DandA` | Depreciation and Amortization | LineItem | editable |  |
| `NET_INCOME` | Profit for the Year | Total | _calculated_ | `GROSS_PROFIT - OPEX - DandA` |

### Balance Sheet (`BalanceSheet`)

| Code | Label | Type | Kind | Formula |
|---|---|---|---|---|
| `BS_ASSETS_HEADER` | Assets | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`CASH` | Cash and Cash Equivalents | LineItem | editable |  |
| &nbsp;&nbsp;`AR` | Trade Debtors | LineItem | editable |  |
| &nbsp;&nbsp;`INVENTORY` | Stock | LineItem | editable |  |
| &nbsp;&nbsp;`FIXED_ASSETS` | Net Fixed Assets | LineItem | editable |  |
| `TOTAL_ASSETS` | Total Assets | Total | _calculated_ | `CASH + AR + INVENTORY + FIXED_ASSETS` |
| `BS_LIABILITIES_HEADER` | Liabilities | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`AP` | Trade Creditors | LineItem | editable |  |
| &nbsp;&nbsp;`LT_DEBT` | Long Term Debt | LineItem | editable |  |
| `TOTAL_LIABILITIES` | Total Liabilities | Subtotal | _calculated_ | `AP + LT_DEBT` |
| &nbsp;&nbsp;`EQUITY` | Shareholders' Funds | LineItem | editable |  |
| `TOTAL_LIAB_EQUITY` | Total Liabilities and Equity | Total | _calculated_ | `TOTAL_LIABILITIES + EQUITY` |

### Cash Flow Statement (`CashFlowStatement`)

| Code | Label | Type | Kind | Formula |
|---|---|---|---|---|
| `CF_OPERATING_HEADER` | Cash Flow from Operations | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`CF_NET_INCOME` | Net Income | LineItem | _calculated_ | `IS.NET_INCOME` |
| &nbsp;&nbsp;`CF_ADD_DandA` | Add: Depreciation & Amortization | LineItem | _calculated_ | `IS.DandA` |
| &nbsp;&nbsp;`CF_CHG_AR` | Less: Increase/(Decrease) in AR | LineItem | _calculated_ | `PREV_PERIOD(BS.AR) - BS.AR` |
| &nbsp;&nbsp;`CF_CHG_INV` | Less: Increase/(Decrease) in Inventory | LineItem | _calculated_ | `PREV_PERIOD(BS.INVENTORY) - BS.INVENTORY` |
| &nbsp;&nbsp;`CF_CHG_AP` | Add: Increase/(Decrease) in AP | LineItem | _calculated_ | `BS.AP - PREV_PERIOD(BS.AP)` |
| `CF_OPERATING` | Net Cash from Operations | Total | _calculated_ | `CF_NET_INCOME + CF_ADD_DandA + CF_CHG_AR + CF_CHG_INV + CF_CHG_AP` |
| `CF_INVESTING_HEADER` | Cash Flow from Investing | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`CF_CAPEX` | Capital Expenditures (Fixed Assets) | LineItem | _calculated_ | `PREV_PERIOD(BS.FIXED_ASSETS) - BS.FIXED_ASSETS` |
| `CF_INVESTING` | Net Cash from Investing | Total | _calculated_ | `CF_CAPEX` |
| `CF_FINANCING_HEADER` | Cash Flow from Financing | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`CF_CHG_LT_DEBT` | Proceeds/(Repayment) of Long-Term Debt | LineItem | _calculated_ | `BS.LT_DEBT - PREV_PERIOD(BS.LT_DEBT)` |
| &nbsp;&nbsp;`CF_CHG_EQUITY` | Equity Contributions/(Distributions) | LineItem | _calculated_ | `BS.EQUITY - PREV_PERIOD(BS.EQUITY)` |
| `CF_FINANCING` | Net Cash from Financing | Total | _calculated_ | `CF_CHG_LT_DEBT + CF_CHG_EQUITY` |
| `CF_NET_CHANGE_HEADER` | Cash Reconciliation | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`CF_BEGINNING_CASH` | Cash at Beginning of Period | LineItem | _calculated_ | `PREV_PERIOD(BS.CASH)` |
| &nbsp;&nbsp;`CF_NET_CHANGE` | Net Change in Cash | LineItem | _calculated_ | `CF_OPERATING + CF_INVESTING + CF_FINANCING` |
| `CF_ENDING_CASH` | Cash at End of Period | Total | _calculated_ | `CF_BEGINNING_CASH + CF_NET_CHANGE` |
| &nbsp;&nbsp;`CF_TIE_OUT_CHECK` | Tie-Out: Balance Sheet Cash (check) | LineItem | _calculated_ | `BS.CASH` |

### Key Ratios (`KeyRatios`)

| Code | Label | Type | Kind | Formula |
|---|---|---|---|---|
| `DSCR` | Debt Service Coverage Ratio | LineItem | _calculated_ | `IS.NET_INCOME + IS.DandA / BS.LT_DEBT` |
| `CURRENT_RATIO` | Current Ratio | LineItem | _calculated_ | `BS.CASH + BS.AR + BS.INVENTORY / BS.AP` |
| `DEBT_TO_EQUITY` | Debt-to-Equity | LineItem | _calculated_ | `BS.TOTAL_LIABILITIES / BS.EQUITY` |
| `CRE_DSCR` | CRE Debt Service Coverage Ratio | LineItem | _calculated_ | `CRENOI.NOI / BS.LT_DEBT` |
| `DEBT_YIELD` | Debt Yield % | LineItem | _calculated_ | `CRENOI.NOI / BS.LT_DEBT` |
| `CAP_RATE` | Capitalization Rate % | LineItem | _calculated_ | `CRENOI.NOI / BS.FIXED_ASSETS` |
| `OER` | Operating Expense Ratio | LineItem | _calculated_ | `CRENOI.TOTAL_OPEX / CRENOI.EGI` |

**Ratios surfaced for this use case:** `DSCR`, `CURRENT_RATIO`, `DEBT_TO_EQUITY` (every other `KeyRatios` code renders but is irrelevant/blank for this subject type, since its formula references codes this use case never populates).

---

## Guarantor

**Subject:** Contact  
**Statement types shown:** `PersonalFinancialStatement`

An individual guarantor's assets, liabilities, and net worth. Real Estate and Investments are itemized via `Financial_Detail_Item__c` rows, not typed as one lump sum. Key Ratios is excluded — none of the ratio formulas reference PFS codes.

### Personal Financial Statement (`PersonalFinancialStatement`)

| Code | Label | Type | Kind | Formula |
|---|---|---|---|---|
| `PFS_ASSETS_HEADER` | Assets | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`PFS_CASH` | Cash at Bank and in Hand | LineItem | editable |  |
| &nbsp;&nbsp;`PFS_REAL_ESTATE` | Real Estate Owned | LineItem | **detail-aggregated** |  |
| &nbsp;&nbsp;`PFS_INVESTMENTS` | Stocks, Bonds, and Other Investments | LineItem | **detail-aggregated** |  |
| `PFS_TOTAL_ASSETS` | Total Assets | Total | _calculated_ | `PFS_CASH + PFS_REAL_ESTATE + PFS_INVESTMENTS` |
| `PFS_LIABILITIES_HEADER` | Liabilities | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`PFS_MORTGAGES` | Mortgages Payable | LineItem | editable |  |
| &nbsp;&nbsp;`PFS_OTHER_LIAB` | Other Liabilities | LineItem | editable |  |
| `PFS_TOTAL_LIAB` | Total Liabilities | Subtotal | _calculated_ | `PFS_MORTGAGES + PFS_OTHER_LIAB` |
| `PFS_NET_WORTH` | Net Worth | Total | _calculated_ | `PFS_TOTAL_ASSETS - PFS_TOTAL_LIAB` |

---

## Leveraged_Buyout

**Subject:** Account  
**Statement types shown:** `LBO_CashFlow`, `LBO_DebtSchedule`, `LBO_ReturnsWaterfall`

Unlevered free cash flow → debt-tranche paydown / cash sweep → sponsor MOIC and IRR. The deepest cross-statement chain in the app: Cash Flow feeds the Debt Schedule's cash-sweep math, which feeds the Returns Waterfall's Net Debt, which feeds MOIC and Sponsor IRR.

### LBO Cash Flow (`LBO_CashFlow`)

| Code | Label | Type | Kind | Formula |
|---|---|---|---|---|
| `LBO_CF_REVENUE_HEADER` | Revenue | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`REV` | Total Revenue | LineItem | editable |  |
| `LBO_CF_EBITDA_HEADER` | EBITDA | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`EBITDA` | Adjusted EBITDA | LineItem | editable |  |
| `LBO_CF_DEDUCTIONS_HEADER` | Deductions from EBITDA | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`LESS_CAPEX` | Less: Capital Expenditures | LineItem | editable |  |
| &nbsp;&nbsp;`LESS_NWC` | Less: Net Working Capital Investment | LineItem | editable |  |
| &nbsp;&nbsp;`LESS_TAXES` | Less: Cash Taxes Paid | LineItem | editable |  |
| `FCF_UNLEVERED` | Free Cash Flow Available for Debt Service (FCFADS) | Total | _calculated_ | `EBITDA - LESS_CAPEX - LESS_NWC - LESS_TAXES` |

### LBO Debt Schedule (`LBO_DebtSchedule`)

| Code | Label | Type | Kind | Formula |
|---|---|---|---|---|
| `LBO_DS_REVOLVER_HEADER` | Revolving Credit Facility | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`REVOLVER_BEG_BAL` | Beginning Balance | LineItem | editable |  |
| &nbsp;&nbsp;`REVOLVER_DRAW_PAYDOWN` | Draw/(Paydown) | LineItem | editable |  |
| &nbsp;&nbsp;`REVOLVER_END_BAL` | Ending Balance | LineItem | _calculated_ | `REVOLVER_BEG_BAL + REVOLVER_DRAW_PAYDOWN` |
| &nbsp;&nbsp;`REVOLVER_INTEREST` | Interest Expense | LineItem | editable |  |
| `LBO_DS_TLA_HEADER` | Senior Term Loan A (TLA) | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`TLA_BEG_BAL` | Beginning Balance | LineItem | editable |  |
| &nbsp;&nbsp;`TLA_MANDATORY_AMORT` | Mandatory Amortization | LineItem | editable |  |
| &nbsp;&nbsp;`TLA_SWEEP_PAYDOWN` | Excess Cash Sweep Paydown | LineItem | editable |  |
| &nbsp;&nbsp;`TLA_END_BAL` | Ending Balance | LineItem | _calculated_ | `TLA_BEG_BAL - TLA_MANDATORY_AMORT - TLA_SWEEP_PAYDOWN` |
| &nbsp;&nbsp;`TLA_INTEREST` | Interest Expense | LineItem | editable |  |
| `LBO_DS_TLB_HEADER` | Term Loan B (TLB) | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`TLB_BEG_BAL` | Beginning Balance | LineItem | editable |  |
| &nbsp;&nbsp;`TLB_MANDATORY_AMORT` | Mandatory Amortization | LineItem | editable |  |
| &nbsp;&nbsp;`TLB_SWEEP_PAYDOWN` | Cash Sweep Paydown | LineItem | editable |  |
| &nbsp;&nbsp;`TLB_END_BAL` | Ending Balance | LineItem | _calculated_ | `TLB_BEG_BAL - TLB_MANDATORY_AMORT - TLB_SWEEP_PAYDOWN` |
| &nbsp;&nbsp;`TLB_INTEREST` | Interest Expense | LineItem | editable |  |
| `LBO_DS_MEZZ_HEADER` | Subordinated / Mezzanine Notes | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`MEZZ_BEG_BAL` | Beginning Balance | LineItem | editable |  |
| &nbsp;&nbsp;`MEZZ_PIK_INTEREST` | Payment-in-Kind (PIK) Interest | LineItem | editable |  |
| &nbsp;&nbsp;`MEZZ_CASH_PAYDOWN` | Cash Paydown | LineItem | editable |  |
| &nbsp;&nbsp;`MEZZ_END_BAL` | Ending Balance | LineItem | _calculated_ | `MEZZ_BEG_BAL + MEZZ_PIK_INTEREST - MEZZ_CASH_PAYDOWN` |
| `LBO_DS_SUMMARY_HEADER` | Summary | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`TOTAL_MANDATORY_AMORT` | Total Mandatory Amortization | Subtotal | _calculated_ | `TLA_MANDATORY_AMORT + TLB_MANDATORY_AMORT` |
| &nbsp;&nbsp;`TOTAL_CASH_INTEREST` | Total Cash Interest Expense | Subtotal | _calculated_ | `REVOLVER_INTEREST + TLA_INTEREST + TLB_INTEREST` |
| &nbsp;&nbsp;`FCF_POST_MANDATORY` | FCF After Mandatory Amort & Interest | Subtotal | _calculated_ | `LBO.FCF_UNLEVERED - TOTAL_MANDATORY_AMORT - TOTAL_CASH_INTEREST` |
| `TOTAL_DEBT_ENDING` | Total Debt Ending Balance | Total | _calculated_ | `REVOLVER_END_BAL + TLA_END_BAL + TLB_END_BAL + MEZZ_END_BAL` |

### LBO Returns Waterfall (`LBO_ReturnsWaterfall`)

| Code | Label | Type | Kind | Formula |
|---|---|---|---|---|
| `LBO_RW_EXIT_HEADER` | Exit Valuation | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`EXIT_EBITDA` | Final Period EBITDA | LineItem | editable |  |
| &nbsp;&nbsp;`EXIT_MULTIPLE` | Exit EV/EBITDA Multiple | LineItem | editable |  |
| &nbsp;&nbsp;`ENTERPRISE_VAL` | Enterprise Value | Subtotal | _calculated_ | `EXIT_EBITDA * EXIT_MULTIPLE` |
| `LBO_RW_NETDEBT_HEADER` | Less: Net Debt at Exit | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`LESS_TOTAL_DEBT` | Total Debt at Exit | LineItem | _calculated_ | `LBO_DS.TOTAL_DEBT_ENDING` |
| &nbsp;&nbsp;`PLUS_CASH` | Plus: Cash Balance at Exit | LineItem | editable |  |
| &nbsp;&nbsp;`NET_DEBT` | Net Debt | Subtotal | _calculated_ | `LESS_TOTAL_DEBT - PLUS_CASH` |
| `LBO_RW_EQUITY_HEADER` | Sponsor Equity Value | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`ENDING_EQUITY` | Ending Sponsor Equity Value | Subtotal | _calculated_ | `ENTERPRISE_VAL - NET_DEBT` |
| &nbsp;&nbsp;`ENTRY_EQUITY` | Entry Sponsor Equity Invested (Period 0) | LineItem | editable |  |
| `LBO_RW_METRICS_HEADER` | Investment Returns | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`MOIC` | Multiple on Invested Capital (MOIC) | Subtotal | _calculated_ | `ENDING_EQUITY / ENTRY_EQUITY` |
| &nbsp;&nbsp;`SPONSOR_IRR` | Sponsor IRR (%) | LineItem | _calculated_ | `IRR(MOIC)` |

---

## Asset_Based_Lending

**Subject:** Account  
**Statement types shown:** `BorrowingBaseCertificate`, `ABL_NOLV_Waterfall`

**Borrowing Base Certificate**: AR/Inventory eligible collateral vs. facility limit, with an overadvance warning when `NET_AVAIL` goes negative. **ABL NOLV Waterfall**: applies Orderly/Net-Orderly Liquidation Value rates to raw materials, WIP, and finished goods, nets out auctioneer fees/carve-outs/admin expenses, down to a final Net Collateral Recovery — a distressed-liquidation view distinct from BBC's going-concern borrowing base.

### Borrowing Base Certificate (`BorrowingBaseCertificate`)

| Code | Label | Type | Kind | Formula |
|---|---|---|---|---|
| `SEC_AR` | Accounts Receivable Collateral | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`AR_GROSS` | Gross Accounts Receivable | LineItem | editable |  |
| &nbsp;&nbsp;&nbsp;&nbsp;`AR_INEL_90` | 90 Days Past Due | LineItem | editable |  |
| &nbsp;&nbsp;&nbsp;&nbsp;`AR_INEL_CONC` | Ineligibles: Customer Concentration | LineItem | editable |  |
| &nbsp;&nbsp;&nbsp;&nbsp;`AR_INEL_FOR` | Ineligibles: Foreign / Cross-border | LineItem | editable |  |
| &nbsp;&nbsp;&nbsp;&nbsp;`AR_INEL_OTH` | Ineligibles: Contra / Intercompany / Other | LineItem | editable |  |
| &nbsp;&nbsp;`AR_TOT_INEL` | Total Ineligible AR | Subtotal | _calculated_ | `AR_INEL_90 + AR_INEL_CONC + AR_INEL_FOR + AR_INEL_OTH` |
| &nbsp;&nbsp;`AR_ELIG` | Net Eligible Accounts Receivable | Subtotal | _calculated_ | `AR_GROSS - AR_TOT_INEL` |
| &nbsp;&nbsp;`AR_ADV_RATE` | AR Advance Rate (%) | LineItem | editable |  |
| &nbsp;&nbsp;`AR_AVAIL` | AR Borrowing Base Availability | Subtotal | _calculated_ | `AR_ELIG * AR_ADV_RATE` |
| `SEC_INV` | Inventory Collateral | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`INV_RAW` | Raw Materials Inventory | LineItem | editable |  |
| &nbsp;&nbsp;`INV_WIP` | Work-in-Progress (Ineligible) | LineItem | editable |  |
| &nbsp;&nbsp;`INV_FG` | Finished Goods Inventory | LineItem | editable |  |
| &nbsp;&nbsp;`INV_ELIG` | Net Eligible Inventory | Subtotal | _calculated_ | `INV_RAW + INV_FG` |
| &nbsp;&nbsp;`INV_ADV_RATE` | Inventory Advance Rate (%) | LineItem | editable |  |
| &nbsp;&nbsp;`INV_CAP` | Inventory Availability Sub-Limit | LineItem | editable |  |
| &nbsp;&nbsp;`INV_AVAIL` | Inventory Availability | Subtotal | _calculated_ | `MIN(INV_ELIG * INV_ADV_RATE, INV_CAP)` |
| `SEC_SUMMARY` | Borrowing Base & Facility Reconciliation | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`GROSS_AVAIL` | Total Gross Borrowing Base | Subtotal | _calculated_ | `AR_AVAIL + INV_AVAIL` |
| &nbsp;&nbsp;`FACILITY_LIMIT` | Committed Facility Line Limit | LineItem | editable |  |
| &nbsp;&nbsp;`MAX_AVAIL` | Maximum Allowable Availability | Subtotal | _calculated_ | `MIN(GROSS_AVAIL, FACILITY_LIMIT)` |
| &nbsp;&nbsp;`REVOLVER_DRAW` | Less: Current Revolver Principal Drawn | LineItem | editable |  |
| &nbsp;&nbsp;`LC_LETTERS` | Less: Outstanding Letters of Credit (LCs) | LineItem | editable |  |
| &nbsp;&nbsp;`AVAIL_RESERVES` | Less: Bank Reserves / Dilution Reserves | LineItem | editable |  |
| &nbsp;&nbsp;`TOTAL_OBLIG` | Total Facility Obligations | Subtotal | _calculated_ | `REVOLVER_DRAW + LC_LETTERS + AVAIL_RESERVES` |
| `NET_AVAIL` | Net Excess Availability / (Deficit) | Total | _calculated_ | `MAX_AVAIL - TOTAL_OBLIG` |

### ABL NOLV Waterfall (`ABL_NOLV_Waterfall`)

| Code | Label | Type | Kind | Formula |
|---|---|---|---|---|
| `SEC_INV_SOURCE` | Inventory Sources | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`INV_RAW` | Raw Materials Inventory | LineItem | editable |  |
| &nbsp;&nbsp;`INV_WIP` | Work-in-Progress (Ineligible) | LineItem | editable |  |
| &nbsp;&nbsp;`INV_FG` | Finished Goods Inventory | LineItem | editable |  |
| `SEC_LIQ_RATES` | Liquidation Value Rates (%) | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`OLV_RAW_PCT` | Raw Materials OLV Rate (%) | LineItem | editable |  |
| &nbsp;&nbsp;`OLV_WIP_PCT` | WIP OLV Rate (%) | LineItem | editable |  |
| &nbsp;&nbsp;`OLV_FG_PCT` | Finished Goods OLV Rate (%) | LineItem | editable |  |
| &nbsp;&nbsp;`NOLV_RAW_PCT` | Raw Materials NOLV Rate (%) | LineItem | editable |  |
| &nbsp;&nbsp;`NOLV_WIP_PCT` | WIP NOLV Rate (%) | LineItem | editable |  |
| &nbsp;&nbsp;`NOLV_FG_PCT` | Finished Goods NOLV Rate (%) | LineItem | editable |  |
| `SEC_GROSS_LIQ` | Gross Liquidation Value | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`GROSS_RAW_LIQ` | Raw Materials Gross Liquidation Value | Subtotal | _calculated_ | `INV_RAW * OLV_RAW_PCT` |
| &nbsp;&nbsp;`GROSS_WIP_LIQ` | WIP Gross Liquidation Value | Subtotal | _calculated_ | `INV_WIP * OLV_WIP_PCT` |
| &nbsp;&nbsp;`GROSS_FG_LIQ` | Finished Goods Gross Liquidation Value | Subtotal | _calculated_ | `INV_FG * OLV_FG_PCT` |
| `TOTAL_GROSS_LIQ` | Total Gross Liquidation Proceeds | Subtotal | _calculated_ | `GROSS_RAW_LIQ + GROSS_WIP_LIQ + GROSS_FG_LIQ` |
| `SEC_FEES_DEDUCTS` | Less: Fees, Carve-outs & Administrative Expenses | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`AUCTIONEER_FEE_PCT` | Auctioneer Commission Rate (%) | LineItem | editable |  |
| &nbsp;&nbsp;`AUCTIONEER_FEE_AMT` | Auctioneer Commission Amount | Subtotal | _calculated_ | `TOTAL_GROSS_LIQ * AUCTIONEER_FEE_PCT` |
| &nbsp;&nbsp;`CARVEOUT_AMOUNT` | Carve-outs / Liens (Landlord, Mechanics, etc.) | LineItem | editable |  |
| &nbsp;&nbsp;`ADMIN_EXPENSES` | Administrative & Wind-down Expenses | LineItem | editable |  |
| &nbsp;&nbsp;`TOTAL_DEDUCTIONS` | Total Deductions | Subtotal | _calculated_ | `AUCTIONEER_FEE_AMT + CARVEOUT_AMOUNT + ADMIN_EXPENSES` |
| `SEC_NET_COLLATERAL` | Net Collateral Recovery by Category | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`NET_RAW_RECOVERY` | Raw Materials Net Recovery Value | Subtotal | _calculated_ | `INV_RAW * NOLV_RAW_PCT` |
| &nbsp;&nbsp;`NET_WIP_RECOVERY` | WIP Net Recovery Value | Subtotal | _calculated_ | `INV_WIP * NOLV_WIP_PCT` |
| &nbsp;&nbsp;`NET_FG_RECOVERY` | Finished Goods Net Recovery Value | Subtotal | _calculated_ | `INV_FG * NOLV_FG_PCT` |
| `TOTAL_NET_LIQ` | Total Net Liquidation Value (Before Deductions) | Subtotal | _calculated_ | `NET_RAW_RECOVERY + NET_WIP_RECOVERY + NET_FG_RECOVERY` |
| `SEC_FINAL_RECOVERY` | Final Recovery Summary | SectionHeader | *(section header)* |  |
| `NET_COLLATERAL_RECOVERY` | Net Collateral Recovery Amount | Total | _calculated_ | `TOTAL_NET_LIQ - TOTAL_DEDUCTIONS` |

---

## CRE_NOI

**Subject:** Location  
**Statement types shown:** `CRE_NOI_Statement`, `KeyRatios`

Rent-roll/NOI underwriting for a stabilized property. Gross Potential Rent (`REV_GPR`) is itemized tenant-by-tenant via `Financial_Detail_Item__c`. The 4 CRE-specific Key Ratios need `BS.LT_DEBT`/`BS.FIXED_ASSETS` values written against the same period even though no Balance Sheet grid renders for a Location subject (cross-statement references don't care whether a grid is shown, only whether a value exists for that code+period).

### CRE NOI Statement (`CRE_NOI_Statement`)

| Code | Label | Type | Kind | Formula |
|---|---|---|---|---|
| `SEC_REV` | Operating Revenues | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`REV_GPR` | Gross Potential Rent (GPR) | LineItem | **detail-aggregated** |  |
| &nbsp;&nbsp;`REV_REIMB` | Tenant Expense Reimbursements (NNN) | LineItem | editable |  |
| &nbsp;&nbsp;`REV_OTHER` | Other Income (Parking, Storage) | LineItem | editable |  |
| &nbsp;&nbsp;`REV_GROSS` | Total Potential Gross Income | Subtotal | _calculated_ | `REV_GPR + REV_REIMB + REV_OTHER` |
| &nbsp;&nbsp;`VAC_CREDIT` | Less: Vacancy & Credit Loss | LineItem | editable |  |
| &nbsp;&nbsp;`CONCESS` | Less: Concessions & Free Rent | LineItem | editable |  |
| `EGI` | Effective Gross Income (EGI) | Subtotal | _calculated_ | `REV_GROSS - VAC_CREDIT - CONCESS` |
| `SEC_OPEX` | Operating Expenses | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`EXP_TAX` | Real Estate Taxes | LineItem | editable |  |
| &nbsp;&nbsp;`EXP_INS` | Property Insurance | LineItem | editable |  |
| &nbsp;&nbsp;`EXP_UTIL` | Utilities (Electric, Water, Gas) | LineItem | editable |  |
| &nbsp;&nbsp;`EXP_MAINT` | Repairs, Maintenance & Janitorial | LineItem | editable |  |
| &nbsp;&nbsp;`EXP_MGMT` | Property Management Fees | LineItem | editable |  |
| &nbsp;&nbsp;`EXP_GA` | General & Administrative | LineItem | editable |  |
| &nbsp;&nbsp;`TOTAL_OPEX` | Total Operating Expenses | Subtotal | _calculated_ | `EXP_TAX + EXP_INS + EXP_UTIL + EXP_MAINT + EXP_MGMT + EXP_GA` |
| `NOI` | Net Operating Income (NOI) | Total | _calculated_ | `EGI - TOTAL_OPEX` |
| `SEC_CAP` | Capital Costs & Reserves | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`CAP_REPLACE` | Replacement Reserves | LineItem | editable |  |
| &nbsp;&nbsp;`CAP_TI` | Tenant Improvements (TI) | LineItem | editable |  |
| &nbsp;&nbsp;`CAP_LC` | Leasing Commissions (LC) | LineItem | editable |  |
| &nbsp;&nbsp;`CAP_EX` | Capital Additions & Replacements | LineItem | editable |  |
| &nbsp;&nbsp;`TOTAL_CAP` | Total Capital Costs | Subtotal | _calculated_ | `CAP_REPLACE + CAP_TI + CAP_LC + CAP_EX` |
| `NCF` | Net Cash Flow (NCF / Below-the-line) | Total | _calculated_ | `NOI - TOTAL_CAP` |

### Key Ratios (`KeyRatios`)

| Code | Label | Type | Kind | Formula |
|---|---|---|---|---|
| `DSCR` | Debt Service Coverage Ratio | LineItem | _calculated_ | `IS.NET_INCOME + IS.DandA / BS.LT_DEBT` |
| `CURRENT_RATIO` | Current Ratio | LineItem | _calculated_ | `BS.CASH + BS.AR + BS.INVENTORY / BS.AP` |
| `DEBT_TO_EQUITY` | Debt-to-Equity | LineItem | _calculated_ | `BS.TOTAL_LIABILITIES / BS.EQUITY` |
| `CRE_DSCR` | CRE Debt Service Coverage Ratio | LineItem | _calculated_ | `CRENOI.NOI / BS.LT_DEBT` |
| `DEBT_YIELD` | Debt Yield % | LineItem | _calculated_ | `CRENOI.NOI / BS.LT_DEBT` |
| `CAP_RATE` | Capitalization Rate % | LineItem | _calculated_ | `CRENOI.NOI / BS.FIXED_ASSETS` |
| `OER` | Operating Expense Ratio | LineItem | _calculated_ | `CRENOI.TOTAL_OPEX / CRENOI.EGI` |

**Ratios surfaced for this use case:** `CRE_DSCR`, `DEBT_YIELD`, `CAP_RATE`, `OER` (every other `KeyRatios` code renders but is irrelevant/blank for this subject type, since its formula references codes this use case never populates).

---

## CRE_Construction_Drawdown

**Subject:** Location  
**Statement types shown:** `CRE_Construction_Drawdown`

Construction-loan drawdown tracking with a period-over-period cumulative-draw roll-forward (`CUMUL_DRAW` chains off the prior period via `PREV_PERIOD()`). Key Ratios excluded — no NOI exists yet mid-construction.

### CRE Construction Drawdown (`CRE_Construction_Drawdown`)

| Code | Label | Type | Kind | Formula |
|---|---|---|---|---|
| `SEC_HARD` | Hard Costs (Construction) | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`HC_SITE` | 02 - Existing Conditions & Site Work | LineItem | editable |  |
| &nbsp;&nbsp;`HC_CONC` | 03 - Concrete & Foundations | LineItem | editable |  |
| &nbsp;&nbsp;`HC_MASON` | 04 - Masonry & Structural Steel | LineItem | editable |  |
| &nbsp;&nbsp;`HC_MEP` | 21-26 - MEP (Mechanical, Electrical, Plumbing) | LineItem | editable |  |
| &nbsp;&nbsp;`HC_FIN` | 09 - Interior Finishes | LineItem | editable |  |
| &nbsp;&nbsp;`HC_TOTAL` | Total Hard Costs | Subtotal | _calculated_ | `HC_SITE + HC_CONC + HC_MASON + HC_MEP + HC_FIN` |
| `SEC_SOFT` | Soft Costs & Professional Fees | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`SC_ARCH` | Architectural & Engineering | LineItem | editable |  |
| &nbsp;&nbsp;`SC_PERMIT` | Permits, Licenses & Impact Fees | LineItem | editable |  |
| &nbsp;&nbsp;`SC_LEGAL` | Legal, Title & Insurance | LineItem | editable |  |
| &nbsp;&nbsp;`SC_DEV` | Developer Management Fee | LineItem | editable |  |
| &nbsp;&nbsp;`SC_TOTAL` | Total Soft Costs | Subtotal | _calculated_ | `SC_ARCH + SC_PERMIT + SC_LEGAL + SC_DEV` |
| `SEC_CONT` | Contingency & Financing Reserves | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`RES_HARD` | Hard Cost Contingency | LineItem | editable |  |
| &nbsp;&nbsp;`RES_SOFT` | Soft Cost Contingency | LineItem | editable |  |
| &nbsp;&nbsp;`RES_INT` | Interest Reserve | LineItem | editable |  |
| &nbsp;&nbsp;`RES_TOTAL` | Total Contingency & Reserves | Subtotal | _calculated_ | `RES_HARD + RES_SOFT + RES_INT` |
| `SEC_TOTALS` | Drawdown Reconciliation | SectionHeader | *(section header)* |  |
| &nbsp;&nbsp;`TOTAL_COST` | Gross Project Costs Incurred | Subtotal | _calculated_ | `HC_TOTAL + SC_TOTAL + RES_TOTAL` |
| &nbsp;&nbsp;`RETAIN_RATE` | Retainage Withholding Rate (%) | LineItem | editable |  |
| &nbsp;&nbsp;`RETAIN_HOLD` | Retainage Amount Withheld | Subtotal | _calculated_ | `TOTAL_COST * RETAIN_RATE` |
| `NET_DRAW` | Net Approved Draw Request | Total | _calculated_ | `TOTAL_COST - RETAIN_HOLD` |
| `CUMUL_DRAW` | Cumulative Disbursements to Date | Total | _calculated_ | `PREV_PERIOD(CUMUL_DRAW) + NET_DRAW` |

---

## A note on "Scenario"

This document organizes fields by **use case** (`Statement_Category__c`: Business / Guarantor / Leveraged_Buyout / Asset_Based_Lending / CRE_NOI / CRE_Construction_Drawdown) — the 6 categories above. Don't confuse this with **Scenario** (`Financial_Period__c.Scenario__c`: Base / Downside / Stress / Upside), a per-period field that lets one spread hold several independent sets of periods (e.g. a Downside case with lower revenue) — every use case above supports all 4 scenario values identically; the scenario field has no effect on which fields/statement types apply.
