/**
 * Apex REST endpoint reading the two Custom Metadata Types backing the
 * financial-spreading grid templates: Financial_Line_Item__mdt and
 * Spread_Subject_Mapping__mdt. CMTs are not reachable via GraphQL or UI API
 * REST, and the classic SOQL REST query endpoint 401s when called from a UI
 * Bundle via sdk.fetch?.() (it needs auth that SDK wrapper doesn't attach).
 * Apex REST (/services/apexrest/*) is a supported sdk.fetch?.() path, and
 * Apex has no restriction querying __mdt types, so this is the sanctioned
 * way to read them. Must never be used for business-record reads — those
 * stay on GraphQL exclusively everywhere else in this app.
 *
 * DTO member names are camelCase, not the field API names
 * (Statement_Type__c, etc.) — Apex rejects a double underscore in a
 * user-declared identifier, so the `__c` suffix can only appear in SOQL/
 * field references, never in a variable or class-member name. These names
 * are chosen to match LineItemTemplateRow (types/financialSpread.ts)
 * directly, so financialLineItemService.ts needs no field-by-field mapping.
 */
@RestResource(urlMapping='/FinancialLineItems/*')
global with sharing class FinancialLineItemRestService {

    global class LineItemDTO {
        global String statementType;
        global String code;
        global String label;
        global Decimal sortOrder;
        global Decimal indentLevel;
        global String rowType;
        global Boolean isCalculated;
        global Boolean isEditable;
        global String formula;
        global Boolean isDetailAggregated;
    }

    global class MappingDTO {
        global String statementType;
        global Decimal sortOrder;
    }

    @HttpGet
    global static void handleGet() {
        RestRequest req = RestContext.request;
        RestResponse res = RestContext.response;
        Map<String, String> params = req.params;
        String mode = params.get('mode');

        Object result;
        if (mode == 'template') {
            result = getLineItemTemplate(params.get('statementType'));
        } else if (mode == 'mapping') {
            result = getSubjectMapping(params.get('subjectObjectApiName'));
        } else {
            res.statusCode = 400;
            res.responseBody = Blob.valueOf(JSON.serialize(new Map<String, String>{ 'error' => 'Unknown or missing mode parameter.' }));
            return;
        }

        res.statusCode = 200;
        res.responseBody = Blob.valueOf(JSON.serialize(result));
    }

    private static List<LineItemDTO> getLineItemTemplate(String statementType) {
        List<LineItemDTO> rows = new List<LineItemDTO>();
        for (Financial_Line_Item__mdt mdt : [
            SELECT Statement_Type__c, Code__c, Label__c, Sort_Order__c, Indent_Level__c, Row_Type__c, Is_Calculated__c, Is_Editable__c, Formula__c, Is_Detail_Aggregated__c
            FROM Financial_Line_Item__mdt
            WHERE Statement_Type__c = :statementType
            ORDER BY Sort_Order__c ASC
        ]) {
            LineItemDTO dto = new LineItemDTO();
            dto.statementType = mdt.Statement_Type__c;
            dto.code = mdt.Code__c;
            dto.label = mdt.Label__c;
            dto.sortOrder = mdt.Sort_Order__c;
            dto.indentLevel = mdt.Indent_Level__c;
            dto.rowType = mdt.Row_Type__c;
            dto.isCalculated = mdt.Is_Calculated__c;
            dto.isEditable = mdt.Is_Editable__c;
            dto.formula = mdt.Formula__c;
            dto.isDetailAggregated = mdt.Is_Detail_Aggregated__c;
            rows.add(dto);
        }
        return rows;
    }

    private static List<MappingDTO> getSubjectMapping(String subjectObjectApiName) {
        List<MappingDTO> rows = new List<MappingDTO>();
        for (Spread_Subject_Mapping__mdt mdt : [
            SELECT Statement_Type__c, Sort_Order__c
            FROM Spread_Subject_Mapping__mdt
            WHERE Subject_Object_Api_Name__c = :subjectObjectApiName
            ORDER BY Sort_Order__c ASC
        ]) {
            MappingDTO dto = new MappingDTO();
            dto.statementType = mdt.Statement_Type__c;
            dto.sortOrder = mdt.Sort_Order__c;
            rows.add(dto);
        }
        return rows;
    }
}
