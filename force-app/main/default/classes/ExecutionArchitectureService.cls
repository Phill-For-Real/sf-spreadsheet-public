/**
 * Apex REST endpoint mapping every active Apex Trigger and record-triggered
 * Flow in the org, normalized into one flat list the frontend groups into
 * an Object x Execution-Context matrix.
 *
 * ApexTrigger and FlowDefinitionView are both reachable via plain SOQL
 * INSIDE Apex with no callout — Apex has no analog to sdk.fetch?.()'s
 * restricted path allowlist, that restriction is frontend-only (see
 * FinancialLineItemRestService's header comment). The original feature
 * spec called for a Tooling API callout to read ApexTrigger; that's
 * unnecessary — ApexTrigger is a standard queryable object from Apex's own
 * perspective, confirmed live against this org (`sf data query` returned
 * 214 real rows with no Tooling API involved). FlowDefinitionView is
 * likewise a plain queryable object confirmed live
 * (TriggerType = 'RecordAfterSave', TriggerObjectOrEventLabel = 'Opportunity'
 * on a real row) — no Tooling API, no callout, for either.
 *
 * DTO member names are camelCase per this app's Apex REST convention (see
 * FinancialLineItemRestService's header comment for why).
 */
@RestResource(urlMapping='/ExecutionArchitecture/*')
global with sharing class ExecutionArchitectureService {

    global class AutomationDTO {
        global String id;
        global String automationType; // 'ApexTrigger' or 'Flow'
        global String name;
        global String objectApiName;
        global String executionContext; // 'BeforeInsert', 'AfterInsert', 'BeforeUpdate', 'AfterUpdate', 'BeforeDelete', 'AfterDelete', or 'Other'
        global String status;
    }

    @HttpGet
    global static void handleGet() {
        RestResponse res = RestContext.response;
        List<AutomationDTO> rows = new List<AutomationDTO>();

        if (Schema.sObjectType.ApexTrigger.isAccessible()) {
            for (ApexTrigger trig : [
                SELECT Id, Name, TableEnumOrId, Status,
                       UsageBeforeInsert, UsageAfterInsert,
                       UsageBeforeUpdate, UsageAfterUpdate,
                       UsageBeforeDelete, UsageAfterDelete
                FROM ApexTrigger
                WHERE Status = 'Active'
            ]) {
                for (String context : contextsForTrigger(trig)) {
                    AutomationDTO dto = new AutomationDTO();
                    dto.id = trig.Id;
                    dto.automationType = 'ApexTrigger';
                    dto.name = trig.Name;
                    dto.objectApiName = trig.TableEnumOrId;
                    dto.executionContext = context;
                    dto.status = trig.Status;
                    rows.add(dto);
                }
            }
        }

        if (Schema.sObjectType.FlowDefinitionView.isAccessible()) {
            for (FlowDefinitionView flow : [
                SELECT Id, ApiName, TriggerType, TriggerObjectOrEventLabel, ProcessType, IsActive
                FROM FlowDefinitionView
                WHERE TriggerType != null AND TriggerObjectOrEventLabel != null AND IsActive = true
            ]) {
                AutomationDTO dto = new AutomationDTO();
                dto.id = flow.Id;
                dto.automationType = 'Flow';
                dto.name = flow.ApiName;
                dto.objectApiName = flow.TriggerObjectOrEventLabel;
                dto.executionContext = contextForFlowTriggerType(flow.TriggerType);
                dto.status = flow.IsActive ? 'Active' : 'Inactive';
                rows.add(dto);
            }
        }

        res.statusCode = 200;
        res.responseBody = Blob.valueOf(JSON.serialize(rows));
    }

    /** A trigger's Usage* flags are independent booleans — one trigger can fire in several contexts at once, so it contributes one row per context it's active for. */
    private static List<String> contextsForTrigger(ApexTrigger trig) {
        List<String> contexts = new List<String>();
        if (trig.UsageBeforeInsert) contexts.add('BeforeInsert');
        if (trig.UsageAfterInsert) contexts.add('AfterInsert');
        if (trig.UsageBeforeUpdate) contexts.add('BeforeUpdate');
        if (trig.UsageAfterUpdate) contexts.add('AfterUpdate');
        if (trig.UsageBeforeDelete) contexts.add('BeforeDelete');
        if (trig.UsageAfterDelete) contexts.add('AfterDelete');
        if (contexts.isEmpty()) contexts.add('Other');
        return contexts;
    }

    /** Record-Triggered Flows only support RecordBeforeSave/RecordAfterSave (both inserts+updates) — not the 6-way before/after x insert/update/delete split Apex Triggers get. */
    private static String contextForFlowTriggerType(String triggerType) {
        if (triggerType == 'RecordBeforeSave') return 'BeforeSave';
        if (triggerType == 'RecordAfterSave') return 'AfterSave';
        if (triggerType == 'RecordBeforeDelete') return 'BeforeDelete';
        return 'Other';
    }
}
