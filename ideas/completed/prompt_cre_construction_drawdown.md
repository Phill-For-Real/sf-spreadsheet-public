## <!-- FILE: prompt_cre_construction_drawdown.md -->

Target Model: claude Haiku
Prompt Type: Feature Specification & Implementation Guide
Feature: Commercial Real Estate (CRE) Construction Loan Drawdown Schedule

---

# Feature Implementation: CRE Construction Loan Drawdown Schedule

## 1. Context & Objective

Construction loan administration requires tracking project budget lines (Hard Costs, Soft Costs, Contingency, Retainage) across multiple draw periods (Draw #1, Draw #2, etc.) against a property site.
Build a Construction Loan Drawdown workbench within the financial spreading tool. The grid must support CSI MasterFormat divisions, retainage holdbacks (e.g., 10% withheld from contractor payments), change orders, and automatic monitoring of Loan-to-Cost (LTC) and contingency burn rates.

All real estate properties must strictly utilize the Salesforce standard `Location` object. Associated parties (General Contractors, Borrowers) must be linked using `Account`, `Contact`, or standard `AssociatedLocation`.

---

## 2. Salesforce Schema & Data Model Updates

### A. Business Records

1. **`Financial_Spread__c`**:
   - Create standard lookup `Location__c` (Lookup to standard `Location`).
   - Link `Related_Opportunity__c` to standard `Opportunity` (representing the CRE Construction Loan).
   - Add `"Construction_Drawdown"` to `Statement_Category__c`.
   - Update validation rules to enforce that a Construction Drawdown spread links to a `Location__c` and an `Account__c` or `Opportunity__c`.

2. **Standard Object Alignment (`Location` & `AssociatedLocation`)**:
   - `Location`: Represents the construction project site (e.g., "742 Evergreen Terrace Development").
   - `AssociatedLocation`: Links contractor accounts (`Account` with role `"General Contractor"`) or inspector contacts (`Contact`) to the `Location`.

3. **`Financial_Period__c`**:
   - Represents draw request events:
     - `Label__c`: "Closing / Draw #1", "Draw #2", "Draw #3", etc.
     - `Period_Type__c`: `"Draw_Request"`, `"Final_Retainage"`.
     - `End_Date__c`: Inspection / Draw approval date.

### B. Custom Metadata Types (CMT)

1. **`Spread_Subject_Mapping__mdt`**:
   - Map `Subject_Object_Type__c` = `"Location"` $\rightarrow$ `Statement_Type__c` = `"CRE_Construction_Drawdown"`.

2. **`Financial_Line_Item__mdt` (`CRE_Construction_Drawdown`)**:

| Code          | Label                                          | Row Type      | Indent | Calculated | Formula / Rule                                   |
| :------------ | :--------------------------------------------- | :------------ | :----- | :--------- | :----------------------------------------------- |
| `SEC_HARD`    | **Hard Costs (Construction)**                  | SectionHeader | 0      | false      |                                                  |
| `HC_SITE`     | 02 - Existing Conditions & Site Work           | LineItem      | 1      | false      | User input                                       |
| `HC_CONC`     | 03 - Concrete & Foundations                    | LineItem      | 1      | false      | User input                                       |
| `HC_MASON`    | 04 - Masonry & Structural Steel                | LineItem      | 1      | false      | User input                                       |
| `HC_MEP`      | 21-26 - MEP (Mechanical, Electrical, Plumbing) | LineItem      | 1      | false      | User input                                       |
| `HC_FIN`      | 09 - Interior Finishes                         | LineItem      | 1      | false      | User input                                       |
| `HC_TOTAL`    | Total Hard Costs                               | Subtotal      | 1      | true       | `HC_SITE + HC_CONC + HC_MASON + HC_MEP + HC_FIN` |
| `SEC_SOFT`    | **Soft Costs & Professional Fees**             | SectionHeader | 0      | false      |                                                  |
| `SC_ARCH`     | Architectural & Engineering                    | LineItem      | 1      | false      | User input                                       |
| `SC_PERMIT`   | Permits, Licenses & Impact Fees                | LineItem      | 1      | false      | User input                                       |
| `SC_LEGAL`    | Legal, Title & Insurance                       | LineItem      | 1      | false      | User input                                       |
| `SC_DEV`      | Developer Management Fee                       | LineItem      | 1      | false      | User input                                       |
| `SC_TOTAL`    | Total Soft Costs                               | Subtotal      | 1      | true       | `SC_ARCH + SC_PERMIT + SC_LEGAL + SC_DEV`        |
| `SEC_CONT`    | **Contingency & Financing Reserves**           | SectionHeader | 0      | false      |                                                  |
| `RES_HARD`    | Hard Cost Contingency                          | LineItem      | 1      | false      | User input                                       |
| `RES_SOFT`    | Soft Cost Contingency                          | LineItem      | 1      | false      | User input                                       |
| `RES_INT`     | Interest Reserve                               | LineItem      | 1      | false      | User input                                       |
| `RES_TOTAL`   | Total Contingency & Reserves                   | Subtotal      | 1      | true       | `RES_HARD + RES_SOFT + RES_INT`                  |
| `SEC_TOTALS`  | **Drawdown Reconciliation**                    | SectionHeader | 0      | false      |                                                  |
| `TOTAL_COST`  | Gross Project Costs Incurred                   | Subtotal      | 1      | true       | `HC_TOTAL + SC_TOTAL + RES_TOTAL`                |
| `RETAIN_RATE` | Retainage Withholding Rate (%)                 | LineItem      | 1      | false      | Decimal (e.g., 0.10 for 10%)                     |
| `RETAIN_HOLD` | Retainage Amount Withheld                      | Subtotal      | 1      | true       | `HC_TOTAL * RETAIN_RATE`                         |
| `NET_DRAW`    | **Net Approved Draw Request**                  | Total         | 0      | true       | `TOTAL_COST - RETAIN_HOLD`                       |
| `CUMUL_DRAW`  | Cumulative Disbursements to Date               | Total         | 0      | true       | Cumulative formula across periods                |

---

## 3. UI/UX & Calculation Workflow

1. **Cumulative Roll-Forward Across Periods**:
   - Unlike standard static statements, Drawdown analysis requires period-to-period accumulation.
   - Extend the calculation coordinator to support cross-period rolling values:
     $$\text{CUMUL\_DRAW}_t = \text{CUMUL\_DRAW}_{t-1} + \text{NET\_DRAW}_t$$
   - Read-only summary cards at the top of the grid must display:
     - Original Loan Facility Limit
     - Cumulative Draws Approved
     - Total Retainage in Escrow
     - Remaining Undrawn Commitment

2. **Standard Object Lookup Resolution (`SubjectRef`)**:
   - Update `SubjectRef.ts` to resolve `Location`:
     ```typescript
     if (spread.Location__c) {
       return {
         subjectType: "Location",
         subjectId: spread.Location__c,
         name: spread.Location__r.Name,
         subtitle: `${spread.Location__r.LocationType} • ${spread.Location__r.VisitorAddress?.City || ""}`,
       };
     }
     ```

---

## 4. Instructions for LLM Implementation

1. **Schema & Backend**:
   - Add `Location__c` lookup field to `Financial_Spread__c`.
   - Update `FinancialLineItemRestService` to serve the `CRE_Construction_Drawdown` statement template.
   - Ensure the CMT loader handles cross-period references (e.g., `PREV_PERIOD(CUMUL_DRAW) + NET_DRAW`).

2. **Frontend Workbench Updates**:
   - Register the `Location` subject resolver in the breadcrumbs and header.
   - For `CRE_Construction_Drawdown`, format currency cells with thousands separators and no decimal places (e.g., `$1,250,000`).
   - Implement the "Add Draw Period" action, which automatically increments the label ("Draw #N+1") and sets the period type to `"Draw_Request"`.
