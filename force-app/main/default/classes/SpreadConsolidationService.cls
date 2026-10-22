/**
 * Apex REST service that aggregates ("consolidates") the financial data of
 * one or more child Financial_Spread__c records onto a single parent
 * Financial_Spread__c — e.g. summing Child Account A's and Child Account
 * B's Income Statement line items into one unified Parent Account spread.
 *
 * SCOPE EXCEPTION — approved deviation from this app's GraphQL-only data
 * access rule (see AGENT.md): every other feature in this app reads/writes
 * Financial_Spread__c / Financial_Period__c / Financial_Line_Value__c
 * exclusively through GraphQL (see SalesforceFinancialSpreadRepository.ts).
 * This service is a deliberate, explicitly-approved exception to that rule
 * for the consolidated-spreads feature only: aggregating across potentially
 * dozens of child spreads and hundreds of Financial_Line_Value__c records
 * via client-side GraphQL round-trips (load every child's periods/values,
 * sum in the browser, then issue a batch of create/update mutations back)
 * would mean shipping hundreds of KB of line-value data to the client only
 * to sum it and send equivalent data back — impractical compared to doing
 * the grouping/summing/upsert server-side in one Apex transaction. This is
 * NOT a general license for Apex business-record access elsewhere in the
 * app; every other feature must stay GraphQL-only. Like
 * FinancialLineItemRestService (the app's other, narrower Apex exception,
 * for reading __mdt Custom Metadata Types), this is reached from the
 * frontend via `sdk.fetch?.()` against /services/apexrest/*, the one
 * documented, supported path for Apex REST from a UI Bundle session.
 *
 * DTO member names are camelCase, not field API names — Apex rejects a
 * double underscore in a user-declared identifier, so `__c`-suffixed names
 * can only appear in SOQL/field references, never as a variable or class
 * member name (see FinancialLineItemRestService's header comment for the
 * same rule).
 *
 * Aggregation algorithm (bulk-safe — all SOQL/DML done in fixed-count
 * batches outside of any loop over children or line items):
 *   1. Load every child spread's Financial_Period__c rows and
 *      Financial_Line_Value__c rows in two queries (IN child spread/period
 *      ID sets).
 *   2. Group periods across children by a "period match key" of
 *      (Period_Label__c, Period_End_Date__c) — the spec's "matching on
 *      date/label" — not by Id, since each child has its own distinct
 *      Financial_Period__c records even for what a human would call "the
 *      same period".
 *   3. Group line values by (period match key, Line_Item_Code__c) and sum
 *      Value__c across every child that has a value for that cell.
 *   4. Resolve/create one Financial_Period__c per distinct period match key
 *      on the PARENT spread (reusing an existing parent period with the same
 *      label+date if one already exists, so re-running consolidation is
 *      idempotent rather than duplicating periods every time).
 *   5. Resolve/create one Financial_Line_Value__c per (parent period, code)
 *      pair, setting Value__c to the summed total — an update if a value
 *      already exists for that cell (idempotent upsert), otherwise an
 *      insert.
 *   6. Mark the parent spread Is_Consolidated__c = true and link every
 *      child's Parent_Spread__c back to it, so the UI can both render the
 *      parent read-only (see FinancialStatementWorkbench.tsx) and discover
 *      which spreads already roll up into which parent.
 */
@RestResource(urlMapping='/SpreadConsolidation/*')
global with sharing class SpreadConsolidationService {

    global class ConsolidationRequest {
        global String parentSpreadId;
        global List<String> childSpreadIds;
    }

    global class ConsolidationResult {
        global Boolean success;
        global Integer periodsWritten;
        global Integer lineValuesWritten;
        global String message;
    }

    /** Internal grouping key — kept as a small wrapper rather than a bare
     * concatenated String so the label/date pair can't be silently
     * mismatched when building vs. reading it back. */
    private class PeriodKey {
        String label;
        Date endDate;

        PeriodKey(String label, Date endDate) {
            this.label = label;
            this.endDate = endDate;
        }

        String toMapKey() {
            return label + '::' + String.valueOf(endDate);
        }
    }

    /** The data needed to create a brand-new parent period for a period
     * match key that no existing parent period already covers — taken from
     * the first child period encountered with that key. */
    private class PeriodTemplate {
        String label;
        Date endDate;
        String periodType;
        Decimal sequence;
    }

    @HttpPost
    global static void handlePost() {
        RestRequest req = RestContext.request;
        RestResponse res = RestContext.response;

        ConsolidationRequest input;
        try {
            input = (ConsolidationRequest) JSON.deserialize(req.requestBody.toString(), ConsolidationRequest.class);
        } catch (Exception parseError) {
            res.statusCode = 400;
            res.responseBody = Blob.valueOf(JSON.serialize(errorResult('Invalid request body: ' + parseError.getMessage())));
            return;
        }

        if (String.isBlank(input.parentSpreadId) || input.childSpreadIds == null || input.childSpreadIds.isEmpty()) {
            res.statusCode = 400;
            res.responseBody = Blob.valueOf(JSON.serialize(errorResult('A parentSpreadId and at least one childSpreadId are required.')));
            return;
        }

        if (input.childSpreadIds.contains(input.parentSpreadId)) {
            res.statusCode = 400;
            res.responseBody = Blob.valueOf(JSON.serialize(errorResult('The parent spread cannot also be listed as one of its own child spreads.')));
            return;
        }

        try {
            ConsolidationResult result = consolidate(input.parentSpreadId, input.childSpreadIds);
            res.statusCode = 200;
            res.responseBody = Blob.valueOf(JSON.serialize(result));
        } catch (Exception consolidationError) {
            res.statusCode = 500;
            res.responseBody = Blob.valueOf(JSON.serialize(errorResult(consolidationError.getMessage())));
        }
    }

    private static ConsolidationResult errorResult(String message) {
        ConsolidationResult result = new ConsolidationResult();
        result.success = false;
        result.periodsWritten = 0;
        result.lineValuesWritten = 0;
        result.message = message;
        return result;
    }

    /**
     * Entry point usable directly from Apex (and exercised by the REST
     * wrapper above). Kept separate from `handlePost` so the aggregation
     * logic itself has no dependency on `RestContext`.
     */
    global static ConsolidationResult consolidate(String parentSpreadId, List<String> childSpreadIds) {
        List<Financial_Period__c> childPeriods = [
            SELECT Id, Financial_Spread__c, Period_Label__c, Period_End_Date__c, Period_Type__c, Sequence__c
            FROM Financial_Period__c
            WHERE Financial_Spread__c IN :childSpreadIds
        ];

        Map<Id, PeriodKey> periodKeyByChildPeriodId = new Map<Id, PeriodKey>();
        Map<String, PeriodTemplate> periodTemplateByMapKey = new Map<String, PeriodTemplate>();

        for (Financial_Period__c childPeriod : childPeriods) {
            PeriodKey key = new PeriodKey(childPeriod.Period_Label__c, childPeriod.Period_End_Date__c);
            periodKeyByChildPeriodId.put(childPeriod.Id, key);

            if (!periodTemplateByMapKey.containsKey(key.toMapKey())) {
                PeriodTemplate template = new PeriodTemplate();
                template.label = childPeriod.Period_Label__c;
                template.endDate = childPeriod.Period_End_Date__c;
                template.periodType = childPeriod.Period_Type__c;
                template.sequence = childPeriod.Sequence__c;
                periodTemplateByMapKey.put(key.toMapKey(), template);
            }
        }

        Map<String, Decimal> sumByPeriodKeyAndCode = new Map<String, Decimal>();
        if (!periodKeyByChildPeriodId.isEmpty()) {
            List<Financial_Line_Value__c> childLineValues = [
                SELECT Id, Financial_Period__c, Line_Item_Code__c, Value__c
                FROM Financial_Line_Value__c
                WHERE Financial_Period__c IN :periodKeyByChildPeriodId.keySet()
            ];

            for (Financial_Line_Value__c lineValue : childLineValues) {
                if (lineValue.Value__c == null) continue;
                PeriodKey key = periodKeyByChildPeriodId.get(lineValue.Financial_Period__c);
                if (key == null) continue;

                String aggregationKey = key.toMapKey() + '||' + lineValue.Line_Item_Code__c;
                Decimal runningTotal = sumByPeriodKeyAndCode.containsKey(aggregationKey) ? sumByPeriodKeyAndCode.get(aggregationKey) : 0;
                sumByPeriodKeyAndCode.put(aggregationKey, runningTotal + lineValue.Value__c);
            }
        }

        List<Financial_Period__c> existingParentPeriods = [
            SELECT Id, Period_Label__c, Period_End_Date__c
            FROM Financial_Period__c
            WHERE Financial_Spread__c = :parentSpreadId
        ];

        Map<String, Id> parentPeriodIdByMapKey = new Map<String, Id>();
        for (Financial_Period__c parentPeriod : existingParentPeriods) {
            PeriodKey key = new PeriodKey(parentPeriod.Period_Label__c, parentPeriod.Period_End_Date__c);
            parentPeriodIdByMapKey.put(key.toMapKey(), parentPeriod.Id);
        }

        List<Financial_Period__c> periodsToInsert = new List<Financial_Period__c>();
        List<String> mapKeysNeedingNewPeriod = new List<String>();
        for (String mapKey : periodTemplateByMapKey.keySet()) {
            if (parentPeriodIdByMapKey.containsKey(mapKey)) continue;

            PeriodTemplate template = periodTemplateByMapKey.get(mapKey);
            Financial_Period__c newPeriod = new Financial_Period__c(
                Financial_Spread__c = parentSpreadId,
                Period_Label__c = template.label,
                Period_End_Date__c = template.endDate,
                Period_Type__c = template.periodType,
                Sequence__c = template.sequence
            );
            periodsToInsert.add(newPeriod);
            mapKeysNeedingNewPeriod.add(mapKey);
        }

        if (!periodsToInsert.isEmpty()) {
            insert periodsToInsert;
            for (Integer i = 0; i < periodsToInsert.size(); i++) {
                parentPeriodIdByMapKey.put(mapKeysNeedingNewPeriod[i], periodsToInsert[i].Id);
            }
        }

        List<Financial_Line_Value__c> existingParentLineValues = parentPeriodIdByMapKey.isEmpty()
            ? new List<Financial_Line_Value__c>()
            : [
                SELECT Id, Financial_Period__c, Line_Item_Code__c
                FROM Financial_Line_Value__c
                WHERE Financial_Period__c IN :parentPeriodIdByMapKey.values()
            ];

        Map<String, Id> parentLineValueIdByPeriodAndCode = new Map<String, Id>();
        for (Financial_Line_Value__c lineValue : existingParentLineValues) {
            parentLineValueIdByPeriodAndCode.put(lineValue.Financial_Period__c + '||' + lineValue.Line_Item_Code__c, lineValue.Id);
        }

        List<Financial_Line_Value__c> lineValuesToInsert = new List<Financial_Line_Value__c>();
        List<Financial_Line_Value__c> lineValuesToUpdate = new List<Financial_Line_Value__c>();

        for (String aggregationKey : sumByPeriodKeyAndCode.keySet()) {
            List<String> parts = aggregationKey.split('\\|\\|');
            String periodMapKey = parts[0];
            String lineItemCode = parts[1];
            Decimal total = sumByPeriodKeyAndCode.get(aggregationKey);

            Id parentPeriodId = parentPeriodIdByMapKey.get(periodMapKey);
            if (parentPeriodId == null) continue;

            String existingLookupKey = parentPeriodId + '||' + lineItemCode;
            Id existingLineValueId = parentLineValueIdByPeriodAndCode.get(existingLookupKey);

            if (existingLineValueId != null) {
                lineValuesToUpdate.add(new Financial_Line_Value__c(Id = existingLineValueId, Value__c = total));
            } else {
                lineValuesToInsert.add(new Financial_Line_Value__c(
                    Financial_Period__c = parentPeriodId,
                    Line_Item_Code__c = lineItemCode,
                    Value__c = total
                ));
            }
        }

        if (!lineValuesToInsert.isEmpty()) insert lineValuesToInsert;
        if (!lineValuesToUpdate.isEmpty()) update lineValuesToUpdate;

        update new Financial_Spread__c(Id = parentSpreadId, Is_Consolidated__c = true);

        List<Financial_Spread__c> childSpreadsToRelink = new List<Financial_Spread__c>();
        for (String childSpreadId : childSpreadIds) {
            childSpreadsToRelink.add(new Financial_Spread__c(Id = childSpreadId, Parent_Spread__c = parentSpreadId));
        }
        if (!childSpreadsToRelink.isEmpty()) update childSpreadsToRelink;

        ConsolidationResult result = new ConsolidationResult();
        result.success = true;
        result.periodsWritten = periodsToInsert.size();
        result.lineValuesWritten = lineValuesToInsert.size() + lineValuesToUpdate.size();
        result.message = 'Consolidated ' + childSpreadIds.size() + ' child spread(s) onto parent spread ' + parentSpreadId + '.';
        return result;
    }
}
