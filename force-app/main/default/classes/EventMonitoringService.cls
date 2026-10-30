/**
 * Apex REST endpoint listing available EventLogFile records and returning
 * one log's raw CSV payload decoded from its base64 Blob field.
 *
 * EventLogFile is not reachable via GraphQL or UI API REST, and the
 * classic SOQL REST query/blob-download endpoints 401 from a UI Bundle
 * session (see FinancialLineItemRestService's header comment) — Apex REST
 * is the sanctioned path. The feature spec assumed the log payload needed
 * a separate blob-download REST call
 * (/sobjects/EventLogFile/{Id}/LogFile); that's unnecessary — EventLogFile.
 * LogFile is a plain `base64` SOQL field (confirmed live via
 * `sf sobject describe`), so a normal `[SELECT LogFile FROM EventLogFile
 * WHERE Id = :id]` query returns it with no separate callout.
 *
 * DTO member names are camelCase per this app's Apex REST convention. The
 * CSV payload itself is returned as a raw string (mode=log) rather than
 * pre-parsed into rows — the CSV header row varies per EventType, so
 * parsing into typed columns is left to the frontend (same reasoning as
 * the feature spec's "dynamic columnDefs based on CSV headers").
 */
@RestResource(urlMapping='/EventMonitoring/*')
global with sharing class EventMonitoringService {

    global class LogSummaryDTO {
        global String id;
        global String eventType;
        global String logDate;
        global Double logFileLength;
    }

    global class LogPayloadDTO {
        global String id;
        global String eventType;
        global String fieldNames; // comma-separated, matches the CSV header order
        global String csvContent;
    }

    @HttpGet
    global static void handleGet() {
        RestRequest req = RestContext.request;
        RestResponse res = RestContext.response;
        Map<String, String> params = req.params;
        String mode = params.get('mode');

        if (!Schema.sObjectType.EventLogFile.isAccessible()) {
            res.statusCode = 403;
            res.responseBody = Blob.valueOf(JSON.serialize(new Map<String, String>{ 'error' => 'EventLogFile is not accessible to the current user.' }));
            return;
        }

        if (mode == 'log') {
            String logId = params.get('id');
            if (String.isBlank(logId)) {
                res.statusCode = 400;
                res.responseBody = Blob.valueOf(JSON.serialize(new Map<String, String>{ 'error' => 'A log id is required for mode=log.' }));
                return;
            }
            res.statusCode = 200;
            res.responseBody = Blob.valueOf(JSON.serialize(getLogPayload(logId)));
            return;
        }

        res.statusCode = 200;
        res.responseBody = Blob.valueOf(JSON.serialize(listLogs()));
    }

    private static List<LogSummaryDTO> listLogs() {
        List<LogSummaryDTO> rows = new List<LogSummaryDTO>();
        for (EventLogFile log : [
            SELECT Id, EventType, LogDate, LogFileLength
            FROM EventLogFile
            ORDER BY LogDate DESC
            LIMIT 200
        ]) {
            LogSummaryDTO dto = new LogSummaryDTO();
            dto.id = log.Id;
            dto.eventType = log.EventType;
            dto.logDate = String.valueOf(log.LogDate);
            dto.logFileLength = log.LogFileLength;
            rows.add(dto);
        }
        return rows;
    }

    private static LogPayloadDTO getLogPayload(String logId) {
        EventLogFile log = [
            SELECT Id, EventType, LogFileFieldNames, LogFile
            FROM EventLogFile
            WHERE Id = :logId
            LIMIT 1
        ];
        LogPayloadDTO dto = new LogPayloadDTO();
        dto.id = log.Id;
        dto.eventType = log.EventType;
        dto.fieldNames = log.LogFileFieldNames;
        dto.csvContent = log.LogFile != null ? log.LogFile.toString() : '';
        return dto;
    }
}
