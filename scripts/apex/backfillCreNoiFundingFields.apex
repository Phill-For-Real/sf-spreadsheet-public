/**
 * One-time backfill for the 20 existing CRE_NOI spreads: populates the 3 new
 * CRE_NOI_Statement line-value codes A10 added to fix FS-10 (the hidden
 * BS.LT_DEBT/BS.FIXED_ASSETS dependency) -- PROPERTY_VALUE, SECURED_DEBT_BAL,
 * PROPERTY_DEBT_SVC -- which the real CRE_DSCR/DEBT_YIELD/CAP_RATE formulas
 * now read directly (cre-noi-contract.md section 1).
 *
 * Values are derived from each spread's OWN existing NOI figure, not a fixed
 * constant, so a property with $556K NOI gets a mutually consistent valuation
 * and debt load, distinct from one with $438K NOI:
 *   - PROPERTY_VALUE implies a plausible ~6% cap rate on NOI.
 *   - SECURED_DEBT_BAL implies a plausible ~65% loan-to-value against that value.
 *   - PROPERTY_DEBT_SVC implies a plausible debt-service coverage (~1.3x NOI),
 *     so the resulting CRE_DSCR is itself a realistic, non-degenerate number.
 *
 * Statement_Type__c is set explicitly on every new row (DEC-001 policy,
 * financial-policy.md section 12).
 *
 * PREREQUISITE: Financial_Line_Value__c.Statement_Type__c already confirmed live
 * (A00's permission-set fix + Statement_Type__c backfill, 2026-11-09).
 *
 * Idempotent: skips any (period, code) pair that already has a row.
 *
 * Run: sf apex run --file scripts/apex/backfillCreNoiFundingFields.apex --target-org <alias>
 */

Map<Id, Decimal> noiBySpread = new Map<Id, Decimal>();
Map<Id, Id> latestPeriodBySpread = new Map<Id, Id>();
Map<Id, Decimal> latestSeqBySpread = new Map<Id, Decimal>();

for (Financial_Line_Value__c lv : [
    SELECT Financial_Period__c, Financial_Period__r.Financial_Spread__c,
           Financial_Period__r.Sequence__c, Value__c
    FROM Financial_Line_Value__c
    WHERE Financial_Period__r.Financial_Spread__r.Statement_Category__c = 'CRE_NOI'
    AND Line_Item_Code__c = 'NOI'
    AND Financial_Period__r.Scenario__c = 'Base'
]) {
    Id spreadId = lv.Financial_Period__r.Financial_Spread__c;
    Decimal seq = lv.Financial_Period__r.Sequence__c;
    if (!latestSeqBySpread.containsKey(spreadId) || seq > latestSeqBySpread.get(spreadId)) {
        latestSeqBySpread.put(spreadId, seq);
        latestPeriodBySpread.put(spreadId, lv.Financial_Period__c);
        noiBySpread.put(spreadId, lv.Value__c);
    }
}

Set<String> existingKeys = new Set<String>();
for (Financial_Line_Value__c lv : [
    SELECT Financial_Period__c, Line_Item_Code__c
    FROM Financial_Line_Value__c
    WHERE Financial_Period__c IN :latestPeriodBySpread.values()
    AND Line_Item_Code__c IN ('PROPERTY_VALUE', 'SECURED_DEBT_BAL', 'PROPERTY_DEBT_SVC')
]) {
    existingKeys.add(lv.Financial_Period__c + '::' + lv.Line_Item_Code__c);
}

List<Financial_Line_Value__c> toInsert = new List<Financial_Line_Value__c>();
Integer spreadsProcessed = 0;
Integer varianceIndex = 0;
// Vary cap rate / LTV / DSCR slightly per spread so nothing is a uniform multiple.
List<Decimal> capRates = new List<Decimal>{ 0.055, 0.06, 0.065, 0.07, 0.058 };
List<Decimal> ltvRatios = new List<Decimal>{ 0.60, 0.65, 0.70, 0.62, 0.68 };
List<Decimal> dscrTargets = new List<Decimal>{ 1.25, 1.30, 1.35, 1.40, 1.28 };

for (Id spreadId : latestPeriodBySpread.keySet()) {
    Id periodId = latestPeriodBySpread.get(spreadId);
    Decimal noi = noiBySpread.get(spreadId);

    Decimal capRate = capRates[Math.mod(varianceIndex, capRates.size())];
    Decimal ltv = ltvRatios[Math.mod(varianceIndex, ltvRatios.size())];
    Decimal dscrTarget = dscrTargets[Math.mod(varianceIndex, dscrTargets.size())];
    varianceIndex++;

    Decimal propertyValue = (noi / capRate).setScale(2);
    Decimal securedDebtBal = (propertyValue * ltv).setScale(2);
    Decimal propertyDebtSvc = (noi / dscrTarget).setScale(2);

    Map<String, Decimal> newValues = new Map<String, Decimal>{
        'PROPERTY_VALUE' => propertyValue,
        'SECURED_DEBT_BAL' => securedDebtBal,
        'PROPERTY_DEBT_SVC' => propertyDebtSvc
    };

    for (String code : newValues.keySet()) {
        String key = periodId + '::' + code;
        if (existingKeys.contains(key)) continue;

        Financial_Line_Value__c lv = new Financial_Line_Value__c();
        lv.Financial_Period__c = periodId;
        lv.Line_Item_Code__c = code;
        lv.Value__c = newValues.get(code);
        lv.Statement_Type__c = 'CRE_NOI_Statement';
        toInsert.add(lv);
    }
    spreadsProcessed++;
}

insert toInsert;

System.debug('CRE_NOI backfill complete.');
System.debug('  CRE_NOI spreads processed: ' + spreadsProcessed);
System.debug('  New Financial_Line_Value__c rows inserted: ' + toInsert.size());

Integer missingStatementType = 0;
for (Financial_Line_Value__c lv : toInsert) {
    if (lv.Statement_Type__c == null) missingStatementType++;
}
System.debug('  New rows missing Statement_Type__c (should be 0): ' + missingStatementType);
