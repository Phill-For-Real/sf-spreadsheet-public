---
Target Model: Haiku
Prompt Type: Feature Specification & Implementation Guide
Feature: Event Monitoring Log & API Diagnostics Console
---

# Feature Implementation: Event Monitoring Log & API Diagnostics Console

## 1. Context & Objective
Platform security and performance teams need to detect security threats (e.g., massive report exports) and high-latency API transactions without downloading and parsing raw CSV files externally.
Build a diagnostics console that parses standard `EventLogFile` records and displays them in an interactive data grid.

## 2. Salesforce Schema & Backend Architecture
- **Target Object:** Standard `EventLogFile`
- **Data Fetching:** 
  - Apex controller (`EventMonitoringService.cls`) to query `EventLogFile` (Fields: `EventType`, `CreatedDate`, `LogFileFieldNames`, `LogFileLength`, `LogDate`).
  - The actual log payload is stored as a CSV in a base64 encoded Blob accessible via a REST endpoint (`/services/data/vXX.0/sobjects/EventLogFile/{Id}/LogFile`).
- **Processing:** The Apex controller or React frontend must fetch the Blob, decode it, and parse the CSV into JSON objects for the grid.

## 3. UI & Grid Features (AG Grid)
1. **Log Selector Panel:** A master view showing available `EventLogFile` records grouped by `EventType` (e.g., `RestApi`, `ReportExport`, `LightningPageView`).
2. **Parsed Event Grid (Flat Record Grid):**
   - When a log is selected, parse and render the rows in AG Grid.
   - Dynamic Columns: Since different event types have different schemas, the `columnDefs` must be dynamically generated based on the CSV headers (or the `LogFileFieldNames` field).
3. **Threat & Latency Highlighting:**
   - Use AG Grid `cellClassRules` to highlight anomalies:
     - E.g., `RUN_TIME > 5000` (ms) -> Highlight row Red (Latency).
     - E.g., `NUMBER_OF_RECORDS > 10000` on a Report Export -> Highlight row Orange (Data Loss Prevention warning).

## 4. Instructions for LLM Implementation
Please generate:
1. The Apex utility to query available logs and fetch/decode the log payload.
2. The React function to dynamically construct AG Grid `columnDefs` based on the parsed CSV headers.
3. The conditional formatting logic (`cellClassRules`) to highlight long-running or high-volume transactions based on specific threshold rules.