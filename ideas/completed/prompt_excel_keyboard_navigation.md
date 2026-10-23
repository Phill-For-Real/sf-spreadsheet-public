## <!-- FILE: prompt_excel_keyboard_navigation.md -->

Target Model: claude Haiku
Prompt Type: Feature Specification & Implementation Guide
Feature: Excel-like Keyboard Navigation & Multi-Cell Operations

---

# Feature Implementation: Excel-like Keyboard Navigation in AG Grid

## 1. Context & Objective

Credit underwriters and financial analysts spend hours in financial spreading grids. They expect spreadsheet-native keyboard workflows identical to Microsoft Excel:

- Navigating cells using arrow keys without activating full edit mode until typing starts.
- Pressing `Enter` / `Shift+Enter` to commit and navigate down/up.
- Pressing `Tab` / `Shift+Tab` to move right/left while skipping non-editable rows (headers, subtotals, calculated totals).
- Seamless range selection using `Shift + Arrow keys` or `Shift + Click`.
- Clipboard copying (`Cmd/Ctrl + C`) and multi-cell pasting (`Cmd/Ctrl + V`) with automatic draft creation and formula recomputations.
- `Cmd/Ctrl + D` to fill down, and `Delete` / `Backspace` to clear cell ranges.

All modifications must integrate cleanly with the existing `draftStore`, `financialSaveCoordinator.ts`, and AG Grid Community configuration.

---

## 2. Technical Requirements & AG Grid Community Setup

AG Grid Community has limited enterprise range selection features out of the box. Implement a lightweight custom range selection and keyboard manager via React hooks and AG Grid cell callbacks.

### A. Navigation & Keystroke Behavior Matrix

| Key / Shortcut                   | Context                        | Target Behavior                                                                            |
| :------------------------------- | :----------------------------- | :----------------------------------------------------------------------------------------- |
| `Arrow Up / Down / Left / Right` | Cell focused, not editing      | Moves single cell focus. Skips Section Headers if desired, or allows focus without edit.   |
| `Alphanumeric / Digits / Minus`  | Cell focused, not editing      | Immediately starts editing, replaces existing text with pressed key, focuses input.        |
| `F2` or `Enter`                  | Cell focused, not editing      | Starts editing, places caret at end of current value.                                      |
| `Enter`                          | Cell actively editing          | Commits edit to `draftStore`, moves focus to the cell below (`row + 1`).                   |
| `Shift + Enter`                  | Cell actively editing          | Commits edit, moves focus to the cell above (`row - 1`).                                   |
| `Tab`                            | Cell editing or focused        | Commits edit, moves to next editable cell to the right; wraps to next row if at end.       |
| `Shift + Tab`                    | Cell editing or focused        | Commits edit, moves to prior editable cell to the left; wraps to previous row.             |
| `Escape`                         | Cell actively editing          | Cancels editing, reverts input to original or draft value, leaves cell focused.            |
| `Delete` / `Backspace`           | Cell focused (single or range) | Sets selected cell(s) to `0` or `null` in `draftStore`, re-evaluates formulas.             |
| `Shift + Arrows`                 | Cell focused                   | Extends rectangular selection range `(startRow, startCol) -> (endRow, endCol)`.            |
| `Cmd/Ctrl + C`                   | Active selection / range       | Serializes selected rectangular grid values to TSV (tab-separated) in clipboard.           |
| `Cmd/Ctrl + V`                   | Cell focused                   | Parses TSV clipboard data, creates multi-cell draft entries, triggers live recalculations. |
| `Cmd/Ctrl + D`                   | Multi-row selection            | Duplicates top cell's value down across all selected rows in that column.                  |

---

## 3. Architecture & Implementation Steps

### Step 1: AG Grid Configuration (`StatementGrid.tsx`)

1. Configure grid options:
   ```typescript
   suppressCellFocus={false}
   enableCellTextSelection={false}
   stopEditingWhenCellsLoseFocus={true}
   singleClickEdit={false} // Double click or typing starts edit
   tabToNextCell={customTabToNextCell}
   navigateToNextCell={customNavigateToNextCell}
   onCellKeyDown={handleCellKeyDown}
   ```
