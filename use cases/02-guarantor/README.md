# Use Case: Guarantor Spread (Contact)

Exercises the Personal Financial Statement for an individual guarantor. Key Ratios is intentionally excluded from this category — none of its ratio formulas reference Personal Financial Statement codes, so it would only ever render blank.

**Reachable from the UI today**: Home page → "Guarantor" tile, or New Spread dialog → Contact → category is always "Guarantor" (no picker shown, it's the only option for a Contact).

## Before you start

```bash
sf project deploy start --source-dir force-app
sf org assign permset --name Spreadsheet_Workbench_Access
```

## 1. Create the Contact

Skip if you already have one. A Contact needs an Account in most orgs (depends on your org's Contact page layout/validation — if creation fails without one, create an Account first and pass its Id as `AccountId`).

```bash
sf data create record --sobject Contact --values "FirstName='Karen' LastName='Patel'"
```

Note the Id as `<CONTACT_ID>`.

## 2. Create the spread

```bash
sf data create record --sobject Financial_Spread__c --values \
  "Contact__c='<CONTACT_ID>' Spread_Label__c='Karen Patel - Guarantor PFS' Statement_Category__c='Guarantor' Status__c='Draft'"
```

Note the Id as `<SPREAD_ID>`.

## 3. Create a period

One period is enough — nothing on this statement type uses `PREV_PERIOD()`.

```bash
sf data create record --sobject Financial_Period__c --values \
  "Financial_Spread__c='<SPREAD_ID>' Period_Label__c='Current' Period_End_Date__c='2025-12-31' Period_Type__c='Historical' Sequence__c='1' Scenario__c='Base'"
```

Note the Id as `<PERIOD_ID>`.

## 4. Enter Personal Financial Statement values

Editable codes: `PFS_CASH`, `PFS_REAL_ESTATE`, `PFS_INVESTMENTS`, `PFS_MORTGAGES`, `PFS_OTHER_LIAB`. Calculated: `PFS_TOTAL_ASSETS`, `PFS_TOTAL_LIAB`, `PFS_NET_WORTH`.

```bash
sf data create record --sobject Financial_Line_Value__c --values \
  "Financial_Period__c='<PERIOD_ID>' Line_Item_Code__c='PFS_CASH' Value__c='85000'"
sf data create record --sobject Financial_Line_Value__c --values \
  "Financial_Period__c='<PERIOD_ID>' Line_Item_Code__c='PFS_REAL_ESTATE' Value__c='450000'"
sf data create record --sobject Financial_Line_Value__c --values \
  "Financial_Period__c='<PERIOD_ID>' Line_Item_Code__c='PFS_INVESTMENTS' Value__c='120000'"
sf data create record --sobject Financial_Line_Value__c --values \
  "Financial_Period__c='<PERIOD_ID>' Line_Item_Code__c='PFS_MORTGAGES' Value__c='280000'"
sf data create record --sobject Financial_Line_Value__c --values \
  "Financial_Period__c='<PERIOD_ID>' Line_Item_Code__c='PFS_OTHER_LIAB' Value__c='15000'"
```

## What to check in the app

Open the spread. Exactly **one** grid should render: **Personal Financial Statement**. No Key Ratios grid at all — this is correct, not a bug.

- `Total Assets` = 85,000 + 450,000 + 120,000 = **655,000**
- `Total Liabilities` = 280,000 + 15,000 = **295,000**
- `Net Worth` = 655,000 − 295,000 = **360,000**
- Line item labels use UK terminology: "Cash at Bank and in Hand" (not "Cash on Hand and in Banks").
- Toggle Common-size (%) view — "Cash at Bank and in Hand" should show as a % of Total Assets (≈13.0%).
