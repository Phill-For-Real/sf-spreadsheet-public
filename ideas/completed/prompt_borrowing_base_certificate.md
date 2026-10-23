## <!-- FILE: prompt_borrowing_base_certificate.md -->

Target Model: claude Haiku
Prompt Type: Feature Specification & Implementation Guide
Feature: Borrowing Base Certificate (BBC) & Asset-Based Lending (ABL) Monitoring

---

# Feature Implementation: Borrowing Base Certificate (BBC) & ABL Monitoring

## 1. Context & Objective

Credit underwriters and Asset-Based Lending (ABL) portfolio managers require real-time monitoring of collateral availability against outstanding revolving credit facilities.
Implement a Borrowing Base Certificate (BBC) template in the financial spreading workbench. This workflow enables users to calculate Gross Availability, Ineligible Collateral deductions, Net Eligible Collateral, Advance Rates, Facility Borrowing Base caps, and Net Excess Availability / Overadvances across weekly, monthly, or quarterly periods.

All collateral tracking must strictly utilize Salesforce standard objects:

- `Account` (Borrower entity)
- `Opportunity` (Credit Facility / Loan Agreement)
- `Asset` (Collateralized assets, equipment, inventory, and accounts receivable pools)

---

## 2. Salesforce Schema & Data Model Updates

### A. Business Record Extensions

1. **`Financial_Spread__c`**:
   - Add standard lookup support for `Asset__c` (Lookup to standard `Asset`, optional for asset-specific spreads).
   - Ensure `Related_Opportunity__c` (standard `Opportunity`) links the spread directly to the credit facility.
   - Update `Statement_Category__c` picklist to include `"Asset_Based_Lending"`.
   - Update validation rules to allow either `Account__c`, `Contact__c`, `Asset__c`, or `Location__c` as the subject reference.

2. **Standard Object Alignment (`Asset`)**:
   - Pledged collateral categories are categorized using standard `Asset` records linked to the borrower (`Asset.AccountId`).
   - Use standard fields on `Asset`:
     - `Asset.Name` (Collateral description, e.g., "Accounts Receivable Ledger", "Raw Materials Inventory")
     - `Asset.Status` ("Pledged", "Eligible", "Ineligible")
     - `Asset.Price` / `Asset.Quantity`
     - Custom field on `Asset` if needed: `Collateral_Type__c` (Picklist: `Accounts_Receivable`, `Inventory_Raw`, `Inventory_Finished`, `Equipment`, `M&E`).

### B. Custom Metadata Types (CMT)

1. **`Spread_Subject_Mapping__mdt`**:
   - Add mapping:
     - `Subject_Object_Type__c` = `"Account"`
     - `Statement_Type__c` = `"Borrowing_Base_Certificate"`
     - `Display_Order__c` = `3`
     - `Condition__c` = `Has_ABL_Facility` (optional flag or applied when spread category is ABL)

2. **`Financial_Line_Item__mdt` (`Borrowing_Base_Certificate`)**:
   Configure the following line items, sort orders, types, and formula rules:

| Code             | Label                                        | Row Type      | Indent | Calculated | Formula / Rule                                          |
| :--------------- | :------------------------------------------- | :------------ | :----- | :--------- | :------------------------------------------------------ |
| `SEC_AR`         | **Accounts Receivable Collateral**           | SectionHeader | 0      | false      |                                                         |
| `AR_GROSS`       | Gross Accounts Receivable                    | LineItem      | 1      | false      | User input                                              |
| `AR_INEL_90`     | Ineligibles: >90 Days Past Due               | LineItem      | 2      | false      | User input                                              |
| `AR_INEL_CONC`   | Ineligibles: Customer Concentration          | LineItem      | 2      | false      | User input                                              |
| `AR_INEL_FOR`    | Ineligibles: Foreign / Cross-border          | LineItem      | 2      | false      | User input                                              |
| `AR_INEL_OTH`    | Ineligibles: Contra / Intercompany / Other   | LineItem      | 2      | false      | User input                                              |
| `AR_TOT_INEL`    | Total Ineligible AR                          | Subtotal      | 1      | true       | `AR_INEL_90 + AR_INEL_CONC + AR_INEL_FOR + AR_INEL_OTH` |
| `AR_ELIG`        | Net Eligible Accounts Receivable             | Subtotal      | 1      | true       | `AR_GROSS - AR_TOT_INEL`                                |
| `AR_ADV_RATE`    | AR Advance Rate (%)                          | LineItem      | 1      | false      | Decimal (e.g., 0.85)                                    |
| `AR_AVAIL`       | **AR Borrowing Base Availability**           | Subtotal      | 1      | true       | `AR_ELIG * AR_ADV_RATE`                                 |
| `SEC_INV`        | **Inventory Collateral**                     | SectionHeader | 0      | false      |                                                         |
| `INV_RAW`        | Raw Materials Inventory                      | LineItem      | 1      | false      | User input                                              |
| `INV_WIP`        | Work-in-Progress (Ineligible)                | LineItem      | 1      | false      | User input                                              |
| `INV_FG`         | Finished Goods Inventory                     | LineItem      | 1      | false      | User input                                              |
| `INV_ELIG`       | Net Eligible Inventory                       | Subtotal      | 1      | true       | `INV_RAW + INV_FG`                                      |
| `INV_ADV_RATE`   | Inventory Advance Rate (%)                   | LineItem      | 1      | false      | Decimal (e.g., 0.50)                                    |
| `INV_CAP`        | Inventory Availability Sub-Limit             | LineItem      | 1      | false      | Dollar sub-limit cap                                    |
| `INV_AVAIL`      | **Inventory Availability**                   | Subtotal      | 1      | true       | `MIN(INV_ELIG * INV_ADV_RATE, INV_CAP)`                 |
| `SEC_SUMMARY`    | **Borrowing Base & Facility Reconciliation** | SectionHeader | 0      | false      |                                                         |
| `GROSS_AVAIL`    | Total Gross Borrowing Base                   | Subtotal      | 1      | true       | `AR_AVAIL + INV_AVAIL`                                  |
| `FACILITY_LIMIT` | Committed Facility Line Limit                | LineItem      | 1      | false      | Pulled from Opportunity or user input                   |
| `MAX_AVAIL`      | Maximum Allowable Availability               | Subtotal      | 1      | true       | `MIN(GROSS_AVAIL, FACILITY_LIMIT)`                      |
| `REVOLVER_DRAW`  | Less: Current Revolver Principal Drawn       | LineItem      | 1      | false      | User input                                              |
| `LC_LETTERS`     | Less: Outstanding Letters of Credit (LCs)    | LineItem      | 1      | false      | User input                                              |
| `AVAIL_RESERVES` | Less: Bank Reserves / Dilution Reserves      | LineItem      | 1      | false      | User input                                              |
| `TOTAL_OBLIG`    | Total Facility Obligations                   | Subtotal      | 1      | true       | `REVOLVER_DRAW + LC_LETTERS + AVAIL_RESERVES`           |
| `NET_AVAIL`      | **Net Excess Availability / (Deficit)**      | Total         | 0      | true       | `MAX_AVAIL - TOTAL_OBLIG`                               |

---

## 3. Calculation & Business Rule Specifications

1. **Formula Engine Extensions**:
   - Ensure the formula evaluator supports `MIN(expr1, expr2)` expressions (e.g., for `INV_AVAIL` and `MAX_AVAIL`).
   - If `MIN()` is not present in the custom tokenizer, update `formulaEvaluator.ts` to tokenize and evaluate `MIN(a, b)` and `MAX(a, b)`.

2. **Automated Warning / Covenant Breaches**:
   - When `NET_AVAIL < 0`, flag the cell with an overadvance warning class: `cell-danger-overadvance`.
   - In the Key Ratios section, auto-calculate:
     - `Coverage Ratio` = `GROSS_AVAIL / TOTAL_OBLIG`
     - `Collateral Dilution %` = `AR_TOT_INEL / AR_GROSS`

3. **Period Frequencies**:
   - ABL monitoring requires frequent cycles (Weekly, Monthly). Ensure `Financial_Period__c.Period_Type__c` supports `"Weekly"`, `"Monthly"`, and `"Interim"`.
   - Sequence ordering must display periods chronologically from left to right.

---

## 4. Instructions for LLM Implementation

1. **Apex & CMT Setup**:
   - Update `FinancialLineItemRestService` to serve `Borrowing_Base_Certificate` metadata.
   - Register the `SubjectRef` mapping for standard `Asset` and `Account` records associated with `Opportunity` credit lines.

2. **Formula Evaluator Updates (`formulaEvaluator.ts`)**:
   - Add syntax support for functions with multiple arguments: `MIN(arg1, arg2)` and `MAX(arg1, arg2)`.
   - Ensure dependency sorting handles functions where line item codes appear within argument lists.

3. **AG Grid UI Layer**:
   - Add conditional styling in `cellStyle` or `cellClassRules`:
     - Highlight `NET_AVAIL` in bold green when $\ge 0$, and bold red with a warning icon when $< 0$.
     - Style rate cells (`AR_ADV_RATE`, `INV_ADV_RATE`) as percentages (`85.0%`) while evaluating them mathematically as decimals (`0.85`).

4. **Integration with Standard Objects**:
   - When opening a spread linked to an `Opportunity`, verify if standard `Asset` records exist under the associated `AccountId`. If so, offer an "Import Collateral Defaults" button to pull asset balances into period 0.
