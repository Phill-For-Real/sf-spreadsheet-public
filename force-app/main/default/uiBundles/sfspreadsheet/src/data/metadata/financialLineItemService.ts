import { createDataSDK } from "@salesforce/sdk-data";
import type { LineItemTemplateRow } from "../../types/financialSpread";

interface SpreadSubjectMappingRecord {
	statementType: string;
	sortOrder: number;
}

/**
 * Calls the FinancialLineItemRestService Apex REST endpoint
 * (`/services/apexrest/FinancialLineItems`) via `sdk.fetch?.()`. Custom
 * Metadata Types (Financial_Line_Item__mdt, Spread_Subject_Mapping__mdt) are
 * not reachable via GraphQL or UI API REST, and the classic SOQL REST query
 * endpoint 401s from a UI Bundle session (sdk.fetch?.()'s documented scope
 * excludes it — only /services/apexrest/*, /ui-api/*, /chatter/* are
 * supported). Apex REST has no such restriction, so this is the one place in
 * the app that reads through it instead of GraphQL. The Apex side returns
 * DTOs with camelCase member names (Apex rejects a double underscore in a
 * user-declared identifier, so field API names like `Statement_Type__c`
 * can't be used as member names there) chosen to match the shapes below
 * directly, so no field-by-field remapping is needed here.
 */
async function callFinancialLineItemsEndpoint<T>(params: Record<string, string>): Promise<T> {
	const sdk = await createDataSDK();
	const query = new URLSearchParams(params).toString();
	const response = await sdk.fetch?.(`/services/apexrest/FinancialLineItems?${query}`);
	if (!response || !response.ok) {
		throw new Error(`Financial line item metadata request failed: ${response?.status ?? "no response"} (${query})`);
	}
	return (await response.json()) as T;
}

/**
 * Reads the Financial_Line_Item__mdt rows for one statement type, ordered
 * for direct use as grid rows.
 */
export async function getLineItemTemplate(statementType: string): Promise<LineItemTemplateRow[]> {
	return callFinancialLineItemsEndpoint<LineItemTemplateRow[]>({ mode: "template", statementType });
}

/**
 * Reads which statement types apply to a given subject object type (e.g.
 * "Account" -> ["IncomeStatement", "BalanceSheet"]), driven entirely by
 * Spread_Subject_Mapping__mdt data — never hardcoded in the UI. This is
 * what makes adding a third subject type a metadata-only change.
 */
export async function getApplicableStatementTypes(subjectObjectApiName: string): Promise<string[]> {
	const records = await callFinancialLineItemsEndpoint<SpreadSubjectMappingRecord[]>({ mode: "mapping", subjectObjectApiName });
	return records.map((r) => r.statementType);
}
