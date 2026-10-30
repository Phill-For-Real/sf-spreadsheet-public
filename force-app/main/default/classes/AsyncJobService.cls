/**
 * Apex REST endpoint unifying AsyncApexJob (Batch/Future/Queueable) and
 * CronTrigger+CronJobDetail (Scheduled Jobs) into one normalized list, plus
 * a write endpoint to abort a running job via System.abortJob.
 *
 * Neither AsyncApexJob nor CronTrigger is reachable via GraphQL or UI API
 * REST, and the classic SOQL REST query endpoint 401s from a UI Bundle
 * session (see FinancialLineItemRestService's header comment for the full
 * rationale) — Apex REST is the sanctioned path.
 *
 * DTO member names are camelCase per this app's Apex REST convention.
 */
@RestResource(urlMapping='/AsyncJob/*')
global with sharing class AsyncJobService {

    global class UnifiedJobDTO {
        global String id;
        global String jobType; // 'BatchApex', 'Future', 'Queueable', 'Scheduled'
        global String jobName; // ApexClass name, or the scheduled CronJobDetail name
        global String status;
        global String createdDate;
        global String createdByName;
        global Integer totalJobItems;
        global Integer jobItemsProcessed;
        global Integer numberOfErrors;
        global String nextFireTime; // scheduled jobs only
        global Boolean abortable;
    }

    global class AbortRequest {
        global String jobId;
        global String jobType;
    }

    global class AbortResult {
        global Boolean success;
        global String message;
    }

    @HttpGet
    global static void handleGet() {
        RestResponse res = RestContext.response;
        List<UnifiedJobDTO> rows = new List<UnifiedJobDTO>();

        if (Schema.sObjectType.AsyncApexJob.isAccessible()) {
            for (AsyncApexJob job : [
                SELECT Id, JobType, Status, CreatedDate, CreatedBy.Name,
                       TotalJobItems, JobItemsProcessed, NumberOfErrors,
                       ApexClass.Name
                FROM AsyncApexJob
                ORDER BY CreatedDate DESC
                LIMIT 200
            ]) {
                UnifiedJobDTO dto = new UnifiedJobDTO();
                dto.id = job.Id;
                dto.jobType = job.JobType;
                dto.jobName = job.ApexClass != null ? job.ApexClass.Name : job.JobType;
                dto.status = job.Status;
                dto.createdDate = String.valueOf(job.CreatedDate);
                dto.createdByName = job.CreatedBy != null ? job.CreatedBy.Name : null;
                dto.totalJobItems = job.TotalJobItems;
                dto.jobItemsProcessed = job.JobItemsProcessed;
                dto.numberOfErrors = job.NumberOfErrors;
                dto.nextFireTime = null;
                dto.abortable = (job.Status == 'Queued' || job.Status == 'Preparing' || job.Status == 'Processing' || job.Status == 'Holding');
                rows.add(dto);
            }
        }

        if (Schema.sObjectType.CronTrigger.isAccessible()) {
            for (CronTrigger trig : [
                SELECT Id, CronJobDetail.Name, State, NextFireTime, CreatedDate, CreatedBy.Name, TimesTriggered
                FROM CronTrigger
                ORDER BY CreatedDate DESC
                LIMIT 200
            ]) {
                UnifiedJobDTO dto = new UnifiedJobDTO();
                dto.id = trig.Id;
                dto.jobType = 'Scheduled';
                dto.jobName = trig.CronJobDetail != null ? trig.CronJobDetail.Name : trig.Id;
                dto.status = trig.State;
                dto.createdDate = String.valueOf(trig.CreatedDate);
                dto.createdByName = trig.CreatedBy != null ? trig.CreatedBy.Name : null;
                dto.totalJobItems = null;
                dto.jobItemsProcessed = trig.TimesTriggered;
                dto.numberOfErrors = null;
                dto.nextFireTime = trig.NextFireTime != null ? String.valueOf(trig.NextFireTime) : null;
                dto.abortable = (trig.State != 'DELETED' && trig.State != 'COMPLETE' && trig.State != 'ERROR');
                rows.add(dto);
            }
        }

        res.statusCode = 200;
        res.responseBody = Blob.valueOf(JSON.serialize(rows));
    }

    /**
     * Aborts a running AsyncApexJob or Scheduled Job. System.abortJob takes
     * a single Id and works for both an AsyncApexJob.Id and a
     * CronTrigger.Id (Salesforce dispatches internally based on which kind
     * of Id it is) — so jobType only needs to decide whether a mismatched
     * jobId was clearly sent for the wrong kind, not which overload to call.
     */
    @HttpPost
    global static void handlePost() {
        RestRequest req = RestContext.request;
        RestResponse res = RestContext.response;

        AbortRequest input;
        try {
            input = (AbortRequest) JSON.deserialize(req.requestBody.toString(), AbortRequest.class);
        } catch (Exception parseError) {
            res.statusCode = 400;
            res.responseBody = Blob.valueOf(JSON.serialize(errorResult('Invalid request body: ' + parseError.getMessage())));
            return;
        }

        if (String.isBlank(input.jobId)) {
            res.statusCode = 400;
            res.responseBody = Blob.valueOf(JSON.serialize(errorResult('A jobId is required.')));
            return;
        }

        try {
            System.abortJob(input.jobId);
            AbortResult result = new AbortResult();
            result.success = true;
            result.message = 'Job aborted.';
            res.statusCode = 200;
            res.responseBody = Blob.valueOf(JSON.serialize(result));
        } catch (Exception abortError) {
            res.statusCode = 500;
            res.responseBody = Blob.valueOf(JSON.serialize(errorResult(abortError.getMessage())));
        }
    }

    private static AbortResult errorResult(String message) {
        AbortResult result = new AbortResult();
        result.success = false;
        result.message = message;
        return result;
    }
}
