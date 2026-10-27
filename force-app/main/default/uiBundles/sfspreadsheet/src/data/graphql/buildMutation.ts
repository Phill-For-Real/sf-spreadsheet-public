import type { RecordChange } from "../../types/recordRepository";

/**
 * Builds a single GraphQL request body string that updates every record in
 * `changes` as one HTTP round trip, using a uniquely aliased
 * `<Object>Update` mutation per record (required by the UI API GraphQL
 * schema — `AccountUpdate`, `OpportunityUpdate`, etc.) and `allOrNone: false`
 * so one record's failure doesn't roll back the others (per the UI API
 * GraphQL docs: "only operations that fail are rolled back ... allowing
 * other successful operations to execute"). All `changes` must belong to
 * the same object — callers are always a single-object `RecordRepository`.
 *
 * Field values are embedded as a `<Object>UpdateRepresentation` object
 * (bare scalars per field, not `{value: ...}` wrappers — update inputs take
 * plain values; only query responses use the value/displayValue wrapper).
 */
export function buildBulkUpdateMutation(
	objectApiName: string,
	changes: RecordChange[],
): { query: string; aliasMap: Map<string, RecordChange> } {
	const aliasMap = new Map<string, RecordChange>();
	const operations: string[] = [];

	changes.forEach((change, index) => {
		const alias = `u${index}`;
		aliasMap.set(alias, change);

		const fieldAssignments = Object.entries(change.fields)
			.map(([field, value]) => `${field}: ${formatScalarForGraphQL(value)}`)
			.join("\n\t\t\t\t");

		operations.push(`
			${alias}: ${objectApiName}Update(input: {
				${objectApiName}: {
					${fieldAssignments}
				}
				Id: "${change.recordId}"
			}) {
				Record {
					Id
					LastModifiedDate {
						value
					}
				}
			}`);
	});

	const query = `
mutation BulkUpdate {
	uiapi(input: { allOrNone: false }) {
		${operations.join("\n")}
	}
}`;

	return { query, aliasMap };
}

function formatScalarForGraphQL(value: unknown): string {
	if (value === null || value === undefined) return "null";
	if (typeof value === "number") return String(value);
	if (typeof value === "boolean") return String(value);
	return JSON.stringify(String(value));
}
