/**
 * One-time backfill: sets Financial_Line_Value__c.Statement_Type__c on every
 * existing row, implementing DEC-001's accepted resolution (Option 2,
 * independent figures) for the confirmed INV_RAW/INV_WIP/INV_FG collision
 * between the Asset_Based_Lending use case's two statement types,
 * BorrowingBaseCertificate and ABL_NOLV_Waterfall.
 *
 * UPDATE (post-A06/A07 domain work): a second, genuinely different kind of
 * multi-template code was found when this script was first run against the
 * live org -- EBITDA now has a template on BOTH IncomeStatement (Business,
 * A07) and LBO_CashFlow (Leveraged_Buyout, A06's "Adjusted EBITDA", which
 * predates this session). Unlike INV_RAW/INV_WIP/INV_FG, this is NOT a true
 * collision requiring a default-attribution/data-loss tradeoff -- a spread's
 * Statement_Category__c always uniquely determines which ONE of the two
 * EBITDA templates it could ever have rendered against (Business spreads
 * never show LBO_CashFlow; Leveraged_Buyout spreads never show
 * IncomeStatement), so the correct Statement_Type__c is always resolvable
 * with zero ambiguity and zero data loss once the subject's use case is
 * considered.
 *
 * Spread_Subject_Mapping__mdt was considered for this resolution and rejected
 * as too coarse: it maps only Account/Contact/Location -> candidate statement
 * types, and Business and Leveraged_Buyout are BOTH Account-subject, so it
 * cannot distinguish them (confirmed, schema-inventory.md SC-014 -- the
 * finer use-case-to-statement-type narrowing lives only in the client-side
 * statementTypeNarrowing.ts, not in any queryable Salesforce metadata).
 * Below instead hardcodes the real, stable, already-documented use-case ->
 * statement-type mapping (FINANCIAL_SPREADING_FIELDS.md's own structure,
 * confirmed multiple times this session) -- the simplest correct resolution
 * available, generalizing beyond EBITDA to any current or future
 * multi-template code.
 *
 * ============================================================================
 * PERMANENT DATA-LOSS DISCLOSURE -- read before running, and keep this comment
 * attached to this script indefinitely. Do not delete it when this script is
 * later archived or superseded.
 * ============================================================================
 *
 * Until this backfill runs, every Financial_Line_Value__c row for codes
 * INV_RAW, INV_WIP, and INV_FG on an Asset_Based_Lending spread was reachable
 * from BOTH the Borrowing Base Certificate grid and the ABL NOLV Waterfall
 * grid, because the row was keyed only on (Financial_Period__c,
 * Line_Item_Code__c) -- Statement_Type__c did not exist as a column at all.
 * If an analyst ever entered a value on the BBC grid and a DIFFERENT value on
 * the NOLV grid, for the same period and the same one of these three codes,
 * the second write silently overwrote the first. There was no warning, no
 * error, and no audit trail of the earlier figure.
 *
 * THE PRACTICAL CONSEQUENCE: for any ABL spread where both grids were ever
 * edited for the same period and the same code, the value currently stored
 * reflects whichever grid was edited LAST. If the two statements' figures
 * ever genuinely differed before this bug was fixed -- which is exactly the
 * real-world case DEC-001 exists to support, since a going-concern book
 * inventory figure and a distressed-liquidation appraisal figure are
 * routinely different numbers -- the other grid's ORIGINAL, now-overwritten
 * figure IS NOT RECOVERABLE BY THIS OR ANY SCRIPT. There is no deleted-row
 * history, no field-history tracking enabled on this object, and no other
 * record anywhere in this org that captured the discarded number. This
 * script cannot reconstruct what was lost; nothing can.
 *
 * WHAT THIS SCRIPT DOES INSTEAD (per financial-policy.md section 12, steps 1-3,
 * and DEC-001's own "Decision made" section):
 *   1. For every existing INV_RAW/INV_WIP/INV_FG row on an Asset_Based_Lending
 *      spread, set Statement_Type__c = 'BorrowingBaseCertificate'. This is a
 *      DEFAULT ATTRIBUTION, not a claim that the stored figure was always the
 *      BBC's own number -- it is simply the more defensible of two arbitrary
 *      choices, justified by Spread_Subject_Mapping__mdt's own Sort_Order__c
 *      already treating BorrowingBaseCertificate as the first/primary
 *      statement an analyst encounters for this use case (confirmed,
 *      schema-inventory.md SC-014).
 *   2. This script does NOT create a matching ABL_NOLV_Waterfall row with a
 *      copied value. The NOLV Waterfall's figure for that period and code is
 *      left absent (no row), to be re-entered by an analyst who understands
 *      it may now differ from the BBC figure. Flag these periods for mandatory
 *      analyst re-entry -- do not assume the absence means "the value is
 *      genuinely zero."
 *   3. Every other Financial_Line_Value__c row in the org -- i.e. every code
 *      other than these 3 on an Asset_Based_Lending spread, and every row for
 *      every other use case -- is unambiguous (confirmed, no other
 *      (Statement_Type__c, Code__c) collision exists anywhere in the 209
 *      deployed Financial_Line_Item__mdt rows) and is backfilled here too,
 *      with its one obvious correct Statement_Type__c, with zero data loss
 *      and zero ambiguity. This is the "every row in the org," not
 *      ABL-only, scope financial-policy.md section 12 requires.
 *
 * PREREQUISITE: Financial_Line_Value__c.Statement_Type__c
 * (force-app/main/default/objects/Financial_Line_Value__c/fields/Statement_Type__c.field-meta.xml)
 * must already be deployed to the target org before this script is run.
 * Deploying that field and running this script both require separate,
 * explicit user authority -- as of this script's authorship neither has been
 * granted; this is prepared source only, not executed.
 *
 * Idempotent: re-running after a partial or complete prior run is safe. Every
 * assignment below is a plain, deterministic overwrite to the SAME target
 * value every time -- re-running never re-triggers the one-time ambiguous
 * default-attribution step for a row that already has a non-null
 * Statement_Type__c from the colliding-code branch, and never duplicates a
 * row.
 *
 * Run: sf apex run --file scripts/apex/backfillLineValueStatementType.apex --target-org <alias>
 */

Set<String> COLLIDING_CODES = new Set<String>{ 'INV_RAW', 'INV_WIP', 'INV_FG' };

// The real, stable use-case -> statement-type universe, per
// FINANCIAL_SPREADING_FIELDS.md (confirmed this session, not re-derived).
// Used only to disambiguate a code that has more than one template, by
// intersecting its candidate statement types with what the row's own
// Statement_Category__c could ever render.
Map<String, Set<String>> statementTypesByCategory = new Map<String, Set<String>>{
    'Business' => new Set<String>{ 'IncomeStatement', 'BalanceSheet', 'CashFlowStatement', 'KeyRatios' },
    'Guarantor' => new Set<String>{ 'PersonalFinancialStatement' },
    'Leveraged_Buyout' => new Set<String>{ 'LBO_CashFlow', 'LBO_DebtSchedule', 'LBO_ReturnsWaterfall' },
    'Asset_Based_Lending' => new Set<String>{ 'BorrowingBaseCertificate', 'ABL_NOLV_Waterfall' },
    'CRE_NOI' => new Set<String>{ 'CRE_NOI_Statement', 'KeyRatios' },
    'CRE_Construction_Drawdown' => new Set<String>{ 'CRE_Construction_Drawdown' }
};

// Map every (Statement_Type__c, Code__c) pair from the deployed template layer,
// so every non-colliding code's unambiguous Statement_Type__c can be looked up
// directly instead of re-deriving use-case-to-statement-type logic here.
Map<String, String> statementTypeByCode = new Map<String, String>();
Map<String, Set<String>> statementTypesByCode = new Map<String, Set<String>>();
Set<String> codesWithMultipleStatementTypes = new Set<String>();
for (Financial_Line_Item__mdt template : [
    SELECT Code__c, Statement_Type__c
    FROM Financial_Line_Item__mdt
]) {
    if (!statementTypesByCode.containsKey(template.Code__c)) {
        statementTypesByCode.put(template.Code__c, new Set<String>());
    }
    statementTypesByCode.get(template.Code__c).add(template.Statement_Type__c);

    if (statementTypeByCode.containsKey(template.Code__c) &&
        statementTypeByCode.get(template.Code__c) != template.Statement_Type__c) {
        codesWithMultipleStatementTypes.add(template.Code__c);
    } else {
        statementTypeByCode.put(template.Code__c, template.Statement_Type__c);
    }
}

System.debug('Codes with more than one Statement_Type__c in the template layer (resolved per-row by use case, not treated as a collision unless genuinely ambiguous within one use case): ' + codesWithMultipleStatementTypes);

Integer unambiguousBackfilled = 0;
Integer collidingBackfilledToBBC = 0;
Integer alreadyPopulated = 0;
Integer skippedNoTemplateMatch = 0;
List<Financial_Line_Value__c> toUpdate = new List<Financial_Line_Value__c>();

// Anonymous Apex runs as a single transaction with a 10,000-row DML limit
// across ALL DML statements combined, not per-statement -- the org now holds
// 10,444 rows needing this backfill, so each execution of this script
// processes at most one safe batch of the rows STILL missing Statement_Type__c.
// Re-run this script until the "still missing" self-check at the end reports 0.
// The WHERE clause is required for re-runs to make progress (not just safety):
// without it, a stable query order would re-fetch the same already-populated
// rows every time and never reach the remainder.
Integer MAX_ROWS_PER_RUN = 9000;
for (Financial_Line_Value__c lineValue : [
    SELECT Id, Line_Item_Code__c, Statement_Type__c,
           Financial_Period__r.Financial_Spread__r.Statement_Category__c
    FROM Financial_Line_Value__c
    WHERE Statement_Type__c = null
    LIMIT :MAX_ROWS_PER_RUN
]) {
    if (lineValue.Statement_Type__c != null) {
        alreadyPopulated++;
        continue;
    }

    String code = lineValue.Line_Item_Code__c;
    String category = lineValue.Financial_Period__r.Financial_Spread__r.Statement_Category__c;
    Boolean isAblSpread = category == 'Asset_Based_Lending';

    if (isAblSpread && COLLIDING_CODES.contains(code)) {
        // Step 1/2 above: default attribution, documented data-loss risk.
        // This is the one true collision -- both statement types are valid
        // for the SAME use case, so no amount of use-case disambiguation can
        // resolve it; a default attribution is the only option.
        lineValue.Statement_Type__c = 'BorrowingBaseCertificate';
        toUpdate.add(lineValue);
        collidingBackfilledToBBC++;
        continue;
    }

    if (statementTypeByCode.containsKey(code) && !codesWithMultipleStatementTypes.contains(code)) {
        // Unambiguous at the template layer already: zero data loss.
        lineValue.Statement_Type__c = statementTypeByCode.get(code);
        toUpdate.add(lineValue);
        unambiguousBackfilled++;
        continue;
    }

    if (codesWithMultipleStatementTypes.contains(code) && statementTypesByCategory.containsKey(category)) {
        // Multiple templates exist for this code, but the row's own use case
        // can only ever render ONE of them (e.g. EBITDA: IncomeStatement is
        // Business-only, LBO_CashFlow is Leveraged_Buyout-only) -- resolvable
        // with zero ambiguity and zero data loss by intersecting the code's
        // candidate statement types with what this use case can render.
        Set<String> candidateTypes = statementTypesByCode.get(code);
        Set<String> validForCategory = statementTypesByCategory.get(category);
        List<String> resolved = new List<String>();
        for (String candidate : candidateTypes) {
            if (validForCategory.contains(candidate)) {
                resolved.add(candidate);
            }
        }
        if (resolved.size() == 1) {
            lineValue.Statement_Type__c = resolved[0];
            toUpdate.add(lineValue);
            unambiguousBackfilled++;
            continue;
        }
        // resolved.size() == 0 (no template applies to this use case -- data
        // problem, not a resolvable ambiguity) or > 1 (genuinely ambiguous
        // even within one use case, unlike EBITDA) -- fall through to the
        // manual-review branch below rather than guessing either way.
    }

    // A code with no matching template row at all (orphaned data), a colliding
    // code found OUTSIDE an Asset_Based_Lending spread (should not happen per
    // schema-inventory.md's confirmed collision scope), or a multi-template
    // code that could not be resolved by use case above -- leave untouched
    // and report for manual review rather than writing a default blindly.
    skippedNoTemplateMatch++;
    System.debug('SKIPPED (manual review needed): Financial_Line_Value__c ' + lineValue.Id +
        ', code=' + code + ', category=' + category + ', ablSpread=' + isAblSpread);
}

// Batched to stay under the 10,000-row-per-DML-statement governor limit --
// the org now holds more Financial_Line_Value__c rows than fit in one update.
// Apex List has no subList(); build each batch by hand instead.
Integer BATCH_SIZE = 2000;
List<Financial_Line_Value__c> batch = new List<Financial_Line_Value__c>();
for (Financial_Line_Value__c rec : toUpdate) {
    batch.add(rec);
    if (batch.size() == BATCH_SIZE) {
        update batch;
        batch = new List<Financial_Line_Value__c>();
    }
}
if (!batch.isEmpty()) {
    update batch;
}

System.debug('Backfill complete.');
System.debug('  Already had Statement_Type__c set (no-op, confirms idempotency): ' + alreadyPopulated);
System.debug('  Unambiguous codes backfilled with zero data loss: ' + unambiguousBackfilled);
System.debug('  Colliding ABL codes (INV_RAW/INV_WIP/INV_FG) defaulted to BorrowingBaseCertificate: ' + collidingBackfilledToBBC);
System.debug('  Skipped for manual review (no template match or unexpected collision context): ' + skippedNoTemplateMatch);

// Self-check: confirm no row that SHOULD have been backfilled remains null.
Integer stillNull = [
    SELECT COUNT()
    FROM Financial_Line_Value__c
    WHERE Statement_Type__c = null
];
System.debug('Financial_Line_Value__c rows still missing Statement_Type__c after this run (should equal the "skipped for manual review" count above): ' + stillNull);

System.debug('REMINDER: every Asset_Based_Lending spread backfilled above now has NO ABL_NOLV_Waterfall-attributed row for INV_RAW/INV_WIP/INV_FG for periods where a value previously existed only under the shared key. These periods need analyst re-entry on the NOLV Waterfall grid. The original NOLV-specific figure, if one ever genuinely differed, cannot be recovered by this or any script.');
