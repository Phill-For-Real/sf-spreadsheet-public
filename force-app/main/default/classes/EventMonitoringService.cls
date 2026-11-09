/**
 * Apex REST endpoint listing available EventLogFile records and returning
 * one log's raw CSV payload fetched via a self-callout to the standard
 * blob-download REST endpoint.
 *
 * EventLogFile is not reachable via GraphQL or UI API REST, and the
 * classic SOQL REST query endpoint 401s from a UI Bundle session (see
 * FinancialLineItemRestService's header comment) — Apex REST is the
 * sanctioned path for this app's own frontend to reach it at all.
 *
 * A prior version of this class read LogFile directly off a SOQL-queried
 * EventLogFile row and called Blob.toString() on it. That approach is
 * unreliable specifically inside an Apex REST (@RestResource) execution
 * context: confirmed live against this org, the exact same record's
 * LogFile blob comes back as plain already-decompressed CSV bytes when
 * the identical SOQL runs via Anonymous Apex, but as raw zlib-compressed
 * bytes (0x78 0x9c header, confirmed by decoding the base64) when the
 * identical SOQL runs inside this REST resource -- for roughly 80% of
 * this org's real EventLogFile records, with no clean correlation to
 * size, EventType, or LogDate found after extensive testing. Apex has no
 * built-in inflate/gunzip primitive, so there is no way to decompress
 * that representation in pure Apex.
 *
 * The REST Data API's own blob-download endpoint
 * (/sobjects/EventLogFile/{Id}/LogFile) does not have this problem --
 * confirmed live, it reliably returns clean, correctly-decompressed
 * text/csv for every record tested, including ones that failed via the
 * direct-Blob-read approach. That endpoint 401s from a browser-originated
 * UI Bundle session (no change there), but an Apex-to-Apex *self-callout*
 * from inside this very REST resource is a different, fully-supported
 * call path with its own session-based auth -- so this class now queries
 * only the small summary fields via SOQL and fetches the actual LogFile
 * bytes via an authenticated callout to that same org's own REST API.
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
            try {
                res.statusCode = 200;
                res.responseBody = Blob.valueOf(JSON.serialize(getLogPayload(logId)));
            } catch (EventMonitoringLogNotFoundException e) {
                // Covers both "no such row" (EventLogFile rows roll off Salesforce's own
                // retention window continuously, so a log visible in the earlier list call
                // can legitimately be gone by the time the user clicks it) and a failed
                // blob-download self-callout. Either way this is a normal, expected 404,
                // not a server error.
                res.statusCode = 404;
                res.responseBody = Blob.valueOf(JSON.serialize(new Map<String, String>{ 'error' => e.getMessage() }));
            } catch (CalloutException e) {
                res.statusCode = 502;
                res.responseBody = Blob.valueOf(JSON.serialize(new Map<String, String>{ 'error' => 'Could not retrieve this log\'s content: ' + e.getMessage() }));
            }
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
        List<EventLogFile> matches = [
            SELECT Id, EventType, LogFileFieldNames
            FROM EventLogFile
            WHERE Id = :logId
            LIMIT 1
        ];
        if (matches.isEmpty()) {
            throw new EventMonitoringLogNotFoundException(
                'No EventLogFile found for id ' + logId + '. It may have rotated out of retention since the log list was loaded — refresh the list and try again.'
            );
        }
        EventLogFile log = matches[0];
        LogPayloadDTO dto = new LogPayloadDTO();
        dto.id = log.Id;
        dto.eventType = log.EventType;
        dto.fieldNames = log.LogFileFieldNames;
        dto.csvContent = fetchLogFileCsv(log.Id);
        return dto;
    }

    /**
     * Fetches one EventLogFile's CSV content via a self-callout to this
     * same org's own REST Data API blob-download endpoint, rather than
     * reading the LogFile field directly off a SOQL row (see this class's
     * header comment for why). Callouts to the org's own My Domain do not
     * require a Remote Site Setting -- confirmed live in this org.
     * UserInfo.getSessionId() is populated for a real inbound Apex REST
     * request (this method is only ever called from handleGet(), never
     * from Anonymous Apex, where it would be blank).
     */
    private static String fetchLogFileCsv(Id logId) {
        HttpRequest req = new HttpRequest();
        req.setEndpoint(URL.getOrgDomainUrl().toExternalForm() + '/services/data/v60.0/sobjects/EventLogFile/' + logId + '/LogFile');
        req.setMethod('GET');
        req.setHeader('Authorization', 'Bearer ' + UserInfo.getSessionId());
        req.setTimeout(120000);
        HttpResponse res = new Http().send(req);
        if (res.getStatusCode() != 200) {
            throw new EventMonitoringLogNotFoundException(
                'Could not retrieve this log\'s content (blob download returned ' + res.getStatusCode() + ').'
            );
        }
        return res.getBody();
    }

    public class EventMonitoringLogNotFoundException extends Exception {}
}