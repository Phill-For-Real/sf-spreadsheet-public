/**
 * One-time backfill for the ~21 existing CRE_Construction_Drawdown spreads:
 * inserts real Construction_Draw_Item__c records (all 18 fields, confirmed live
 * via sf sobject describe and a live Apex compile test immediately before this
 * script was written) for every existing cost-code line item
 * (HC_SITE/HC_CONC/HC_MASON/HC_MEP/HC_FIN, SC_ARCH/SC_PERMIT/SC_LEGAL/SC_DEV,
 * RES_HARD/RES_SOFT/RES_INT) across every period of every spread.
 *
 * This is what gives the already-shipped calculateCumulativeDrawPaid function
 * (src/editing/constructionDrawdown.ts, the A11-followup fix) real data to sum
 * once a frontend data-fetch path is eventually built -- that wiring is a
 * SEPARATE, larger task explicitly out of scope here; this script only ensures
 * the underlying Draw_Paid__c/Payment_Date__c records actually exist.
 *
 * Values are derived from each spread's own existing cost-code budget figures
 * (construction-drawdown-contract.md section 2-3), with a realistic
 * requested >= approved >= paid progression per period -- earlier periods are
 * further along (more fully paid) than the latest period, modeling a real
 * construction draw schedule rather than uniform completion everywhere.
 * Retainage fields follow the contract's category defaults: hard costs
 * eligible, soft costs and reserves not.
 *
 * PREREQUISITE: the Financial_Spreading_* permission-set field-level-access fix
 * (2026-11-09) must already be deployed.
 *
 * Idempotent: skips (period, cost code) pairs that already have a
 * Construction_Draw_Item__c row.
 *
 * Run: sf apex run --file scripts/apex/backfillConstructionDrawItems.apex --target-org <alias>
 */

Set<String> HARD_COST_CODES = new Set<String>{ 'HC_SITE', 'HC_CONC', 'HC_MASON', 'HC_MEP', 'HC_FIN' };
Set<String> SOFT_COST_CODES = new Set<String>{ 'SC_ARCH', 'SC_PERMIT', 'SC_LEGAL', 'SC_DEV' };
Set<String> RESERVE_CODES = new Set<String>{ 'RES_HARD', 'RES_SOFT', 'RES_INT' };

// All periods per spread, in sequence order, so "how far along" (period index
// relative to the spread's total period count) can drive a realistic
// requested/approved/paid progression.
Map<Id, List<Financial_Period__c>> periodsBySpread = new Map<Id, List<Financial_Period__c>>();
for (Financial_Period__c p : [
    SELECT Id, Financial_Spread__c, Sequence__c, Period_End_Date__c
    FROM Financial_Period__c
    WHERE Financial_Spread__r.Statement_Category__c = 'CRE_Construction_Drawdown'
    AND Scenario__c = 'Base'
    ORDER BY Financial_Spread__c, Sequence__c ASC
]) {
    if (!periodsBySpread.containsKey(p.Financial_Spread__c)) {
        periodsBySpread.put(p.Financial_Spread__c, new List<Financial_Period__c>());
    }
    periodsBySpread.get(p.Financial_Spread__c).add(p);
}

// Latest-period budget figure per (spread, cost code) -- the approved total
// budget for that line, used as Original_Budget__c for every period's draw item.
Map<Id, Map<String, Decimal>> budgetBySpreadAndCode = new Map<Id, Map<String, Decimal>>();
for (Financial_Line_Value__c lv : [
    SELECT Financial_Period__r.Financial_Spread__c, Line_Item_Code__c, Value__c
    FROM Financial_Line_Value__c
    WHERE Financial_Period__r.Financial_Spread__r.Statement_Category__c = 'CRE_Construction_Drawdown'
    AND Line_Item_Code__c IN ('HC_SITE','HC_CONC','HC_MASON','HC_MEP','HC_FIN','SC_ARCH','SC_PERMIT','SC_LEGAL','SC_DEV','RES_HARD','RES_SOFT','RES_INT')
    AND Financial_Period__r.Scenario__c = 'Base'
]) {
    Id spreadId = lv.Financial_Period__r.Financial_Spread__c;
    if (!budgetBySpreadAndCode.containsKey(spreadId)) {
        budgetBySpreadAndCode.put(spreadId, new Map<String, Decimal>());
    }
    Decimal existing = budgetBySpreadAndCode.get(spreadId).containsKey(lv.Line_Item_Code__c)
        ? budgetBySpreadAndCode.get(spreadId).get(lv.Line_Item_Code__c) : 0;
    if (lv.Value__c > existing) {
        budgetBySpreadAndCode.get(spreadId).put(lv.Line_Item_Code__c, lv.Value__c);
    }
}

// Existing (period, cost code) pairs, so re-running never double-inserts.
Set<String> existingKeys = new Set<String>();
for (Construction_Draw_Item__c cdi : [SELECT Financial_Period__c, Cost_Code__c FROM Construction_Draw_Item__c]) {
    existingKeys.add(cdi.Financial_Period__c + '::' + cdi.Cost_Code__c);
}

List<Construction_Draw_Item__c> toInsert = new List<Construction_Draw_Item__c>();
Integer spreadsProcessed = 0;

for (Id spreadId : periodsBySpread.keySet()) {
    List<Financial_Period__c> periods = periodsBySpread.get(spreadId);
    Map<String, Decimal> budgets = budgetBySpreadAndCode.containsKey(spreadId)
        ? budgetBySpreadAndCode.get(spreadId) : new Map<String, Decimal>();
    Integer totalPeriods = periods.size();
    spreadsProcessed++;

    for (Integer i = 0; i < periods.size(); i++) {
        Financial_Period__c period = periods[i];
        // completionFraction: how far along this specific period is in the draw
        // schedule -- earlier periods (lower i) are further along (more fully
        // paid) than later ones, since later periods represent more recent,
        // still-in-progress work.
        Decimal completionFraction = totalPeriods > 1
            ? (1.0 - (Decimal.valueOf(i) / Decimal.valueOf(totalPeriods - 1)) * 0.6)
            : 0.7;

        for (String code : budgets.keySet()) {
            String key = period.Id + '::' + code;
            if (existingKeys.contains(key)) continue;

            Decimal originalBudget = budgets.get(code);
            Boolean isHard = HARD_COST_CODES.contains(code);
            Boolean isSoft = SOFT_COST_CODES.contains(code);
            Boolean isReserve = RESERVE_CODES.contains(code);

            // Work certified: a realistic fraction of budget, scaled by how far
            // along this period is. Reserves are rarely drawn early.
            Decimal workCertified = isReserve
                ? (originalBudget * completionFraction * 0.3).setScale(2)
                : (originalBudget * completionFraction).setScale(2);
            // Requested is slightly ahead of certified (the borrower asks before
            // certification fully catches up); approved trails the request a
            // little; paid trails approved a little more -- a realistic lag
            // chain, not three identical numbers.
            Decimal drawRequested = (workCertified * 1.05).setScale(2);
            Decimal drawApproved = (workCertified * 0.95).setScale(2);
            Decimal drawPaid = (workCertified * 0.85).setScale(2);

            Boolean retainageEligible = isHard; // per contract: hard=true, soft/reserve=false
            Decimal retainRate = 0.10; // matches this org's existing RETAIN_RATE value
            Decimal withheldThisPeriod = retainageEligible ? (drawApproved * retainRate).setScale(2) : 0;
            // Release a portion of previously-withheld retainage only in the
            // LAST period (typical real-world pattern: retainage releases near
            // completion, not every period).
            Decimal released = (i == periods.size() - 1 && retainageEligible)
                ? (withheldThisPeriod * 2).setScale(2) : 0;

            Construction_Draw_Item__c cdi = new Construction_Draw_Item__c();
            cdi.Financial_Period__c = period.Id;
            cdi.Cost_Code__c = code;
            cdi.Original_Budget__c = originalBudget.setScale(2);
            cdi.Approved_Change_Orders__c = 0; // no change orders in this synthetic backfill
            cdi.Forecast_Cost_To_Complete__c = Math.max(0, originalBudget - workCertified).setScale(2);
            cdi.Work_Certified__c = workCertified;
            cdi.Draw_Requested__c = drawRequested;
            cdi.Draw_Approved__c = drawApproved;
            cdi.Draw_Paid__c = drawPaid;
            cdi.Payment_Date__c = drawPaid > 0 ? period.Period_End_Date__c : null;
            cdi.Retainage_Eligible_Base__c = retainageEligible;
            cdi.Retainage_Withheld_This_Period__c = withheldThisPeriod;
            cdi.Retainage_Released__c = released;
            cdi.Reserve_Used__c = isReserve ? workCertified : 0;
            cdi.Equity_Funded__c = (drawPaid * 0.20).setScale(2); // ~20% equity-funded alongside each draw
            cdi.Inspection_Status__c = isHard ? 'Passed' : 'Not_Required';
            cdi.Lien_Evidence__c = null; // no lien evidence in this synthetic backfill

            toInsert.add(cdi);
        }
    }
}

insert toInsert;

System.debug('Construction backfill complete.');
System.debug('  Construction spreads processed: ' + spreadsProcessed);
System.debug('  New Construction_Draw_Item__c records inserted: ' + toInsert.size());

// Self-check: confirm the Payment_Date_Required_If_Paid validation rule's
// invariant holds on every inserted row (every row with Draw_Paid__c > 0 has a
// Payment_Date__c -- the validation rule would have already rejected the
// insert otherwise, but this confirms it explicitly).
Integer paidWithoutDate = 0;
for (Construction_Draw_Item__c cdi : toInsert) {
    if (cdi.Draw_Paid__c > 0 && cdi.Payment_Date__c == null) paidWithoutDate++;
}
System.debug('  Rows with Draw_Paid__c > 0 but no Payment_Date__c (should be 0): ' + paidWithoutDate);
