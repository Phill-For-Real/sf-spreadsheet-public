# Feature Implementation: Automated Ratio Calculations

## Objective
Implement a "Key Ratios" statement template that automatically calculates cross-statement metrics (like Debt Service Coverage Ratio (DSCR), Current Ratio, and Debt-to-Equity) by pulling data from both the Income Statement (IS) and Balance Sheet (BS).

## Context
- **Stack:** Salesforce (Backend), React (Frontend UI Bundle), AG Grid (UI).
- **Current Architecture:** Rows are defined by `Financial_Line_Item__mdt` Custom Metadata. Calculations are currently restricted to sibling line items within the same statement grid using basic string formulas (e.g., `NET_REVENUE - COGS`).
- **Challenge:** Formulas now need to reference values across different statement types.

## Instructions for LLM

Please generate the code and configuration steps to build this feature based on the following requirements:

1. **Metadata Configuration Updates:**
   - Propose an update to the `Financial_Line_Item__mdt.Formula__c` syntax to support cross-statement references. For example, using a statement prefix: `BS.TOTAL_LIABILITIES / BS.TOTAL_EQUITY` or `IS.NET_INCOME / IS.TOTAL_REVENUE`.
   - Create the configuration rows for a new "Key Ratios" statement in `Spread_Subject_Mapping__mdt` (mapped to both Account and Contact).

2. **Frontend Calculation Engine Updates:**
   - Update the React calculation utility (which evaluates formulas dynamically as the user types).
   - Currently, the engine likely receives an array of line items for a *single* grid. Modify the state management so the calculation engine has access to the full spread state (all periods, across all statement types).
   - Write a formula parser function that can identify statement prefixes (e.g., `IS.`, `BS.`), look up the value in the corresponding statement's data store for that period, and compute the result safely (handling division by zero).

3. **UI Updates:**
   - Render the new "Key Ratios" AG Grid below the Income Statement and Balance Sheet.
   - Ensure these ratio rows are strictly read-only and automatically re-render when a dependent cell in the IS or BS grid is edited (via the `draftStore`).

Provide the updated React calculation hook/function and the AG Grid column definition adjustments needed.