import type { RecordChange } from "../../types/query";

/**
 * Builds a single GraphQL request body string that updates every record in
 * `changes` as one HTTP round trip, using a uniquely aliased
 * `<Object>Update` mutation per record (required by the UI API GraphQL
 * schema — `AccountUpdate`, `OpportunityUpdate`, etc. — see
 * mutations-schema.html) and `allOrNone: false` so one record's failure
 * doesn't roll back the others (per mutations-use.html's documented
 * behavior: "only operations that fail are rolled back ... allowing other
 * successful operations to execute").
 *
 * Field values are embedded as a `<Object>UpdateRepresentation` object
 * (bare scalars per field, not `{value: ...}` wrappers — update inputs take
 * plain values; only query responses use the value/displayValue wrapper).
 */
export function buildBulkUpdateMutation(changes: RecordChange[]): { query: string; aliasMap: Map<string, RecordChange> } {
	const aliasMap = new Map<string, RecordChange>();
	const operations: string[] = [];

	changes.forEach((change, index) => {
		const alias = `u${index}`;
		aliasMap.set(alias, change);

		const fieldAssignments = Object.entries(change.fields)
			.map(([field, value]) => `${field}: ${formatScalarForGraphQL(value)}`)
			.join("\n\t\t\t\t");

		operations.push(`
			${alias}: ${change.objectApiName}Update(input: {
				${change.objectApiName}: {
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
