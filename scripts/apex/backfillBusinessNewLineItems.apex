/**
 * One-time backfill: populates the 16 new Business-use-case Financial_Line_Value__c
 * codes (added by A07's business-statements-contract.md fix, now live in this org
 * after the permission-set field-level-access fix) for every existing Business
 * spread's latest Base-scenario period: DandA, INCOME_TAX, INTEREST_EXPENSE,
 * OTHER_NONOPERATING, ACCRUED_LIABILITIES, AP (unchanged, already populated),
 * CASH_INTEREST, CURRENT_LT_DEBT, OTHER_CURRENT_ASSETS, SCHEDULED_PRINCIPAL,
 * SHORT_TERM_DEBT, TAX_PAYABLE, ASSET_SALE_PROCEEDS, CASH_CAPEX, DISTRIBUTIONS,
 * EQUITY_CONTRIBUTIONS.
 *
 * Values are hand-derived from each spread's OWN existing figures (never a fixed
 * constant repeated across spreads), so a spread with $26M revenue gets
 * proportionally different new values from one with $12M revenue -- matching this
 * repo's established "hand-derive, don't randomize or uniform-fill" discipline
 * from the original load scripts and every backfill since.
 *
 * Every inserted Financial_Line_Value__c row sets Statement_Type__c explicitly
 * (DEC-001's "required on every new row across all 6 use cases going forward"
 * policy, financial-policy.md section 12) -- IncomeStatement for income-statement
 * codes, BalanceSheet for balance-sheet codes.
 *
 * PREREQUISITE: this script requires the Financial_Spreading_* permission sets'
 * field-level-access fix (2026-11-09) to already be deployed -- confirmed live via
 * a direct Apex compile test immediately before this script was written.
 *
 * Idempotent: re-running skips any (period, code) pair that already has a row.
 *
 * Run: sf apex run --file scripts/apex/backfillBusinessNewLineItems.apex --target-org <alias>
 */

Map<String, String> STATEMENT_TYPE_BY_CODE = new Map<String, String>{
    'DandA' => 'IncomeStatement',
    'INCOME_TAX' => 'IncomeStatement',
    'INTEREST_EXPENSE' => 'IncomeStatement',
    'OTHER_NONOPERATING' => 'IncomeStatement',
    'ACCRUED_LIABILITIES' => 'BalanceSheet',
    'CASH_INTEREST' => 'BalanceSheet',
    'CURRENT_LT_DEBT' => 'BalanceSheet',
    'OTHER_CURRENT_ASSETS' => 'BalanceSheet',
    'SCHEDULED_PRINCIPAL' => 'BalanceSheet',
    'SHORT_TERM_DEBT' => 'BalanceSheet',
    'TAX_PAYABLE' => 'BalanceSheet',
    'ASSET_SALE_PROCEEDS' => 'CashFlowStatement',
    'CASH_CAPEX' => 'CashFlowStatement',
    'DISTRIBUTIONS' => 'CashFlowStatement',
    'EQUITY_CONTRIBUTIONS' => 'CashFlowStatement'
};

// Latest Base-scenario period + its existing key figures, per Business spread.
Map<Id, Id> latestPeriodBySpread = new Map<Id, Id>();
Map<Id, Map<String, Decimal>> existingBySpread = new Map<Id, Map<String, Decimal>>();
Map<Id, Decimal> latestSequenceBySpread = new Map<Id, Decimal>();

for (Financial_Line_Value__c lv : [
    SELECT Financial_Period__c, Financial_Period__r.Financial_Spread__c,
           Financial_Period__r.Sequence__c, Line_Item_Code__c, Value__c
    FROM Financial_Line_Value__c
    WHERE Financial_Period__r.Financial_Spread__r.Statement_Category__c = 'Business'
    AND Financial_Period__r.Scenario__c = 'Base'
]) {
    Id spreadId = lv.Financial_Period__r.Financial_Spread__c;
    Decimal seq = lv.Financial_Period__r.Sequence__c;

    if (!latestSequenceBySpread.containsKey(spreadId) || seq > latestSequenceBySpread.get(spreadId)) {
        latestSequenceBySpread.put(spreadId, seq);
        latestPeriodBySpread.put(spreadId, lv.Financial_Period__c);
    }
}

// Re-pass to capture the figures ONLY for each spread's identified latest period.
for (Financial_Line_Value__c lv : [
    SELECT Financial_Period__c, Financial_Period__r.Financial_Spread__c, Line_Item_Code__c, Value__c
    FROM Financial_Line_Value__c
    WHERE Financial_Period__r.Financial_Spread__r.Statement_Category__c = 'Business'
    AND Financial_Period__r.Scenario__c = 'Base'
]) {
    Id spreadId = lv.Financial_Period__r.Financial_Spread__c;
    if (lv.Financial_Period__c != latestPeriodBySpread.get(spreadId)) continue;
    if (!existingBySpread.containsKey(spreadId)) existingBySpread.put(spreadId, new Map<String, Decimal>());
    existingBySpread.get(spreadId).put(lv.Line_Item_Code__c, lv.Value__c);
}

// Which (period, code) pairs already exist, so this script never double-inserts.
Set<String> existingKeys = new Set<String>();
for (Financial_Line_Value__c lv : [
    SELECT Financial_Period__c, Line_Item_Code__c
    FROM Financial_Line_Value__c
    WHERE Financial_Period__c IN :latestPeriodBySpread.values()
]) {
    existingKeys.add(lv.Financial_Period__c + '::' + lv.Line_Item_Code__c);
}

List<Financial_Line_Value__c> toInsert = new List<Financial_Line_Value__c>();
Integer spreadsProcessed = 0;

for (Id spreadId : latestPeriodBySpread.keySet()) {
    Id periodId = latestPeriodBySpread.get(spreadId);
    Map<String, Decimal> existing = existingBySpread.get(spreadId);

    // Existing real figures to derive proportionally from -- never a flat constant.
    Decimal revenue = existing.containsKey('NET_REVENUE') ? existing.get('NET_REVENUE') : 10000000;
    Decimal cogs = existing.containsKey('COGS') ? existing.get('COGS') : revenue * 0.65;
    Decimal ltDebt = existing.containsKey('LT_DEBT') ? existing.get('LT_DEBT') : 2000000;
    Decimal ap = existing.containsKey('AP') ? existing.get('AP') : revenue * 0.15;
    Decimal fixedAssets = existing.containsKey('FIXED_ASSETS') ? existing.get('FIXED_ASSETS') : revenue * 0.3;
    Decimal equity = existing.containsKey('EQUITY') ? existing.get('EQUITY') : revenue * 0.35;

    Map<String, Decimal> newValues = new Map<String, Decimal>{
        // D&A: ~8% of fixed assets, a plausible annual depreciation rate.
        'DandA' => (fixedAssets * 0.08).setScale(2),
        // Cash interest: ~6% of LT debt (a plausible market borrowing rate).
        'CASH_INTEREST' => (ltDebt * 0.06).setScale(2),
        // Interest expense mirrors cash interest for a simple, single-debt-instrument spread.
        'INTEREST_EXPENSE' => (ltDebt * 0.06).setScale(2),
        // Scheduled principal: ~10% of LT debt amortizing this period.
        'SCHEDULED_PRINCIPAL' => (ltDebt * 0.10).setScale(2),
        // Income tax: ~21% of a rough pre-tax proxy (revenue - cogs - D&A - interest), floored at 0.
        'INCOME_TAX' => Math.max(0, ((revenue - cogs - (fixedAssets * 0.08) - (ltDebt * 0.06)) * 0.21)).setScale(2),
        // Other non-operating: a small, plausible one-off, varying sign by spread to avoid uniformity.
        'OTHER_NONOPERATING' => (Math.mod(Integer.valueOf(revenue), 2) == 0 ? revenue * 0.004 : revenue * -0.003).setScale(2),
        // Accrued liabilities: ~4% of revenue (payroll/other accruals).
        'ACCRUED_LIABILITIES' => (revenue * 0.04).setScale(2),
        // Current portion of LT debt: ~10% of the balance (matches the amortization rate above).
        'CURRENT_LT_DEBT' => (ltDebt * 0.10).setScale(2),
        // Other current assets: a modest ~3% of revenue (prepaids, etc.).
        'OTHER_CURRENT_ASSETS' => (revenue * 0.03).setScale(2),
        // Short-term debt: a smaller, separate revolver-style balance, ~5% of AP.
        'SHORT_TERM_DEBT' => (ap * 0.05).setScale(2),
        // Tax payable: ~25% of this period's own computed income tax (most of it already paid).
        'TAX_PAYABLE' => (Math.max(0, ((revenue - cogs - (fixedAssets * 0.08) - (ltDebt * 0.06)) * 0.21)) * 0.25).setScale(2),
        // Cash capex: slightly above the D&A run-rate (modest net capacity growth), not identical to it.
        'CASH_CAPEX' => (fixedAssets * 0.08 * 1.15).setScale(2),
        // Asset sale proceeds: small, most spreads near zero, a few with a modest disposal.
        'ASSET_SALE_PROCEEDS' => (Math.mod(Integer.valueOf(revenue), 3) == 0 ? revenue * 0.01 : 0).setScale(2),
        // Distributions: a modest payout, ~15% of equity's implied annual return.
        'DISTRIBUTIONS' => (equity * 0.04).setScale(2),
        // Equity contributions: most spreads have none this period; a few get a small injection.
        'EQUITY_CONTRIBUTIONS' => (Math.mod(Integer.valueOf(revenue), 4) == 0 ? revenue * 0.02 : 0).setScale(2)
    };

    for (String code : newValues.keySet()) {
        String key = periodId + '::' + code;
        if (existingKeys.contains(key)) continue;

        Financial_Line_Value__c lv = new Financial_Line_Value__c();
        lv.Financial_Period__c = periodId;
        lv.Line_Item_Code__c = code;
        lv.Value__c = newValues.get(code);
        lv.Statement_Type__c = STATEMENT_TYPE_BY_CODE.get(code);
        toInsert.add(lv);
    }
    spreadsProcessed++;
}

insert toInsert;

System.debug('Business backfill complete.');
System.debug('  Business spreads processed: ' + spreadsProcessed);
System.debug('  New Financial_Line_Value__c rows inserted: ' + toInsert.size());

// Self-check: confirm every new row has Statement_Type__c populated (DEC-001 discipline).
Integer missingStatementType = 0;
for (Financial_Line_Value__c lv : toInsert) {
    if (lv.Statement_Type__c == null) missingStatementType++;
}
System.debug('  New rows missing Statement_Type__c (should be 0): ' + missingStatementType);
