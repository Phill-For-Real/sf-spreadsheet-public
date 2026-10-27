# Use Case: Subscription Usage Validation

Exercises usage entitlement tracking, balance validation, and duplicate detection for subscription-based services. Demonstrates the **Subscription Usage Validation** tile's ability to identify and flag anomalies in customer consumption records.

**Reachable from the UI today**: Home page → "Finance and Commercial Operations" section → "Subscription Usage Validation" tile. This use case loads sample subscription data that shows both healthy records and intentional data quality issues.

## Before you start

`load-data.sh` (below) deploys sample usage entitlement data into your org. No schema changes or metadata deploy are required — the data structures already exist on your org.

## Load the data

`load-data.sh` creates one Account (`sf data create record`), then runs `sf data import tree` against [`usage-entries.json`](./usage-entries.json) with that Account's real Id substituted into the template's `__ACCOUNT_ID__` placeholders — the sObject tree creates a `UsageEntitlementAccount`, a `UsageEntitlementBucket`, and 6 `UsageEntitlementEntry` records in one request, bound to that Account:

```bash
cd "use cases/18-subscription-usage-validation"
./load-data.sh
```

Two steps, not one, because `UsageEntitlementAccount.GrantBindingTargetId` is a required field that can't be set via a sObject-tree `@referenceId` (it isn't a direct parent-child relationship in the tree being built, so the importer rejects it as a malformed Id) — only `AccountId`-style direct-parent references work that way. `AccountId` and `GrantBindingTargetId` are both set to the SAME real Account Id: the usage grant is bound to the same customer the subscription itself belongs to, not a second, unrelated Account.

The Account is created fresh (`Acme Usage Account`) each run — if you'd rather attach the entitlements to an Account you already have, edit `load-data.sh` to skip the `sf data create record` step and set `ACCOUNT_ID` to your existing Account's Id directly.

## What's in the sample data

6 usage entries across 1 bucket (Remote Monitoring Usage, 1000 units total):

1. **Entry 1** (Jan 15, 2024): Original credit of 1000 units. Opening: 0, Quantity: 1000, Closing: 1000 — **correct math**.
2. **Entry 2** (Jan 20, 2024): Consumption debit of 50 units. Opening: 1000, Quantity: 50, Closing: 950 — **correct math**.
3. **Entry 3** (Feb 1, 2024): Consumption debit of 75 units. Opening: 950, Quantity: 75, Closing: 875 — **correct math**.
4. **Entry 4** (Feb 1, 2024): Another consumption debit of 75 units same day. Opening: 875, Quantity: 75, Closing: 800 — **correct math**.
5. **Entry 5** (Feb 10, 2024): Refresh credit of 200 units. Opening: 800, Quantity: 200, Closing: 1000 — **correct math**; **duplicate marker** (same bucket, date, quantity as Entry 6).
6. **Entry 6** (Feb 10, 2024): Another refresh credit of 200 units same day. Opening: 800, Quantity: 200, Closing: 1000 — **correct math**; **duplicate marker** (matches Entry 5).

## What to check in the app

Open the Subscription Usage Validation tile. A grid should render with the 6 entries above:

- **Row visibility**: All 6 entries should be visible in the grid, sorted by TransactionDate.
- **Variance flag**: No rows should be flagged for variance (all closing balances equal opening + quantity for Credit, opening - quantity for Debit).
- **Duplicate flag**: Entries 5 and 6 should be flagged as potential duplicates — same `EntitlementBucketId`, `TransactionDate`, and `TransactionQuantity` (200 units, same bucket, Feb 10).
- **Autosave**: Click a cell to edit it (e.g., change a TransactionQuantity). The row should autosave within a few seconds without requiring a manual Save button.
- **Recalculate action** (if available in your tile): Select a row with a variance flag and click "Recalculate Closing Balance" to auto-correct the math. Since these entries have correct math, no changes should occur.

## Data structure reference

The Account is created standalone first; the JSON's top-level type is `UsageEntitlementAccount`, with the rest nested underneath it:

```
Account (Acme Usage Account) — created separately, then referenced by Id
UsageEntitlementAccount (AccountId + GrantBindingTargetId both = that Account's Id)
└── UsageEntitlementBucket (tracks entitlements by resource)
    └── UsageEntitlementEntry (transaction log per bucket)
```

**UsageEntitlementAccount required fields** (captured in the JSON):
- `GrantBindingTargetId`: Account to bind these entitlements to (same Account in this case)
- `BillDayOfMonth`: 1 (day of month for billing cycle)
- `EffectiveStartDateTime`: 2024-01-01 (when entitlements became active)
- `PricebookEntryId`: 01uak000009xyykAAA (Solar Panels, pre-existing on org)
- `BillingPeriodStartDateTime`, `BillingPeriodEndDateTime`: Jan 1 – Dec 31, 2024
- `BillingPeriodUnit`: MONTH (the only valid value on this org)
- `BillingPeriodTerm`: 12 months

**UsageEntitlementBucket required fields** (captured in the JSON):
- `UsageResourceId`: 1BRak000000JRsYGAW (Remote Monitoring Usage, pre-existing on org)
- `BucketBalance`: 0 (required to be 0 when parent is a UsageEntitlementAccount)
- `BucketBalanceUomId`: 0hEak000000bC8gEAE (Days unit of measure, pre-existing on org)
- `EffectiveStartDateTime`: 2024-01-01

**UsageEntitlementEntry required fields** (captured in the JSON):
- `TransactionDate`: Transaction date (Jan 15 – Feb 10, 2024)
- `OpeningBalance`, `TransactionQuantity`, `ClosingBalance`: Usage amounts
- `TransactionType`: Credit (add units) or Debit (consume units) — only valid values on this org
- `TransactionReason`: Original, Consumption, Refresh, Amend — demo reasons; only these are valid picklist values on this org
- `UomId`: 0hEak000000bC8gEAE (Days unit, must match bucket's UomId)
- `EffectiveStartDateTime`: Precise timestamp for ordering within the same date
