# Use Case: Pipeline Hygiene Inspector

Exercises the Pipeline Hygiene Inspector's core features: finding stale Opportunities, identifying missing next steps, catching outdated close dates, and applying bulk corrections via rule-based conditional formatting.

**Reachable from the UI today**: Home page → "Sales and Revenue Operations" → "Pipeline Hygiene Inspector" tile.

## Before you start

`load-data.sh` (below) requires that metadata and UI Bundle have already been deployed and built by the operator (this happens once across all 10 parallel worktrees). Do not run the deploy/build steps yourself — only `sf data import tree`.

## Load the data

`load-data.sh` runs a single `sf data import tree` command against [`pipeline-hygiene-opportunities.json`](./pipeline-hygiene-opportunities.json) — an sObject tree that creates one Account and 6 Opportunities with a deliberate mix of data-quality issues:

```bash
cd "use cases/12-pipeline-hygiene-inspector"
./load-data.sh
```

Equivalently, if you've already run the script and just want to reload the data:

```bash
sf data import tree --files "use cases/12-pipeline-hygiene-inspector/pipeline-hygiene-opportunities.json"
```

The Account is created fresh (`Acme Corporation`). The Opportunities demonstrate each rule's behavior:

1. **Stale Renewal Deal** — `StageName` is "Qualification", `CloseDate` is in the past (2025-01-15), and `NextStep` is set. Flags: "Stale Close Date" (error).
2. **Past-due Implementation** — `StageName` is "Proposal", `CloseDate` is in the past (2025-02-10), and `NextStep` is set. Flags: "Stale Close Date" (error).
3. **No Next Step Opportunity** — `NextStep` is null/missing. Flags: "Missing Next Step" (warning).
4. **Closed Won Deal (Past Date)** — `StageName` is "Closed Won" with a past `CloseDate` (2025-06-15). Flags: none (closed deals are exempt from the stale-close-date rule).
5. **Clean Opportunity** — `NextStep` is set, `StageName` is "Qualification", `CloseDate` is in the future (2026-12-31). Flags: none.
6. **No Recent Activity** — (Created with explicit old `LastModifiedDate`.) Flags: "No Recent Activity" (info) after 30 days.

## What to check in the app

1. Open the Pipeline Hygiene Inspector (Home → "Sales and Revenue Operations" → Pipeline Hygiene Inspector tile).
2. The grid loads all 6 Opportunities with a **Flags** column on the left (pinned).
3. **Stale Renewal Deal** and **Past-due Implementation** display a **red flag icon (⛔)** in the Flags column — these are "Stale Close Date" errors.
4. **No Next Step Opportunity** displays a **yellow warning icon (⚠️)** — this is the "Missing Next Step" warning.
5. **Closed Won Deal (Past Date)** has **no flag** — it's exempt.
6. **Clean Opportunity** has **no flag** — all rules pass.
7. Hover over any flag icon to see the full violation message.

### Test the "Push Close Dates to Today+30" action

8. Select the checkbox for **Stale Renewal Deal** (the first stale deal).
9. Click the **"Push Close Dates to Today+30"** button in the toolbar.
10. Observe that the `CloseDate` for that row changes to 30 days from today (displayed as an ISO date).
11. The **Flags** column clears (the stale-close-date rule no longer applies).
12. The cell shows a **blue highlight** (unsaved change indicator).
13. Within ~800ms, the change autosaves — the highlight clears, and the status bar confirms "All changes saved".

### Test bulk selection

14. Select multiple Opportunities (e.g., both stale deals) via checkboxes.
15. Click **"Push Close Dates to Today+30"** again.
16. Both rows' `CloseDate` fields update in one undo-able action.
17. Press **Cmd+Z** (Undo) — both close dates revert together.
18. Press **Cmd+Shift+Z** (Redo) — both dates restore together, confirming undo/redo is per-action, not per-cell.

### Confirm autosave behavior

19. Edit any `NextStep` field (e.g., clear it on **Clean Opportunity** or add one to **No Next Step Opportunity**).
20. The cell shows a blue highlight.
21. After ~800ms with no further edits, the change autosaves.
22. The status bar message changes to "All changes saved".

## Rule details

- **Missing Next Step** (warning): `NextStep` field is null or empty.
- **Stale Close Date** (error): `StageName` is NOT "Closed Won" or "Closed Lost" AND `CloseDate` is a past date.
- **No Recent Activity** (info): `LastModifiedDate` is more than 30 days ago.
