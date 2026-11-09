/**
 * One-time backfill for the 20 existing Leveraged_Buyout spreads, now that the
 * schema from A06's lbo-loan-schedule-contract.md is live (Debt_Tranche__c, all
 * 15 fields, confirmed via sf sobject describe and a live Apex compile test
 * immediately before this script was written):
 *
 *   1. Insert one Debt_Tranche__c record per existing tranche (Revolver, TLA,
 *      TLB, Mezzanine -- wherever that spread already has a *_BEG_BAL line
 *      value), with contract terms DERIVED FROM each spread's own existing
 *      balance/interest figures (e.g. Interest_Margin__c ~= TLA_INTEREST /
 *      TLA_BEG_BAL), so the new Debt_Tranche__c row is consistent with data
 *      that already exists, not a disconnected arbitrary number.
 *   2. Populate 3 missing Financial_Line_Value__c codes: MEZZ_CASH_INTEREST,
 *      EXIT_TRANSACTION_COSTS, SPONSOR_OWNERSHIP_PERCENT. The last is stored as
 *      a decimal fraction (financial-policy.md's percentage convention) and is
 *      deliberately VARIED per spread, never a uniform 100% -- A06's whole
 *      SPONSOR_PROCEEDS fix this session exists specifically because the old
 *      code wrongly assumed 100% ownership always.
 *
 * Every new Financial_Line_Value__c row sets Statement_Type__c explicitly
 * (DEC-001 policy, financial-policy.md section 12).
 *
 * PREREQUISITE: the Financial_Spreading_* permission-set field-level-access fix
 * (2026-11-09) must already be deployed -- confirmed live immediately before
 * this script was written.
 *
 * Idempotent: Debt_Tranche__c insert is skipped per spread+tranche-type if a
 * row already exists; Financial_Line_Value__c insert is skipped per
 * period+code if a row already exists.
 *
 * Run: sf apex run --file scripts/apex/backfillLboDebtTranchesAndLineItems.apex --target-org <alias>
 */

Map<String, String> STATEMENT_TYPE_BY_CODE = new Map<String, String>{
    'MEZZ_CASH_INTEREST' => 'LBO_DebtSchedule',
    'EXIT_TRANSACTION_COSTS' => 'LBO_ReturnsWaterfall',
    'SPONSOR_OWNERSHIP_PERCENT' => 'LBO_ReturnsWaterfall'
};

// ---- Part 1: Debt_Tranche__c inserts, derived from each spread's own data ----

Map<Id, Map<String, Decimal>> tranchFiguresBySpread = new Map<Id, Map<String, Decimal>>();
Map<Id, String> spreadLabels = new Map<Id, String>();

for (Financial_Line_Value__c lv : [
    SELECT Financial_Period__r.Financial_Spread__c, Financial_Period__r.Financial_Spread__r.Spread_Label__c,
           Financial_Period__r.Sequence__c, Line_Item_Code__c, Value__c
    FROM Financial_Line_Value__c
    WHERE Financial_Period__r.Financial_Spread__r.Statement_Category__c = 'Leveraged_Buyout'
    AND Line_Item_Code__c IN (
        'REVOLVER_BEG_BAL', 'REVOLVER_INTEREST',
        'TLA_BEG_BAL', 'TLA_INTEREST', 'TLA_MANDATORY_AMORT',
        'TLB_BEG_BAL', 'TLB_INTEREST', 'TLB_MANDATORY_AMORT',
        'MEZZ_BEG_BAL', 'MEZZ_PIK_INTEREST'
    )
    AND Financial_Period__r.Scenario__c = 'Base'
    ORDER BY Financial_Period__r.Sequence__c ASC
]) {
    Id spreadId = lv.Financial_Period__r.Financial_Spread__c;
    spreadLabels.put(spreadId, lv.Financial_Period__r.Financial_Spread__r.Spread_Label__c);
    if (!tranchFiguresBySpread.containsKey(spreadId)) {
        tranchFiguresBySpread.put(spreadId, new Map<String, Decimal>());
    }
    // First period's value (earliest Sequence__c) for each code -- the entry-period figure.
    if (!tranchFiguresBySpread.get(spreadId).containsKey(lv.Line_Item_Code__c)) {
        tranchFiguresBySpread.get(spreadId).put(lv.Line_Item_Code__c, lv.Value__c);
    }
}

// Which spreads already have which Tranche_Type__c, so re-running is safe.
Set<String> existingTrancheKeys = new Set<String>();
for (Debt_Tranche__c dt : [SELECT Financial_Spread__c, Tranche_Type__c FROM Debt_Tranche__c]) {
    existingTrancheKeys.add(dt.Financial_Spread__c + '::' + dt.Tranche_Type__c);
}

List<Debt_Tranche__c> tranchesToInsert = new List<Debt_Tranche__c>();
Integer lboSpreadsProcessed = 0;

for (Id spreadId : tranchFiguresBySpread.keySet()) {
    Map<String, Decimal> f = tranchFiguresBySpread.get(spreadId);
    lboSpreadsProcessed++;

    // Revolver
    if (f.containsKey('REVOLVER_BEG_BAL') && f.get('REVOLVER_BEG_BAL') > 0
        && !existingTrancheKeys.contains(spreadId + '::Revolver')) {
        Decimal bal = f.get('REVOLVER_BEG_BAL');
        Decimal interest = f.containsKey('REVOLVER_INTEREST') ? f.get('REVOLVER_INTEREST') : bal * 0.08;
        Decimal allInRate = bal > 0 ? (interest / bal) : 0.08;
        Debt_Tranche__c dt = new Debt_Tranche__c();
        dt.Financial_Spread__c = spreadId;
        dt.Tranche_Type__c = 'Revolver';
        dt.Facility_Commitment__c = (bal * 2.5).setScale(2); // headroom above current draw
        dt.Original_Face__c = (bal * 2.5).setScale(2);
        dt.Reference_Rate__c = 'SOFR';
        dt.Reference_Rate_Value__c = 0.0525; // a plausible current SOFR print
        dt.Interest_Margin__c = Math.max(0.01, (allInRate - 0.0525)).setScale(4);
        dt.Interest_Floor__c = null; // revolvers typically float with no floor
        dt.Day_Count_Basis__c = 'Actual360';
        dt.Mandatory_Amortisation_Percent__c = null; // revolvers don't amortize on schedule
        dt.Cash_Sweep_Percent__c = 1.0; // revolver is conventionally paid down first, in full
        dt.Repayment_Priority__c = 1;
        dt.Minimum_Cash__c = (bal * 0.15).setScale(2);
        dt.Mezzanine_Cash_Interest_Flag__c = false;
        dt.Maturity_Date__c = Date.today().addYears(5);
        tranchesToInsert.add(dt);
    }

    // Term Loan A
    if (f.containsKey('TLA_BEG_BAL') && f.get('TLA_BEG_BAL') > 0
        && !existingTrancheKeys.contains(spreadId + '::TermLoanA')) {
        Decimal bal = f.get('TLA_BEG_BAL');
        Decimal interest = f.containsKey('TLA_INTEREST') ? f.get('TLA_INTEREST') : bal * 0.09;
        Decimal allInRate = bal > 0 ? (interest / bal) : 0.09;
        Decimal amort = f.containsKey('TLA_MANDATORY_AMORT') ? f.get('TLA_MANDATORY_AMORT') : bal * 0.05;
        Debt_Tranche__c dt = new Debt_Tranche__c();
        dt.Financial_Spread__c = spreadId;
        dt.Tranche_Type__c = 'TermLoanA';
        dt.Original_Face__c = (bal * 1.1).setScale(2); // ~10% already amortized by entry period
        dt.Reference_Rate__c = 'SOFR';
        dt.Reference_Rate_Value__c = 0.0525;
        dt.Interest_Margin__c = Math.max(0.015, (allInRate - 0.0525)).setScale(4);
        dt.Interest_Floor__c = 0.02;
        dt.Day_Count_Basis__c = 'Actual360';
        dt.Mandatory_Amortisation_Percent__c = (bal > 0 ? (amort / (bal * 1.1)) : 0.05).setScale(4);
        dt.Cash_Sweep_Percent__c = 0.75;
        dt.Repayment_Priority__c = 2;
        dt.Mezzanine_Cash_Interest_Flag__c = false;
        dt.Maturity_Date__c = Date.today().addYears(7);
        tranchesToInsert.add(dt);
    }

    // Term Loan B
    if (f.containsKey('TLB_BEG_BAL') && f.get('TLB_BEG_BAL') > 0
        && !existingTrancheKeys.contains(spreadId + '::TermLoanB')) {
        Decimal bal = f.get('TLB_BEG_BAL');
        Decimal interest = f.containsKey('TLB_INTEREST') ? f.get('TLB_INTEREST') : bal * 0.11;
        Decimal allInRate = bal > 0 ? (interest / bal) : 0.11;
        Decimal amort = f.containsKey('TLB_MANDATORY_AMORT') ? f.get('TLB_MANDATORY_AMORT') : bal * 0.01;
        Debt_Tranche__c dt = new Debt_Tranche__c();
        dt.Financial_Spread__c = spreadId;
        dt.Tranche_Type__c = 'TermLoanB';
        dt.Original_Face__c = (bal * 1.01).setScale(2); // TLB amortizes minimally (1%/yr convention)
        dt.Reference_Rate__c = 'SOFR';
        dt.Reference_Rate_Value__c = 0.0525;
        dt.Interest_Margin__c = Math.max(0.03, (allInRate - 0.0525)).setScale(4);
        dt.Interest_Floor__c = 0.02;
        dt.Day_Count_Basis__c = 'Actual360';
        dt.Mandatory_Amortisation_Percent__c = 0.01; // standard TLB 1%/year convention
        dt.Cash_Sweep_Percent__c = 0.5;
        dt.Repayment_Priority__c = 3;
        dt.Mezzanine_Cash_Interest_Flag__c = false;
        dt.Maturity_Date__c = Date.today().addYears(7);
        tranchesToInsert.add(dt);
    }

    // Mezzanine
    if (f.containsKey('MEZZ_BEG_BAL') && f.get('MEZZ_BEG_BAL') > 0
        && !existingTrancheKeys.contains(spreadId + '::Mezzanine')) {
        Decimal bal = f.get('MEZZ_BEG_BAL');
        // Mezzanine PIK rate implied by existing MEZZ_PIK_INTEREST, if present.
        Decimal pik = f.containsKey('MEZZ_PIK_INTEREST') ? f.get('MEZZ_PIK_INTEREST') : bal * 0.12;
        Decimal allInRate = bal > 0 ? (pik / bal) : 0.12;
        // Vary cash-pay vs. PIK-only by spread (not every mezz tranche has a cash component).
        Boolean hasCashComponent = Math.mod(Integer.valueOf(bal), 2) == 0;
        Debt_Tranche__c dt = new Debt_Tranche__c();
        dt.Financial_Spread__c = spreadId;
        dt.Tranche_Type__c = 'Mezzanine';
        dt.Original_Face__c = bal.setScale(2);
        dt.Reference_Rate__c = 'Fixed';
        dt.Reference_Rate_Value__c = null; // Fixed means no external reference rate to track
        dt.Interest_Margin__c = allInRate.setScale(4); // for Fixed, margin alone is the all-in rate
        dt.Interest_Floor__c = null;
        dt.Day_Count_Basis__c = 'Thirty360';
        dt.Mandatory_Amortisation_Percent__c = null; // mezz doesn't amortize on schedule
        dt.Cash_Sweep_Percent__c = 0.25;
        dt.Repayment_Priority__c = 4;
        dt.Mezzanine_Cash_Interest_Flag__c = hasCashComponent;
        dt.Maturity_Date__c = Date.today().addYears(8);
        tranchesToInsert.add(dt);
    }
}

insert tranchesToInsert;

// ---- Part 2: the 3 missing line-value codes ----

Map<Id, Id> latestPeriodBySpread = new Map<Id, Id>();
Map<Id, Decimal> latestSequenceBySpread = new Map<Id, Decimal>();
for (Financial_Line_Value__c lv : [
    SELECT Financial_Period__c, Financial_Period__r.Financial_Spread__c, Financial_Period__r.Sequence__c
    FROM Financial_Line_Value__c
    WHERE Financial_Period__r.Financial_Spread__r.Statement_Category__c = 'Leveraged_Buyout'
    AND Financial_Period__r.Scenario__c = 'Base'
]) {
    Id spreadId = lv.Financial_Period__r.Financial_Spread__c;
    Decimal seq = lv.Financial_Period__r.Sequence__c;
    if (!latestSequenceBySpread.containsKey(spreadId) || seq > latestSequenceBySpread.get(spreadId)) {
        latestSequenceBySpread.put(spreadId, seq);
        latestPeriodBySpread.put(spreadId, lv.Financial_Period__c);
    }
}

Set<String> existingLineValueKeys = new Set<String>();
for (Financial_Line_Value__c lv : [
    SELECT Financial_Period__c, Line_Item_Code__c
    FROM Financial_Line_Value__c
    WHERE Financial_Period__c IN :latestPeriodBySpread.values()
]) {
    existingLineValueKeys.add(lv.Financial_Period__c + '::' + lv.Line_Item_Code__c);
}

List<Financial_Line_Value__c> lineValuesToInsert = new List<Financial_Line_Value__c>();
Integer trancheIndex = 0;
// Deterministic, varied ownership percentages across the 20 spreads -- never a
// uniform 100%, since that was exactly the bug SPONSOR_PROCEEDS's fix corrected.
List<Decimal> ownershipCycle = new List<Decimal>{ 0.60, 0.70, 0.80, 0.55, 0.65, 0.75, 0.90, 0.68 };

for (Id spreadId : latestPeriodBySpread.keySet()) {
    Id periodId = latestPeriodBySpread.get(spreadId);
    Map<String, Decimal> f = tranchFiguresBySpread.containsKey(spreadId) ? tranchFiguresBySpread.get(spreadId) : new Map<String, Decimal>();

    Decimal mezzBal = f.containsKey('MEZZ_BEG_BAL') ? f.get('MEZZ_BEG_BAL') : 0;
    Boolean mezzHasCash = Math.mod(Integer.valueOf(mezzBal), 2) == 0;
    Decimal mezzCashInterest = (mezzHasCash && mezzBal > 0) ? (mezzBal * 0.03).setScale(2) : 0;

    Decimal ownership = ownershipCycle[Math.mod(trancheIndex, ownershipCycle.size())];
    trancheIndex++;

    Map<String, Decimal> newValues = new Map<String, Decimal>{
        'MEZZ_CASH_INTEREST' => mezzCashInterest,
        'EXIT_TRANSACTION_COSTS' => (f.containsKey('TLA_BEG_BAL') ? f.get('TLA_BEG_BAL') * 0.015 : 500000).setScale(2),
        'SPONSOR_OWNERSHIP_PERCENT' => ownership
    };

    for (String code : newValues.keySet()) {
        String key = periodId + '::' + code;
        if (existingLineValueKeys.contains(key)) continue;

        Financial_Line_Value__c lv = new Financial_Line_Value__c();
        lv.Financial_Period__c = periodId;
        lv.Line_Item_Code__c = code;
        lv.Value__c = newValues.get(code);
        lv.Statement_Type__c = STATEMENT_TYPE_BY_CODE.get(code);
        lineValuesToInsert.add(lv);
    }
}

insert lineValuesToInsert;

System.debug('LBO backfill complete.');
System.debug('  LBO spreads processed (tranche figures found): ' + lboSpreadsProcessed);
System.debug('  New Debt_Tranche__c records inserted: ' + tranchesToInsert.size());
System.debug('  New Financial_Line_Value__c rows inserted: ' + lineValuesToInsert.size());

Integer missingStatementType = 0;
for (Financial_Line_Value__c lv : lineValuesToInsert) {
    if (lv.Statement_Type__c == null) missingStatementType++;
}
System.debug('  New line-value rows missing Statement_Type__c (should be 0): ' + missingStatementType);

// Self-check: confirm no SPONSOR_OWNERSHIP_PERCENT value is the old buggy default of 1.0 (100%).
Integer fullOwnershipCount = [
    SELECT COUNT()
    FROM Financial_Line_Value__c
    WHERE Line_Item_Code__c = 'SPONSOR_OWNERSHIP_PERCENT' AND Value__c = 1.0
];
System.debug('  SPONSOR_OWNERSHIP_PERCENT rows at exactly 100% (should be 0, confirming varied ownership): ' + fullOwnershipCount);
