# Feature Implementation: Variance (Horizontal) Analysis Columns

## Objective
Dynamically inject read-only calculation columns between periods in the AG Grid to show the absolute ($) and percentage (%) change from the previous period (e.g., "FY23 vs FY24 Variance").

## Context
- **Stack:** Salesforce (Backend), React (Frontend UI Bundle), AG Grid (UI).
- **Current Architecture:** One column per `Financial_Period__c` record, sorted by sequence.

## Instructions for LLM

Please generate the code to build this feature based on the following requirements:

1. **Dynamic Column Definition Generation:**
   - Update the React logic that builds the AG Grid `columnDefs` array.
   - For every two adjacent historical/interim periods (e.g., Period $N-1$ and Period $N$, based on their sequence/date), inject a new virtual column into `columnDefs` between them.
   - Group these columns logically using AG Grid's Column Groups if necessary, or just insert them directly.

2. **Custom Value Getters:**
   - The injected variance columns do not correspond to actual `Financial_Period__c` records.
   - Write an AG Grid `valueGetter` for these variance columns that:
     a) Retrieves the data for the current row for Period $N-1$.
     b) Retrieves the data for the current row for Period $N$.
     c) Calculates the absolute variance: `Value(N) - Value(N-1)`.
     d) Calculates the percentage variance: `(Value(N) - Value(N-1)) / Math.abs(Value(N-1))`.
   
3. **UI & Styling:**
   - Create a custom cell renderer to display both the $ and % in the same cell, or format them stacked.
   - Apply CSS classes to color the variance green for positive and red for negative (note: determine if higher is better based on the account type, but standard positive/negative styling is fine for the MVP).
   - Ensure these injected columns are strictly read-only and un-editable.

Provide the JavaScript/TypeScript function that transforms the raw list of periods into the final `columnDefs` array with injected variance columns.