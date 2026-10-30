---
Target Model: Haiku
Prompt Type: Feature Specification & Implementation Guide
Feature: Scheduled Jobs & Async Apex Command Center
---

# Feature Implementation: Scheduled Jobs & Async Apex Command Center

## 1. Context & Objective
Administrators currently use disjointed Setup menus to monitor Apex Jobs, Scheduled Jobs, and Bulk Data loads. 
Build a unified "Command Center" grid that aggregates `AsyncApexJob` and `CronTrigger` records, allowing admins to monitor execution status, view errors, and abort stuck jobs directly from the grid.

## 2. Salesforce Schema & Backend Architecture
- **Target Objects:** 
  - `AsyncApexJob` (Batch, Future, Queueable)
  - `CronTrigger` & `CronJobDetail` (Scheduled Jobs)
- **Data Fetching:** Create an Apex controller (`AsyncJobService.cls`) that runs two parallel queries and normalizes the results into a single wrapper class (`UnifiedJobWrapper`) for the frontend.

## 3. UI & Grid Features (AG Grid)
1. **Unified Grid Layout:**
   - Columns: Job Type, Job Name / Class Name, Status, Submitted Date, Submitted By, Total Batches, Batches Processed, Errors, Action.
2. **Real-Time Polling:** Add a "Live Refresh" toggle that pings the backend every 10 seconds to update the progress bars of actively 'Processing' jobs.
3. **Action Framework (Abort/Delete):**
   - Add an AG Grid cell renderer button for "Abort". 
   - When clicked, call an Apex method `System.abortJob(jobId)` for `AsyncApexJob` or `System.abortJob(cronTriggerId)` for scheduled jobs.

## 4. Instructions for LLM Implementation
Please generate:
1. The Apex controller with the SOQL queries for `AsyncApexJob` and `CronTrigger`, and the `abortJob` mutation method.
2. The React AG Grid implementation, including a custom cell renderer for a visual progress bar (calculated via `JobItemsProcessed / TotalJobItems`).
3. The Action button cell renderer for Aborting jobs, with a Javascript confirmation modal ("Are you sure you want to abort this job?").