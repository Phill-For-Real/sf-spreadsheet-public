# Feature Implementation: Collapsible Sub-Sections in AG Grid

## Objective
Enhance the UI grid to allow expanding/collapsing sections (e.g., clicking a minus icon on "Operating Expenses" to hide the child line items and only show the Subtotal row) for easier consumption of large spreads.

## Context
- **Stack:** Salesforce, React, AG Grid (UI).
- **Current Architecture:** Rows are defined by `Financial_Line_Item__mdt` which includes an `indent_level` (number) and `row_type` (LineItem, SectionHeader, Subtotal, Total). Currently, the grid is a flat list of rows styled with CSS margins based on `indent_level`.

## Instructions for LLM

Please generate the React and AG Grid code to transition this flat grid into a hierarchical, collapsible grid using AG Grid's Tree Data features.

1. **Data Transformation for Tree Data:**
   - AG Grid requires a hierarchy path array for Tree Data (e.g., `['Operating Expenses', 'Rent']`).
   - Write a JavaScript utility function that loops through the ordered array of `Financial_Line_Item__mdt` records.
   - Use the `indent_level` and `row_type` to dynamically build this hierarchy path for every row. (e.g., if a row has indent 2, its parent is the most recent row with indent 1).

2. **AG Grid Configuration:**
   - Enable `treeData={true}` in the AG Grid component.
   - Implement the `getDataPath` callback using the path generated in step 1.
   - Configure the `autoGroupColumnDef` to replace the standard line-item label column. Ensure it uses a custom cell renderer so we can maintain our existing CSS styling (bolding for totals, italics, etc.) inside the group column.

3. **Handling Subtotals vs. Headers:**
   - Our data model often has a `SectionHeader` at the top (e.g., "Operating Expenses") and a `Subtotal` at the bottom (e.g., "Total Operating Expenses"). 
   - Decide and implement a strategy for how to display this in a Tree Data format where the parent row naturally acts as the header *and* the subtotal. Suggest the best approach for financial grids (e.g., hiding the redundant Subtotal row and elevating its calculated value to the parent group row).

Provide the data transformation algorithm and the updated `<AgGridReact>` component properties.