---
Target Model: Haiku
Prompt Type: Feature Specification & Implementation Guide
Feature: Execution Order & Flow Architecture Navigator
---

# Feature Implementation: Execution Order & Flow Architecture Navigator

## 1. Context & Objective
Org complexity grows as Admins add Flows and Developers add Apex Triggers, leading to unpredictable order of execution and recursion errors.
Build a Tooling API-powered matrix grid that maps every active automation (Flows, Process Builders, Apex Triggers, Workflow Rules) grouped by Object and Execution Context (Before Save, After Save, Delete).

## 2. Salesforce Schema & Backend Architecture
- **Data Source:** Salesforce Tooling API (Requires an Apex callout to `URL.getOrgDomainUrl().toExternalForm() + '/services/data/vXX.0/tooling/query'`).
- **Target Objects:** 
  - `ApexTrigger` (Status, TableEnumOrId, UsageBeforeInsert, etc.)
  - `FlowDefinitionView` / `Flow` (ProcessType = 'RecordTriggeredFlow', TriggerType, TriggerObjectOrId)
- **Processing:** Group all returned automation records by the Target Object.

## 3. UI & Grid Features (AG Grid)
1. **Transposed/Matrix View:**
   - **Rows:** Standard/Custom Objects (e.g., Account, Opportunity).
   - **Columns:** Execution Contexts (Before Insert, After Insert, Before Update, After Update, Before Delete).
   - **Cells:** A count of active automations (e.g., "2 Triggers, 3 Flows").
2. **Drill-down (Master-Detail):**
   - Clicking a cell expands a detail grid (using AG Grid Master/Detail) listing the specific automations, their names, API versions, and active status.
3. **Risk Highlighting:**
   - Highlight cells in red/yellow if a single object/context combination has more than 1 Apex Trigger (violating the one-trigger-per-object best practice) or a mix of Before-Save Flows and Before-Save Apex, indicating potential race conditions.

## 4. Instructions for LLM Implementation
Please generate:
1. The Apex service class that performs the Tooling API callouts to fetch Triggers and Record-Triggered Flows, and aggregates them by Object.
2. The React AG Grid `columnDefs` and configuration for a Row Grouping or Master/Detail layout.
3. The logic to flag and apply CSS warning classes to objects violating execution best practices.