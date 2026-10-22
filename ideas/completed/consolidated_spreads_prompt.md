# Feature Implementation: Consolidated Spreads for Hierarchies

## Objective
Build a feature to roll up and aggregate spreads for complex corporate structures (e.g., adding the financials of Child Account A and Child Account B into a unified Parent Account spread).

## Context
- **Stack:** Salesforce (Backend), GraphQL, React (Frontend UI Bundle), AG Grid (UI).
- **Current Architecture:** `Financial_Spread__c` links to exactly one `Account__c`.

## Instructions for LLM

Please generate the code and architecture design to build this feature based on the following requirements:

1. **Data Model & UI Flow:**
   - Add a lookup field `Parent_Spread__c` on `Financial_Spread__c` to support a hierarchy, or rely on standard Account hierarchies.
   - In the `/workbench/financial-spreads` UI, when creating a spread for a Parent Account, add a checkbox: "Consolidate Child Accounts".
   - Allow the user to select which child spreads to include in the consolidation.

2. **Backend Aggregation (GraphQL/Apex):**
   - Since calculating aggregations across potentially dozens of child accounts and hundreds of line items is heavy, design an Apex service to handle the math.
   - Write an Apex class (`SpreadConsolidationService`) that:
     a) Takes a list of Child Spread IDs and a target Parent Spread ID.
     b) Groups `Financial_Line_Value__c` records by `Financial_Period__c` (matching on date/label) and `Financial_Line_Item__mdt` code.
     c) Sums the numerical values.
     d) Upserts the aggregated `Financial_Line_Value__c` records onto the Parent Spread.

3. **Frontend Integration:**
   - Create a button in the React UI "Generate Consolidation" that calls this backend service.
   - Once the service completes, refresh the Parent Spread grid to show the aggregated data.
   - Make the Parent Spread grid strictly read-only if it is a consolidated spread (values should only be edited on the child level).

Provide the Apex class for the aggregation logic and the React hook/button component used to trigger it.