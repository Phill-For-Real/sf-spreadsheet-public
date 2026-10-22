import type { LineValueChange } from "../../types/financialSpread";

/**
 * Builds a single GraphQL request body string that creates or updates every
 * changed Financial_Line_Value__c cell in one HTTP round trip, mixing
 * aliased Financial_Line_Value__cCreate and Financial_Line_Value__cUpdate
 * mutations under one `uiapi(input: { allOrNone: false })` block — both
 * mutation kinds are valid together in the same request, same as
 * data/graphql/buildMutation.ts does for pure updates on Opportunity/Account.
 *
 * Create vs. Update is decided per-change by the caller (see
 * editing/financialSaveCoordinator.ts): a change carries
 * `existingLineValueId` when a Financial_Line_Value__c already exists for
 * that (period, code) pair, in which case this builds an Update; otherwise
 * it builds a Create with the period + code supplied directly, since there
 * is no database-level uniqueness constraint on (Financial_Period__c,
 * Line_Item_Code__c) to rely on — Salesforce Unique fields can't span a
 * relationship field, so "does a value already exist for this cell" must be
 * answered from data already loaded into the draft store, not from the
 * server at save time.
 */
export function buildFinancialLineValueMutation(
	changes: LineValueChange[],
): { query: string; aliasMap: Map<string, LineValueChange> } {
	const aliasMap = new Map<string, LineValueChange>();
	const operations: string[] = [];

	changes.forEach((change, index) => {
		const alias = `lv${index}`;
		aliasMap.set(alias, change);

		if (change.existingLineValueId) {
			operations.push(`
				${alias}: Financial_Line_Value__cUpdate(input: {
					Financial_Line_Value__c: {
						Value__c: ${formatCurrencyForGraphQL(change.newValue)}
					}
					Id: "${change.existingLineValueId}"
				}) {
					Record {
						Id
					}
				}`);
		} else {
			operations.push(`
				${alias}: Financial_Line_Value__cCreate(input: {
					Financial_Line_Value__c: {
						Financial_Period__c: "${change.periodId}"
						Line_Item_Code__c: ${JSON.stringify(change.lineItemCode)}
						Value__c: ${formatCurrencyForGraphQL(change.newValue)}
					}
				}) {
					Record {
						Id
					}
				}`);
		}
	});

	const query = `
mutation BulkUpsertLineValues {
	uiapi(input: { allOrNone: false }) {
		${operations.join("\n")}
	}
}`;

	return { query, aliasMap };
}

function formatCurrencyForGraphQL(value: number | null): string {
	if (value === null || Number.isNaN(value)) return "null";
	return String(value);
}
