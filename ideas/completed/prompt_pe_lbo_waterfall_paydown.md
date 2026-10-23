## <!-- FILE: prompt_pe_lbo_waterfall_paydown.md -->

Target Model: claude Haiku
Prompt Type: Feature Specification & Implementation Guide
Feature: Private Equity / M&A LBO Waterfall & Debt Paydown Model

---

# Feature Implementation: PE / M&A LBO Waterfall & Debt Paydown Model

## 1. Context & Objective

Private Equity sponsors, M&A lenders, and credit underwriters model leveraged buyouts (LBOs) by projecting cash flows, applying debt sweeps to senior and subordinated debt tranches, and computing investment returns (MOIC, Equity IRR).
Implement an LBO Waterfall & Debt Paydown model in the workbench. This feature requires three dynamically linked statement grids within a single spread:

1. **Operating Cash Flow Grid** (Free Cash Flow generation)
2. **Debt Schedule & Paydown Waterfall Grid** (Multi-tranche debt paydown & interest)
3. **Exit Valuation & Returns Grid** (Enterprise Value, Net Debt, MOIC, IRR)

All entities must use standard Salesforce objects: `Opportunity` (Deal/Transaction), `Account` (Target/Operating Company), and standard contact/financial relationships.

---

## 2. Salesforce Schema & Data Model Updates

### A. Business Records

1. **`Financial_Spread__c`**:
   - Links to `Account__c` (Target Company) and `Related_Opportunity__c` (Buyout Deal).
   - Set `Statement_Category__c` = `"Leveraged_Buyout"`.

2. **`Spread_Subject_Mapping__mdt`**:
   - When category is `"Leveraged_Buyout"`, map three active statement templates:
     1. `LBO_Cash_Flow`
     2. `LBO_Debt_Schedule`
     3. `LBO_Returns_Waterfall`

### B. Custom Metadata Types (`Financial_Line_Item__mdt`)

#### Statement 1: `LBO_Cash_Flow`

- `REV`: Total Revenue
- `EBITDA`: Adjusted EBITDA (Operating performance)
- `LESS_CAPEX`: Less: Capital Expenditures
- `LESS_NWC`: Less: Net Working Capital Investment
- `LESS_TAXES`: Less: Cash Taxes Paid
- `FCF_UNLEVERED`: **Free Cash Flow Available for Debt Service (FCFADS)** = `EBITDA - LESS_CAPEX - LESS_NWC - LESS_TAXES`

#### Statement 2: `LBO_Debt_Schedule`

- Multi-tranche tracking:
  - **Revolving Credit Facility**: Beginning, Draw/(Paydown), Ending Balance, Interest.
  - **Senior Term Loan A (TLA)**: Beginning, Mandatory Amortization (e.g., 5% per annum), Excess Cash Sweep Paydown, Ending Balance, Interest.
  - **Term Loan B (TLB)**: Beginning, Mandatory Amortization (e.g., 1% per annum), Cash Sweep Paydown, Ending Balance, Interest.
  - **Subordinated / Mezzanine Notes**: Beginning, PIK (Payment-in-Kind) Interest, Cash Paydown, Ending Balance.
- Key formulas:
  - `TOTAL_MANDATORY_AMORT` = Sum of contractual amortization across tranches.
  - `FCF_POST_MANDATORY` = `LBO_Cash_Flow.FCF_UNLEVERED - TOTAL_MANDATORY_AMORT - TOTAL_CASH_INTEREST`
  - `CASH_SWEEP_AVAILABLE` = `MAX(0, FCF_POST_MANDATORY * SWEEP_PERCENTAGE)` (typically 50% to 100%).
  - Paydown waterfall priority: 1) Revolver $\rightarrow$ 2) Term Loan A $\rightarrow$ 3) Term Loan B.

#### Statement 3: `LBO_Returns_Waterfall`

- `EXIT_EBITDA`: Final Period EBITDA
- `EXIT_MULTIPLE`: Assumed EV/EBITDA Exit Multiple (e.g., 10.5x)
- `ENTERPRISE_VAL`: **Exit Enterprise Value** = `EXIT_EBITDA * EXIT_MULTIPLE`
- `LESS_TOTAL_DEBT`: Less: Ending Total Debt from `LBO_Debt_Schedule`
- `PLUS_CASH`: Plus: Balance Sheet Cash
- `ENDING_EQUITY`: **Ending Sponsor Equity Value** = `ENTERPRISE_VAL - LESS_TOTAL_DEBT + PLUS_CASH`
- `ENTRY_EQUITY`: Sponsor Initial Equity Injected (Period 0)
- `MOIC`: **Multiple on Invested Capital** = `ENDING_EQUITY / ENTRY_EQUITY`
- `SPONSOR_IRR`: **Internal Rate of Return %** = $(\text{MOIC})^{\frac{1}{N}} - 1$

---

## 3. Multi-Grid Synchronization Architecture

1. **Cross-Grid Live Reactive Formulas**:
   - The reactive calculation engine must resolve formula dependencies across statement grids:
     - `LBO_Debt_Schedule` depends on `LBO_Cash_Flow.FCF_UNLEVERED`.
     - `LBO_Returns_Waterfall` depends on `LBO_Cash_Flow.EBITDA` and `LBO_Debt_Schedule.TOTAL_ENDING_DEBT`.
   - Update `crossStatementFormulaEvaluator.ts` to trigger a recompute pass for dependent statement grids whenever an upstream grid cell changes in `draftStore`.

2. **Circular Reference Management (Interest / Cash Flow Loop)**:
   - Free cash flow depends on interest expense, but interest expense depends on ending debt balances after cash sweep paydowns.
   - Implement an iterative calculation loop (maximum 5 iterations) or use beginning-period debt balance for interest calculation:
     $$\text{Interest Expense}_t = \text{Beginning Debt}_t \times \text{Interest Rate}$$

---

## 4. Instructions for LLM Implementation

1. **Frontend Grid Orchestration**:
   - In `/workbench/financial-spreads/:spreadId`, render the three statement grids stacked vertically when category is `"Leveraged_Buyout"`.
   - Provide a collapsed/expanded view for each statement block.

2. **Formula Evaluator Extension**:
   - Enable cross-grid syntax: `[StatementCode].[LineItemCode]` (e.g., `LBO_Cash_Flow.FCF_UNLEVERED - LBO_Debt_Schedule.TOTAL_INTEREST`).
   - Implement IRR function: `IRR(cash_flow_range)` or closed-form compound growth calculation based on period dates.

3. **Validation & Visual Cues**:
   - Highlight leverage metric cells (`Total Debt / EBITDA`):
     - Green: $< 4.0\text{x}$
     - Yellow: $4.0\text{x} - 6.0\text{x}$
     - Red: $> 6.0\text{x}$
