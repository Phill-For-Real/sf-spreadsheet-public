# Feature Implementation: Common-Size (Vertical) Analysis

## Objective
Add a UI toggle to view the Income Statement as a percentage of Total Revenue, and the Balance Sheet as a percentage of Total Assets, enabling underwriters to easily spot structural changes over time.

## Context
- **Stack:** Salesforce (Backend), React (Frontend UI Bundle), AG Grid (UI).
- **Current Architecture:** Grid columns are periods (columns = `Financial_Period__c`), rows are line items (`Financial_Line_Item__mdt`). Cells display raw numerical values (`Financial_Line_Value__c`).

## Instructions for LLM

Please generate the code to build this feature based on the following requirements:

1. **State Management:**
   - Add a global or per-statement React state toggle: `const [isVerticalAnalysis, setIsVerticalAnalysis] = useState(false);`
   - Add a UI Switch/Toggle button above the statement grids in `/workbench/financial-spreads/:spreadId`.

2. **AG Grid Value Formatter / Cell Renderer:**
   - When `isVerticalAnalysis` is true, modify how the cell values are displayed *without* altering the underlying data in the `draftStore`.
   - Write an AG Grid `valueFormatter` or custom Cell Renderer component.
   - For a given cell (Line Item $X$, Period $Y$), the renderer must:
     a) Fetch the base value for Period $Y$. (Base value = "Total Revenue" row for Income Statement, "Total Assets" row for Balance Sheet).
     b) Calculate the percentage: `(Cell Value / Base Value) * 100`.
     c) Format the output as a percentage string (e.g., "45.2%").

3. **Edge Cases:**
   - Handle division by zero if the base value (Revenue/Assets) is zero or empty.
   - Ensure that editing is either disabled while in Common-Size mode, or that clicking into a cell reveals the underlying raw dollar amount for editing, returning to the percentage view on blur. (Provide code for the latter approach, using AG Grid's `valueParser` and `cellEditor` if necessary).

Provide the React component code for the toggle and the AG Grid `columnDefs` / `valueFormatter` logic.