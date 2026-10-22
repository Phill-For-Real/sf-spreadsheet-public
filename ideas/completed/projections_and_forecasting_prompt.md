# Feature Implementation: Projections & Forecasting Rules

## Objective
For periods marked as "Projected", allow users to input global assumptions (e.g., "Revenue Growth: 5%") and auto-populate future columns based on historical base-year data.

## Context
- **Stack:** Salesforce (Backend), React (Frontend UI Bundle), AG Grid (UI).
- **Current Architecture:** `Financial_Period__c` has a `Period_Type__c` field (Historical/Interim/Projected). Editable rows are usually manual entry.

## Instructions for LLM

Please generate the code and architecture design to build this feature based on the following requirements:

1. **Data Model Updates:**
   - We need a place to store projection assumptions. Propose a lightweight Salesforce data model change. (e.g., a new `Financial_Assumption__c` object linked to the Spread, or a JSON field on `Financial_Period__c`).

2. **Assumption Input UI:**
   - Build a React component (e.g., an accordion panel above the grid or a side drawer) that activates when a user adds a "Projected" period.
   - Allow the user to set global drivers: Top-line Revenue Growth (%), COGS as a % of Revenue, and OpEx Growth (%).

3. **Projection Calculation Engine:**
   - Modify the grid's data population logic. If a period is `Projected`, its `Financial_Line_Value__c` cells should be treated as calculated fields (read-only in the grid) rather than manual entry.
   - Write the calculation logic:
     - *Revenue (Projected)* = *Revenue (Previous Period)* * (1 + Growth Rate)
     - *COGS (Projected)* = *Revenue (Projected)* * (COGS % Assumption)
   - Ensure this engine runs dynamically so that if the user changes the assumption from 5% to 7%, the projected column updates instantly in the UI before saving.

4. **Save Coordinator Updates:**
   - Update `financialSaveCoordinator.ts` to ensure that when the user hits Save, the auto-calculated projected line values are packaged and saved to Salesforce exactly like manually entered data.

Provide the React component for the assumption inputs and the calculation logic that populates projected columns.