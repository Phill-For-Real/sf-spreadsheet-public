## <!-- FILE: prompt_cre_rent_roll_noi_underwriting.md -->

Target Model: claude Haiku
Prompt Type: Feature Specification & Implementation Guide
Feature: Multi-Property CRE Rent Roll, Master Lease Underwriting & Net Operating Income (NOI)

---

# Feature Implementation: CRE Rent Roll & NOI Underwriting

## 1. Context & Objective

Underwriters evaluating commercial real estate (office buildings, industrial parks, retail centers, multifamily) need to assess tenant leases, calculate Net Operating Income (NOI), determine Debt Service Coverage Ratio (DSCR), Debt Yield, and Capitalization Rates (Cap Rates), and consolidate child suites/units into master building portfolios.

Build a real estate underwriting workbench using:

- `Location` (Standard object for Properties, Buildings, Floors, and Units/Suites via `Location.ParentLocationId`).
- `AssociatedLocation` (Standard object linking tenant `Account` or `Contact` entities to their leased `Location`).
- Consolidated spreads to roll up child unit spaces into building-level NOIs.

---

## 2. Salesforce Schema & Data Model Updates

### A. Location Hierarchy Structure

- Master Portfolio: `Location` (`LocationType = 'Site'`)
- Individual Building: `Location` (`LocationType = 'Building'`, `ParentLocationId = <Site Location>`)
- Tenant Space / Suite: `Location` (`LocationType = 'Space'`, `ParentLocationId = <Building Location>`)
- Standard `AssociatedLocation`:
  - `AssociatedLocation.LocationId` = Suite/Space `Location`
  - `AssociatedLocation.ParentRecordId` = Tenant `Account` or `Contact`
  - Standard fields: `ActiveFrom`, `ActiveTo`, `Type` (e.g., "Tenant", "Sublease")

### B. Custom Metadata Types (`Financial_Line_Item__mdt` for `CRE_NOI_Statement`)

| Code          | Label                                    | Row Type      | Indent | Calculated | Formula / Rule                                                 |
| :------------ | :--------------------------------------- | :------------ | :----- | :--------- | :------------------------------------------------------------- |
| `SEC_REV`     | **Operating Revenues**                   | SectionHeader | 0      | false      |                                                                |
| `REV_GPR`     | Gross Potential Rent (GPR)               | LineItem      | 1      | false      | User input or rent roll rollup                                 |
| `REV_REIMB`   | Tenant Expense Reimbursements (NNN)      | LineItem      | 1      | false      | User input                                                     |
| `REV_OTHER`   | Other Income (Parking, Storage)          | LineItem      | 1      | false      | User input                                                     |
| `REV_GROSS`   | Total Potential Gross Income             | Subtotal      | 1      | true       | `REV_GPR + REV_REIMB + REV_OTHER`                              |
| `VAC_CREDIT`  | Less: Vacancy & Credit Loss              | LineItem      | 1      | false      | Negative value or subtracted                                   |
| `CONCESS`     | Less: Concessions & Free Rent            | LineItem      | 1      | false      | Negative value or subtracted                                   |
| `EGI`         | **Effective Gross Income (EGI)**         | Subtotal      | 0      | true       | `REV_GROSS - VAC_CREDIT - CONCESS`                             |
| `SEC_OPEX`    | **Operating Expenses**                   | SectionHeader | 0      | false      |                                                                |
| `EXP_TAX`     | Real Estate Taxes                        | LineItem      | 1      | false      | User input                                                     |
| `EXP_INS`     | Property Insurance                       | LineItem      | 1      | false      | User input                                                     |
| `EXP_UTIL`    | Utilities (Electric, Water, Gas)         | LineItem      | 1      | false      | User input                                                     |
| `EXP_MAINT`   | Repairs, Maintenance & Janitorial        | LineItem      | 1      | false      | User input                                                     |
| `EXP_MGMT`    | Property Management Fees                 | LineItem      | 1      | false      | User input                                                     |
| `EXP_GA`      | General & Administrative                 | LineItem      | 1      | false      | User input                                                     |
| `TOTAL_OPEX`  | Total Operating Expenses                 | Subtotal      | 1      | true       | `EXP_TAX + EXP_INS + EXP_UTIL + EXP_MAINT + EXP_MGMT + EXP_GA` |
| `NOI`         | **Net Operating Income (NOI)**           | Total         | 0      | true       | `EGI - TOTAL_OPEX`                                             |
| `SEC_CAP`     | **Capital Costs & Reserves**             | SectionHeader | 0      | false      |                                                                |
| `CAP_REPLACE` | Replacement Reserves                     | LineItem      | 1      | false      | User input                                                     |
| `CAP_TI`      | Tenant Improvements (TI)                 | LineItem      | 1      | false      | User input                                                     |
| `CAP_LC`      | Leasing Commissions (LC)                 | LineItem      | 1      | false      | User input                                                     |
| `CAP_EX`      | Capital Additions & Replacements         | LineItem      | 1      | false      | User input                                                     |
| `TOTAL_CAP`   | Total Capital Costs                      | Subtotal      | 1      | true       | `CAP_REPLACE + CAP_TI + CAP_LC + CAP_EX`                       |
| `NCF`         | **Net Cash Flow (NCF / Below-the-line)** | Total         | 0      | true       | `NOI - TOTAL_CAP`                                              |

---

## 3. Advanced Real Estate Analysis Features

1. **Common-Size by Square Footage ($/SF)**:
   - Allow underwriters to input Gross Leasable Area (GLA) in square feet on the `Location` record.
   - When the vertical common-size toggle is activated, add a secondary calculation mode:
     $$\text{Value per SF} = \frac{\text{Line Item Amount}}{\text{Location.Square\_Footage\_\_c}}$$

2. **Automated Real Estate Metrics (Key Ratios Template)**:
   - Cross-statement calculations using loan data from `Related_Opportunity__c`:
     - **Debt Service Coverage Ratio (DSCR)**: $\frac{\text{NOI}}{\text{Annual Debt Service}}$
     - **Debt Yield %**: $\frac{\text{NOI}}{\text{Loan Amount}} \times 100$
     - **Capitalization Rate (Cap Rate) %**: $\frac{\text{NOI}}{\text{Purchase Price or Appraised Value}} \times 100$
     - **Operating Expense Ratio (OER)**: $\frac{\text{TOTAL\_OPEX}}{\text{EGI}}$

3. **Multi-Property Rollup via Location Hierarchy**:
   - Use the consolidated spreads architecture:
     - Child spreads belong to individual Building `Location` records.
     - Parent spread belongs to the Master Portfolio `Location`.
     - Rolling up sums matching line items (`REV_GPR`, `TOTAL_OPEX`, `NOI`) across buildings.

---

## 4. Instructions for LLM Implementation

1. **Subject Resolution**:
   - Wire standard `Location` into `SubjectRef.ts` and ensure child locations (`ParentLocationId`) can be queried recursively via GraphQL.
   - If an `AssociatedLocation` exists for the `Location`, display the tenant name in a read-only metadata sidebar.

2. **Consolidation Integration**:
   - Enable `consolidatedSaveCoordinator.ts` to identify all child `Location` records where `ParentLocationId = :parentLocationId`.
   - Provide an "Aggregate Child Locations" action on the portfolio spread.

3. **AG Grid Custom Formatters**:
   - Support dual-mode formatting in columns: absolute currency (`$120,000`) and unit rate (`$24.50 / SF`).
