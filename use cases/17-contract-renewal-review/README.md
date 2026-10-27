# Use Case: Contract and Renewal Review

Reviews upcoming Contract renewals, end dates, ownership, and contract risk indicators, grouped by how soon they renew. The signature feature is a live Renewal Forecast panel that updates in real time as you edit Contract EndDate values, plus a read-only "Renewal Window" column showing which renewal bucket each Contract currently falls into.

**Reachable from the UI**: Home page → "Finance and Commercial Operations" → "Contract and Renewal Review" tile.

## Load the data

`load-data.sh` imports a sample set of Contracts with a spread of EndDate values across all renewal windows:

```bash
cd "use cases/17-contract-renewal-review"
./load-data.sh
```

This creates 2 Accounts and 6 Contract records, with EndDates distributed as:
- 1 contract expired (EndDate in the past)
- 1 contract renewing 0-30 days out
- 1 contract renewing 31-90 days out
- 1 contract renewing 91+ days out
- 1 contract with no end date (null)
- 1 additional contract with a random EndDate

## What to check in the app

1. **Navigate to the use case**: Home → Finance and Commercial Operations → Contract and Renewal Review

2. **Observe the Renewal Forecast panel** (above the grid):
   - It shows 5 columns: "Expired", "0-30 days", "31-90 days", "91+ days", "No End Date"
   - Each column displays a count of Contracts currently in that renewal window
   - You should see the counts match the data loaded: approximately 1 or 2 per window

3. **Inspect the grid**:
   - The grid displays Contract records with columns: Renewal Window, Account Name, Status, EndDate, Owner
   - The "Renewal Window" column is read-only and shows which window each Contract falls into
   - Status and EndDate columns are editable (indicated by a white background)

4. **Test live renewal window updates**:
   - Find a Contract with an EndDate in the "91+ days" window
   - Edit its EndDate to a date 15 days from today
   - **Before saving**, observe the Renewal Forecast panel update live: the "91+ days" count decreases by 1, the "0-30 days" count increases by 1
   - The "Renewal Window" column on that row also updates to show "0-30 days"
   - This demonstrates the "live recompute from draft state" pattern — the forecast reads draft values, not original Salesforce values

5. **Test autosave**:
   - Make a change to an EndDate or Status field
   - Stop typing and wait ~1 second
   - An autosave message appears briefly at the top: "All changes saved"
   - The row's changes are now committed to Salesforce (in live org mode) or to the in-memory mock store (in mock mode)

## Optional: Manual exploration

If you'd like to create additional test data directly:

```bash
sf data query --query "SELECT Id FROM Account LIMIT 5"
```

Then use those Account Ids to create new Contract records via the UI or `sf data create record Contract Status='Activated' AccountId=<ID> EndDate=2025-04-15`.

## Data structure

Each Contract record has:
- `Status`: Picklist from the Salesforce org (e.g., "Activated", "Signed", "Draft", etc.)
- `EndDate`: Optional date field; null means "No End Date"
- `OwnerId`: Reference to the Contract's owner (User or Group)
- `AccountId`: Reference to the parent Account (required)

The renewal window algorithm buckets each Contract's EndDate relative to today:
- **Expired**: EndDate < today
- **0-30 days**: EndDate >= today and <= today + 30 days
- **31-90 days**: EndDate > today + 30 days and <= today + 90 days
- **91+ days**: EndDate > today + 90 days
- **No End Date**: EndDate is null
