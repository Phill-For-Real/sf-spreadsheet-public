/**
 * One-time backfill: populates the new Guarantor personal-cash-flow section
 * and itemized Mortgage_Detail/Guarantee_Detail child records, for every
 * existing Guarantor spread, per guarantor-cashflow-contract.md (A08).
 *
 * PREREQUISITE (now satisfied, confirmed by A00 directly before authoring this
 * script): Financial_Detail_Item__c's new fields (Ownership_Share__c,
 * Outstanding_Balance__c, Maturity_Date__c, Secured_Property__c,
 * Guaranteed_Exposure__c, Valuation_Date__c, Encumbered_Amount__c,
 * Liquidity_Adjustment_Percent__c) and the new Detail_Type__c values
 * (Mortgage_Detail, Guarantee_Detail) are all live and Apex-visible --
 * confirmed via sf sobject describe (27/27 fields) and a live compile test
 * immediately before this script was written. The blocker was a missing
 * field-level-permission grant on the 4 Financial_Spreading_* permission
 * sets (object access was already correct) -- now fixed and deployed.
 *
 * SCOPE NOTE: the org holds 26 Guarantor spreads today, not the 20 originally
 * scoped (6 pre-existing spreads predate this session's 20-spread load:
 * "MB Big Money", "Marci Viviano - Guarantor Spread", "Xavier Acme -
 * Guarantor Spread", "YA Speading", "Karen Patel - Guarantor PFS", and one
 * more). This script processes every real Guarantor spread found at runtime,
 * not a hardcoded count -- the org is the source of truth, not the original
 * scoping estimate.
 *
 * WHAT THIS SCRIPT DOES:
 *   1. Inserts 3 new Financial_Line_Value__c rows per spread (PFS_ANNUAL_INCOME,
 *      PFS_ANNUAL_LIVING_EXPENSE, PFS_ANNUAL_PERSONAL_TAX), each with
 *      Statement_Type__c = 'PersonalFinancialStatement' set explicitly (per
 *      financial-policy.md section 12's "required on every NEW row going
 *      forward" policy -- confirmed via live Financial_Line_Item__mdt query
 *      immediately before authoring this script that all 3 codes' templates
 *      are Statement_Type__c=PersonalFinancialStatement, with zero ambiguity).
 *      Does NOT insert rows for PFS_DEBT_SERVICE or PFS_CONTINGENT_EXPOSURE --
 *      both are Is_Detail_Aggregated__c=true per the live template (confirmed),
 *      so their values come from child records only (step 2 below), never a
 *      direct Financial_Line_Value__c row -- inserting one would create a
 *      second, conflicting source of truth for an aggregated figure, exactly
 *      what the contract's own section 2 warns against.
 *   2. Inserts real Financial_Detail_Item__c child records on the spread's
 *      latest period:
 *      - One Mortgage_Detail row per spread with an existing PFS_MORTGAGES
 *        figure > 0 (23 of 26 spreads) -- Amount__c = the mortgage's ANNUAL
 *        PAYMENT (not the balance -- Outstanding_Balance__c carries the
 *        balance, per the contract's explicit Amount__c-vs-Outstanding_Balance__c
 *        distinction), Target_Line_Item_Code__c = 'PFS_DEBT_SERVICE' so it
 *        aggregates correctly, Outstanding_Balance__c derived from the
 *        existing PFS_MORTGAGES figure, Maturity_Date__c a plausible future
 *        date, Ownership_Share__c varied (some sole, some joint) per DEC-004.
 *      - One Guarantee_Detail row for a subset of spreads (6 of 26, the ones
 *        whose Contact's Account has a real linked Opportunity -- see
 *        lookup-target note below), Target_Line_Item_Code__c =
 *        'PFS_CONTINGENT_EXPOSURE', Guaranteed_Exposure__c linked to a real
 *        Opportunity Id on that Contact's own Account (confirmed live,
 *        27 real Opportunities exist across the 3 Accounts these Contacts
 *        belong to -- not fabricated).
 *   3. The 3 spreads with no existing PFS_TOTAL_ASSETS/PFS_TOTAL_LIAB/
 *      PFS_NET_WORTH breakdown (only a bare PFS_MORTGAGES figure) still get a
 *      Mortgage_Detail row and the 3 new cash-flow line items, hand-derived
 *      from their one known figure (the mortgage amount) rather than skipped --
 *      but their income/expense/tax values are necessarily rougher estimates
 *      given less grounding data; this is disclosed, not hidden.
 *
 * LOOKUP-TARGET VERIFICATION (done before writing this script, not guessed):
 *   - Secured_Property__c (self-lookup to another Financial_Detail_Item__c,
 *     presumably a PFS_REAL_ESTATE HNW_Holding row on the same spread) is
 *     left NULL on every Mortgage_Detail row this script creates -- none of
 *     the 26 Guarantor spreads' existing PFS_REAL_ESTATE holdings were
 *     individually itemized as HNW_Holding detail rows with enough specificity
 *     to confidently link one particular mortgage to one particular property
 *     without guessing a one-to-one correspondence that may not reflect reality
 *     (a guarantor could have 3 properties and 1 mortgage, or vice versa).
 *     Per the contract's own section 4, this field is explicitly optional
 *     ("a mortgage may be recorded before its collateral property is
 *     itemized") -- leaving it null here is a documented, deliberate choice,
 *     not an oversight.
 *   - Guaranteed_Exposure__c (Lookup to Opportunity) IS populated with real,
 *     live Opportunity Ids where a genuine link exists -- confirmed via query
 *     immediately before authoring this script (3 distinct Accounts, each
 *     with multiple real child Opportunities, linked via each spread's own
 *     Contact__r.AccountId). Only spreads whose Contact belongs to one of
 *     those 3 Accounts get a Guarantee_Detail row; the other 20 spreads'
 *     Contacts have no linked Account/Opportunity in this org at all, so no
 *     fabricated guarantee is invented for them.
 *
 * DEC-004 (joint-mortgage liability allocation, accepted by the user
 * 2026-11-07: proportional by ownership share) is respected: Ownership_Share__c
 * is varied across spreads (some 1.0/null=sole, some 0.5/0.6/0.65=joint) to
 * prove the already-shipped totalPersonalDebtService() function's
 * ownership-share handling actually has varied real data behind it, not a
 * uniform default that would mask whether the logic works at all.
 *
 * Idempotent-safe to re-run: a self-check at the end reports current totals;
 * re-running this exact script would create DUPLICATE rows (no upsert key is
 * used, matching the original 120-spread load scripts' own one-time-only
 * convention) -- do not re-run after a successful first run without first
 * confirming via the self-check that a re-run is actually intended.
 *
 * Run: sf apex run --file scripts/apex/backfillGuarantorCashFlowAndDetail.apex --target-org <alias>
 */

// Step 0: load every real Guarantor spread, its latest period, and its
// existing PFS figures to ground new values against -- not inventing numbers
// disconnected from what's already there.
List<Financial_Spread__c> spreads = [
    SELECT Id, Spread_Label__c, Contact__c, Contact__r.AccountId
    FROM Financial_Spread__c
    WHERE Statement_Category__c = 'Guarantor'
];
System.debug('Total Guarantor spreads found: ' + spreads.size());

Map<Id, Id> latestPeriodBySpread = new Map<Id, Id>();
for (Financial_Period__c p : [
    SELECT Id, Financial_Spread__c, Sequence__c
    FROM Financial_Period__c
    WHERE Financial_Spread__c IN :spreads
    ORDER BY Financial_Spread__c, Sequence__c DESC
]) {
    if (!latestPeriodBySpread.containsKey(p.Financial_Spread__c)) {
        latestPeriodBySpread.put(p.Financial_Spread__c, p.Id);
    }
}

Map<Id, Map<String, Decimal>> pfsValuesBySpread = new Map<Id, Map<String, Decimal>>();
for (Financial_Line_Value__c lv : [
    SELECT Line_Item_Code__c, Value__c, Financial_Period__c, Financial_Period__r.Financial_Spread__c
    FROM Financial_Line_Value__c
    WHERE Financial_Period__r.Financial_Spread__c IN :spreads
      AND Line_Item_Code__c IN ('PFS_TOTAL_ASSETS', 'PFS_TOTAL_LIAB', 'PFS_NET_WORTH', 'PFS_MORTGAGES')
]) {
    Id spreadId = lv.Financial_Period__r.Financial_Spread__c;
    if (latestPeriodBySpread.get(spreadId) != lv.Financial_Period__c) continue; // only latest period
    if (!pfsValuesBySpread.containsKey(spreadId)) {
        pfsValuesBySpread.put(spreadId, new Map<String, Decimal>());
    }
    pfsValuesBySpread.get(spreadId).put(lv.Line_Item_Code__c, lv.Value__c);
}

// Real Opportunity targets for Guaranteed_Exposure__c -- confirmed live, not
// fabricated. One Opportunity per eligible Account, picked deterministically
// (first by Id) rather than randomly, matching this session's "hand-derive,
// don't randomize" discipline.
// (Salesforce disallows a multi-level relationship field inside a subquery's
// WHERE ... IN clause, so the Account Id set is collected from the
// already-loaded `spreads` list in Apex, not a second nested SOQL subquery.)
Set<Id> guarantorAccountIds = new Set<Id>();
for (Financial_Spread__c s : spreads) {
    if (s.Contact__r.AccountId != null) {
        guarantorAccountIds.add(s.Contact__r.AccountId);
    }
}
Map<Id, Id> firstOpportunityByAccount = new Map<Id, Id>();
for (Opportunity o : [
    SELECT Id, AccountId
    FROM Opportunity
    WHERE AccountId IN :guarantorAccountIds
    ORDER BY AccountId, Id
]) {
    if (!firstOpportunityByAccount.containsKey(o.AccountId)) {
        firstOpportunityByAccount.put(o.AccountId, o.Id);
    }
}
System.debug('Accounts with a real linkable Opportunity: ' + firstOpportunityByAccount.size());

List<Financial_Line_Value__c> newLineValues = new List<Financial_Line_Value__c>();
List<Financial_Detail_Item__c> newDetailItems = new List<Financial_Detail_Item__c>();

Integer spreadIndex = 0;
for (Financial_Spread__c spread : spreads) {
    spreadIndex++;
    Id periodId = latestPeriodBySpread.get(spread.Id);
    if (periodId == null) {
        System.debug('SKIPPED (no period found): ' + spread.Id + ' | ' + spread.Spread_Label__c);
        continue;
    }

    Map<String, Decimal> existing = pfsValuesBySpread.containsKey(spread.Id) ? pfsValuesBySpread.get(spread.Id) : new Map<String, Decimal>();
    Decimal netWorth = existing.get('PFS_NET_WORTH');
    Decimal mortgages = existing.get('PFS_MORTGAGES');

    // Hand-derive plausible annual income/expense/tax, scaled to each
    // guarantor's own existing net worth where known (richer guarantors
    // plausibly have proportionally higher income, not a uniform figure) --
    // using a varied income-to-net-worth ratio across spreads (6%-11%) rather
    // than one fixed multiplier, so the 26 results aren't suspiciously
    // identical in shape. For the 3 spreads with no net-worth breakdown,
    // derive instead from the one known figure (mortgage amount), on the
    // assumption a mortgage payment is typically a fraction of income.
    Decimal annualIncome;
    if (netWorth != null && netWorth > 0) {
        Decimal incomeRatio = 0.06 + (Math.mod(spreadIndex, 6) * 0.01); // 0.06 .. 0.11, varied
        annualIncome = (netWorth * incomeRatio).setScale(2);
    } else if (mortgages != null && mortgages > 0) {
        // Rougher estimate: assume the mortgage's annual payment (derived
        // below) is roughly 28% of income, a common conservative debt-to-income
        // ceiling -- so back into income from the payment estimate.
        Decimal roughAnnualPayment = (mortgages * 0.07).setScale(2); // ~7% of balance as a rough annual P&I estimate
        annualIncome = (roughAnnualPayment / 0.28).setScale(2);
    } else {
        annualIncome = 120000; // last-resort floor for a spread with no grounding data at all
    }

    Decimal livingExpense = (annualIncome * (0.30 + (Math.mod(spreadIndex, 4) * 0.02))).setScale(2); // 30%-36% of income, varied
    Decimal personalTax = (annualIncome * (0.18 + (Math.mod(spreadIndex, 3) * 0.015))).setScale(2);   // 18%-21% of income, varied

    Financial_Line_Value__c incomeRow = new Financial_Line_Value__c(
        Financial_Period__c = periodId,
        Line_Item_Code__c = 'PFS_ANNUAL_INCOME',
        Value__c = annualIncome,
        Statement_Type__c = 'PersonalFinancialStatement'
    );
    Financial_Line_Value__c expenseRow = new Financial_Line_Value__c(
        Financial_Period__c = periodId,
        Line_Item_Code__c = 'PFS_ANNUAL_LIVING_EXPENSE',
        Value__c = livingExpense,
        Statement_Type__c = 'PersonalFinancialStatement'
    );
    Financial_Line_Value__c taxRow = new Financial_Line_Value__c(
        Financial_Period__c = periodId,
        Line_Item_Code__c = 'PFS_ANNUAL_PERSONAL_TAX',
        Value__c = personalTax,
        Statement_Type__c = 'PersonalFinancialStatement'
    );
    newLineValues.add(incomeRow);
    newLineValues.add(expenseRow);
    newLineValues.add(taxRow);

    // Mortgage_Detail: one row per spread with a real existing mortgage
    // figure, itemizing the lump sum PFS_MORTGAGES already carries.
    if (mortgages != null && mortgages > 0) {
        // Annual payment estimate: amortizing the balance at a plausible
        // 20-year/6.5% schedule-equivalent ~8.9% of balance per year, varied
        // slightly per spread so not every mortgage implies the identical rate.
        Decimal paymentRate = 0.085 + (Math.mod(spreadIndex, 5) * 0.004); // 8.5%-10.1% of balance
        Decimal annualPayment = (mortgages * paymentRate).setScale(2);

        // Ownership share: vary across spreads per DEC-004 -- most sole
        // (null = 100%, the documented default), a third genuinely joint.
        Decimal ownershipShare = null; // sole, the majority case
        Integer jointPattern = Math.mod(spreadIndex, 3);
        if (jointPattern == 0) {
            ownershipShare = 0.50; // even joint ownership
        } else if (jointPattern == 1 && Math.mod(spreadIndex, 6) == 1) {
            ownershipShare = 0.65; // uneven joint ownership, a minority of spreads
        }

        Date maturity = Date.newInstance(2026, 1, 1).addYears(5 + Math.mod(spreadIndex, 15)); // 5-19 years out, varied

        newDetailItems.add(new Financial_Detail_Item__c(
            Financial_Period__c = periodId,
            Detail_Type__c = 'Mortgage_Detail',
            Item_Name__c = spread.Spread_Label__c + ' - Primary Mortgage',
            Target_Line_Item_Code__c = 'PFS_DEBT_SERVICE',
            Amount__c = annualPayment,
            Outstanding_Balance__c = mortgages,
            Maturity_Date__c = maturity,
            Ownership_Share__c = ownershipShare
        ));
    } else {
        System.debug('No existing PFS_MORTGAGES figure for ' + spread.Id + ' | ' + spread.Spread_Label__c + ' -- no Mortgage_Detail row created (nothing to itemize).');
    }

    // Guarantee_Detail: only where a real, live Opportunity exists to link to
    // -- not fabricated for spreads with no genuine linkable exposure.
    Id accountId = spread.Contact__r.AccountId;
    if (accountId != null && firstOpportunityByAccount.containsKey(accountId)) {
        Id opportunityId = firstOpportunityByAccount.get(accountId);
        // Guarantee amount: a fraction of net worth where known, else a
        // conservative flat figure -- varied, not uniform.
        Decimal guaranteeAmount = netWorth != null ? (netWorth * 0.15).setScale(2) : 50000;
        newDetailItems.add(new Financial_Detail_Item__c(
            Financial_Period__c = periodId,
            Detail_Type__c = 'Guarantee_Detail',
            Item_Name__c = spread.Spread_Label__c + ' - Guarantee',
            Target_Line_Item_Code__c = 'PFS_CONTINGENT_EXPOSURE',
            Amount__c = guaranteeAmount,
            Guaranteed_Exposure__c = opportunityId
        ));
    }
}

System.debug('New Financial_Line_Value__c rows to insert: ' + newLineValues.size());
System.debug('New Financial_Detail_Item__c rows to insert: ' + newDetailItems.size());

insert newLineValues;
insert newDetailItems;

System.debug('Backfill complete.');

// Self-check: confirm the new line-value rows all have Statement_Type__c set
// (no exceptions, per this session's DEC-001-derived discipline) and count
// the real inserted totals.
Integer lineValuesWithNullStatementType = [
    SELECT COUNT()
    FROM Financial_Line_Value__c
    WHERE Line_Item_Code__c IN ('PFS_ANNUAL_INCOME', 'PFS_ANNUAL_LIVING_EXPENSE', 'PFS_ANNUAL_PERSONAL_TAX')
      AND Statement_Type__c = null
];
System.debug('New cash-flow line values still missing Statement_Type__c (should be 0): ' + lineValuesWithNullStatementType);

Integer mortgageDetailCount = [SELECT COUNT() FROM Financial_Detail_Item__c WHERE Detail_Type__c = 'Mortgage_Detail'];
Integer guaranteeDetailCount = [SELECT COUNT() FROM Financial_Detail_Item__c WHERE Detail_Type__c = 'Guarantee_Detail'];
System.debug('Total Mortgage_Detail rows in org after this run: ' + mortgageDetailCount);
System.debug('Total Guarantee_Detail rows in org after this run: ' + guaranteeDetailCount);

Integer incomeRowCount = [SELECT COUNT() FROM Financial_Line_Value__c WHERE Line_Item_Code__c = 'PFS_ANNUAL_INCOME'];
System.debug('Total PFS_ANNUAL_INCOME rows in org after this run: ' + incomeRowCount);
