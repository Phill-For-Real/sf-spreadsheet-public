# Spreadsheet Workbench

**The spreadsheet feel your team already loves. The real-time Salesforce data they're missing.**

Your team lives in spreadsheets — exporting reports, patching together numbers, emailing versions back and forth — because Salesforce's native screens weren't built for fast, bulk, side-by-side editing. Spreadsheet Workbench closes that gap: 20 purpose-built tools, one familiar grid interface, zero exports. Type a value, tab to the next cell, and it's saved in Salesforce — automatically, in the background, no "Save" button required.

---

## Why teams adopt it

**Everything saves itself.** Every grid in the app autosaves roughly a second after you stop typing. No save button, no "did that commit?" anxiety, no losing work to a dropped connection mid-edit.

**Full undo/redo, everywhere.** Mistakes happen. Every edit is one keystroke away from being undone — including after autosave has already fired.

**It's really your data.** This isn't a reporting mirror or a nightly sync. Every number on screen is live Salesforce data, read and written through Salesforce's own secure APIs. What you see is what's really there, and what you type is really saved — right now.

**Permissions you already trust.** The app never shows a field a user isn't allowed to see, and never lets them edit a field their profile has locked down. Salesforce's own field-level security rules apply automatically, with no separate configuration.

**Try it before it touches anything.** Every tool has a built-in demo mode, pre-loaded with realistic sample data, so new users (or a curious executive) can click around and get it immediately — with an unmissable banner reminding them nothing they do there is real. Flip a URL parameter and they're working with live data instead.

---

## Twenty tools, six jobs to be done

### Finance and Commercial Operations

**Financial Spreading** — Credit and underwriting teams model a borrower's full financial picture — business financials, a personal guarantor's net worth, leveraged buyouts, asset-based lending borrowing bases, commercial real estate rent rolls, construction draw schedules — in a grid built specifically for spreading numbers across periods, not just rows and columns of records. Build multiple what-if scenarios (Base, Downside, Stress, Upside) side by side, roll up subsidiary financials onto a parent company automatically, and let projected periods compute themselves off growth-rate assumptions you set once. Adding a rent-roll tenant or a new investment holding is as easy as typing into a blank row — it saves itself and rolls into the total instantly. See every formula, ratio, and object this system models in [FEATURES_AND_OBJECTS.md](FEATURES_AND_OBJECTS.md), and read on below for the full underwriting story.

**Contract and Renewal Review** — Surface every contract approaching renewal in one sortable, editable grid instead of hunting through individual records, so nothing lapses by accident.

**Subscription Usage Validation** — Catch subscription or usage mismatches before they become a billing dispute or a renewal surprise, by reviewing them side-by-side rather than one record at a time.

### Sales and Revenue Operations

**Forecast Adjustment Studio** — Sales leaders adjust close dates, stages, and amounts across an entire pipeline in one sitting, instead of clicking into opportunity after opportunity. Built for the end-of-quarter scramble.

**Pipeline Hygiene Inspector** — Find stale, stalled, or incomplete opportunities in bulk and clean them up in minutes, not an afternoon of individual record edits.

### Data Governance and Platform Administration

**Duplicate Record Resolution Workbench** — Spot duplicate records, compare them field-by-field side by side, and merge with confidence — with every merge gated behind an explicit confirmation, because merges can't be undone.

**Bulk Record Ownership Manager** — Reassign ownership across Accounts, Opportunities, and Cases in bulk — a territory change, a departing rep's book of business, a reorg — in one pass instead of hundreds of individual edits.

**Setup Audit Trail Explorer** — Search and filter your org's full setup change history in a fast, familiar grid instead of Salesforce's native setup-audit page.

**Execution Architecture Navigator** — See every trigger and flow on an object at a glance, to understand what actually runs — and in what order — before you change something.

**Async Apex Command Center** — Monitor and, when something's gone sideways, abort running or queued background jobs without digging through Setup.

**Event Monitoring Log & API Diagnostics Console** — Review event-log and API activity in a readable grid instead of parsing raw log files by hand.

### Marketing and Customer Success

**Lead Qualification Review** — Review and triage incoming leads in bulk, so qualified leads reach sales faster and the rest don't clog the pipeline.

**Customer Onboarding Tracker** — Track every customer's onboarding milestones in one view, so nobody's "day 30 check-in" quietly slips through the cracks.

**Customer Health Risk Register** — See every account's health score and risk level side by side, to catch a customer drifting toward churn while there's still time to act.

### Customer Service and Support

**Support Queue Load Balancer** — Rebalance case ownership across a support team in bulk, so no one agent is buried while another sits idle.

---

## Financial Spreading, for underwriters

If your team spends hours rebuilding the same financial model in Excel for every deal, Financial Spreading is the part of this app built specifically for you.

- **Six underwriting workflows, one consistent tool**: business financials (Income Statement, Balance Sheet, Cash Flow, Key Ratios), a personal guarantor's financial statement, a full leveraged-buyout model (cash flow, debt schedule, returns waterfall), asset-based-lending borrowing base and liquidation analysis, commercial real estate NOI and rent roll, and construction loan drawdown tracking.
- **Scenario modeling built in** — stand up a Downside or Stress case from your Base numbers in one click, adjust what's different, and every subtotal, ratio, and covenant test recalculates instantly. Compare scenarios side by side, including DSCR and Current Ratio, without juggling spreadsheet tabs.
- **Consolidation that just works** — roll several subsidiary spreads up onto a parent company with one click, and re-run it any time a subsidiary's numbers change.
- **Projections that compute themselves** — set a revenue growth rate and a couple of cost assumptions once, mark a period "Projected," and every number after it extends automatically — while every historical period stays exactly what you typed.
- **Itemized detail without the busywork** — rent-roll tenants and a guarantor's real-estate or investment holdings are entered one row at a time in a simple grid, not a cumbersome add-one-at-a-time dialog. Type a name and an amount, and it's saved and rolled into the total before you've moved to the next row.

---

## How it fits into Salesforce

Spreadsheet Workbench isn't a separate system you have to keep in sync — it's a Salesforce app. It shows up in the App Launcher like any other Salesforce app, deep-links directly from "Sheets" buttons on the records you're already looking at (an Account, a Contact, a Location, a specific spread), and respects every permission your Salesforce admin has already set up. There's nothing new to reconcile, nothing to export, and nothing to keep in sync — because there was never a second copy of the data to begin with.
