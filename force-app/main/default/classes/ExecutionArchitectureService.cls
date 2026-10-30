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
 * likewise a plain queryable object confirmed live — no Tooling API, no
 * callout, for either.
 *
 * TriggerObjectOrEventId is usually the object's real API name already
 * (confirmed live, e.g. "Opportunity", "WorkOrder" — matching
 * ApexTrigger.TableEnumOrId's namespace exactly), but for some
 * managed-package objects it's instead an opaque EntityDefinition
 * DurableId (e.g. "01Iak00000FatA5" for et4ae5__SendDefinition__c) that
 * must be resolved via EntityDefinition to get a usable API name.
 * EntityDefinition.DurableId round-trips both forms uniformly — querying
 * it with every distinct TriggerObjectOrEventId value (whether already an
 * API name or an opaque Id) returns the right QualifiedApiName either
 * way, confirmed live. TriggerObjectOrEventLabel is the human-readable
 * label ("Work Order" for API name "WorkOrder") and must NOT be used as
 * objectApiName — it would silently break object-name matching between
 * triggers and flows in the frontend's risk matrix. EntityDefinition, like
 * ApexTrigger and FlowDefinitionView, is plain-SOQL queryable from Apex
 * with no callout (confirmed live, 0 callouts used).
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
            List<FlowDefinitionView> flows = [
                SELECT Id, ApiName, TriggerType, TriggerObjectOrEventId, ProcessType, IsActive
                FROM FlowDefinitionView
                WHERE TriggerType != null AND TriggerObjectOrEventId != null AND IsActive = true
            ];

            Set<String> triggerObjectIds = new Set<String>();
            for (FlowDefinitionView flow : flows) {
                triggerObjectIds.add(flow.TriggerObjectOrEventId);
            }
            Map<String, String> apiNameByDurableId = new Map<String, String>();
            if (!triggerObjectIds.isEmpty() && Schema.sObjectType.EntityDefinition.isAccessible()) {
                for (EntityDefinition def : [
                    SELECT DurableId, QualifiedApiName
                    FROM EntityDefinition
                    WHERE DurableId IN :triggerObjectIds
                ]) {
                    apiNameByDurableId.put(def.DurableId, def.QualifiedApiName);
                }
            }

            for (FlowDefinitionView flow : flows) {
                AutomationDTO dto = new AutomationDTO();
                dto.id = flow.Id;
                dto.automationType = 'Flow';
                dto.name = flow.ApiName;
                dto.objectApiName = apiNameByDurableId.containsKey(flow.TriggerObjectOrEventId)
                    ? apiNameByDurableId.get(flow.TriggerObjectOrEventId)
                    : flow.TriggerObjectOrEventId;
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
