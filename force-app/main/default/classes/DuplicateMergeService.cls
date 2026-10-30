/**
 * Apex REST endpoint executing a real Database.merge() — the write/delete
 * step the Duplicate Record Resolution Workbench's "Apply Preferred
 * Values" action deliberately stops short of (that action only writes
 * field values to the survivor; it never deletes the other candidate).
 * This is the one place in the app that permanently deletes a record and
 * reparents its related lists, so it is reached only from a page's own
 * explicit, separately-confirmed "Merge and Delete Duplicate" action — see
 * DuplicateRecordResolutionWorkbenchPage.tsx.
 *
 * Database.merge() has no REST/GraphQL exposure at all, so Apex REST is
 * the only path, same reasoning as every other Apex REST service in this
 * app (see FinancialLineItemRestService's header comment).
 *
 * Which objects support merge is NOT hardcoded to Account/Contact/Lead —
 * checked dynamically via the object's own
 * describe().isMergeable() flag, since that's the authoritative source
 * (confirmed live this org: Account/Contact/Lead/Case all report
 * mergeable = true; Opportunity reports false — a hardcoded allowlist
 * would have wrongly excluded Case).
 *
 * DTO member names are camelCase per this app's Apex REST convention.
 */
@RestResource(urlMapping='/DuplicateMerge/*')
global with sharing class DuplicateMergeService {

    global class MergeRequest {
        global String objectApiName;
        global String masterRecordId;
        global List<String> duplicateRecordIds;
    }

    global class MergeResultDTO {
        global Boolean success;
        global String message;
        global List<String> mergedRecordIds;
    }

    @HttpPost
    global static void handlePost() {
        RestRequest req = RestContext.request;
        RestResponse res = RestContext.response;

        MergeRequest input;
        try {
            input = (MergeRequest) JSON.deserialize(req.requestBody.toString(), MergeRequest.class);
        } catch (Exception parseError) {
            res.statusCode = 400;
            res.responseBody = Blob.valueOf(JSON.serialize(errorResult('Invalid request body: ' + parseError.getMessage())));
            return;
        }

        if (String.isBlank(input.objectApiName) || String.isBlank(input.masterRecordId) || input.duplicateRecordIds == null || input.duplicateRecordIds.isEmpty()) {
            res.statusCode = 400;
            res.responseBody = Blob.valueOf(JSON.serialize(errorResult('objectApiName, masterRecordId, and at least one duplicateRecordId are required.')));
            return;
        }

        if (input.duplicateRecordIds.contains(input.masterRecordId)) {
            res.statusCode = 400;
            res.responseBody = Blob.valueOf(JSON.serialize(errorResult('The master record cannot also be listed as one of its own duplicates.')));
            return;
        }

        // Database.merge() accepts at most 3 duplicate records per call.
        if (input.duplicateRecordIds.size() > 3) {
            res.statusCode = 400;
            res.responseBody = Blob.valueOf(JSON.serialize(errorResult('Database.merge() supports at most 3 duplicate records per call; ' + input.duplicateRecordIds.size() + ' were provided.')));
            return;
        }

        Schema.SObjectType objType = Schema.getGlobalDescribe().get(input.objectApiName);
        if (objType == null) {
            res.statusCode = 400;
            res.responseBody = Blob.valueOf(JSON.serialize(errorResult('Unknown object: ' + input.objectApiName)));
            return;
        }
        Schema.DescribeSObjectResult objDescribe = objType.getDescribe();
        if (!objDescribe.isMergeable()) {
            res.statusCode = 400;
            res.responseBody = Blob.valueOf(JSON.serialize(errorResult(input.objectApiName + ' does not support Database.merge().')));
            return;
        }
        if (!objDescribe.isDeletable()) {
            res.statusCode = 403;
            res.responseBody = Blob.valueOf(JSON.serialize(errorResult('The current user does not have delete access on ' + input.objectApiName + ', which Database.merge() requires.')));
            return;
        }

        try {
            SObject masterRecord = objType.newSObject(Id.valueOf(input.masterRecordId));
            List<SObject> duplicateRecords = new List<SObject>();
            for (String dupId : input.duplicateRecordIds) {
                duplicateRecords.add(objType.newSObject(Id.valueOf(dupId)));
            }

            Database.MergeResult[] mergeResults = Database.merge(masterRecord, duplicateRecords, false);

            List<String> mergedIds = new List<String>();
            List<String> errorMessages = new List<String>();
            for (Database.MergeResult mr : mergeResults) {
                if (mr.isSuccess()) {
                    mergedIds.add(mr.getId());
                } else {
                    for (Database.Error err : mr.getErrors()) {
                        errorMessages.add(err.getMessage());
                    }
                }
            }

            MergeResultDTO result = new MergeResultDTO();
            if (errorMessages.isEmpty()) {
                result.success = true;
                result.message = 'Merged ' + mergedIds.size() + ' record(s) into ' + input.masterRecordId + '.';
                result.mergedRecordIds = mergedIds;
                res.statusCode = 200;
            } else {
                result.success = false;
                result.message = String.join(errorMessages, '; ');
                result.mergedRecordIds = mergedIds;
                res.statusCode = 500;
            }
            res.responseBody = Blob.valueOf(JSON.serialize(result));
        } catch (Exception mergeError) {
            res.statusCode = 500;
            res.responseBody = Blob.valueOf(JSON.serialize(errorResult(mergeError.getMessage())));
        }
    }

    private static MergeResultDTO errorResult(String message) {
        MergeResultDTO result = new MergeResultDTO();
        result.success = false;
        result.message = message;
        result.mergedRecordIds = new List<String>();
        return result;
    }
}
