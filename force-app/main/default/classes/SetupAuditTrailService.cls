/**
 * Apex REST endpoint reading SetupAuditTrail (the last 6 months of Setup
 * change history Salesforce retains natively). SetupAuditTrail is not
 * reachable via GraphQL or UI API REST, and the classic SOQL REST query
 * endpoint 401s when called from a UI Bundle via sdk.fetch?.() (it needs
 * auth that SDK wrapper doesn't attach) — same restriction documented in
 * FinancialLineItemRestService's header comment. Apex REST
 * (/services/apexrest/*) is a supported sdk.fetch?.() path, so this is the
 * sanctioned way to read it.
 *
 * DTO member names are camelCase, not the field API names — Apex rejects a
 * double underscore in a user-declared identifier (not relevant here since
 * SetupAuditTrail has no custom fields, but kept for naming consistency
 * with every other Apex REST service in this app).
 */
@RestResource(urlMapping='/SetupAuditTrail/*')
global with sharing class SetupAuditTrailService {

    global class AuditEntryDTO {
        global String id;
        global String createdDate;
        global String createdByName;
        global String action;
        global String section;
        global String display;
        global String delegateUser;
    }

    @HttpGet
    global static void handleGet() {
        RestResponse res = RestContext.response;

        if (!Schema.sObjectType.SetupAuditTrail.isAccessible()) {
            res.statusCode = 403;
            res.responseBody = Blob.valueOf(JSON.serialize(new Map<String, String>{ 'error' => 'SetupAuditTrail is not accessible to the current user.' }));
            return;
        }

        List<AuditEntryDTO> rows = new List<AuditEntryDTO>();
        for (SetupAuditTrail entry : [
            SELECT Id, CreatedDate, CreatedBy.Name, Action, Section, Display, DelegateUser
            FROM SetupAuditTrail
            ORDER BY CreatedDate DESC
            LIMIT 2000
        ]) {
            AuditEntryDTO dto = new AuditEntryDTO();
            dto.id = entry.Id;
            dto.createdDate = String.valueOf(entry.CreatedDate);
            dto.createdByName = entry.CreatedBy != null ? entry.CreatedBy.Name : null;
            dto.action = entry.Action;
            dto.section = entry.Section;
            dto.display = entry.Display;
            dto.delegateUser = entry.DelegateUser;
            rows.add(dto);
        }

        res.statusCode = 200;
        res.responseBody = Blob.valueOf(JSON.serialize(rows));
    }
}
