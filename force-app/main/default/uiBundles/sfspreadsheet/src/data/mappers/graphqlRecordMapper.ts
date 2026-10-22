import type { LoadedRecord } from "../../types/record";

interface GraphQLFieldValue {
	value?: unknown;
	displayValue?: string | null;
}

/**
 * A UI API GraphQL record node is a flat map of scalar field values plus
 * nested relationship objects (e.g. `Account: { Name: { value, displayValue } }`).
 * This type captures that shape loosely since the exact fields vary by query.
 */
export type GraphQLRecordNode = {
	Id: string;
	LastModifiedDate?: GraphQLFieldValue | null;
} & Record<string, unknown>;

/**
 * Flattens a UI API GraphQL record node into this app's `LoadedRecord`
 * shape. Scalar fields map directly; relationship fields are flattened to
 * dotted keys (e.g. `Account.Name`) matching the dotted field API names used
 * throughout the grid and field metadata for read-only relationship columns.
 *
 * `fieldPaths` lists every field the caller expects, including dotted
 * relationship paths, so columns the server returned as `null` (inaccessible
 * via field-level security, per the `@optional` directive) still appear with
 * an empty value rather than being silently dropped.
 */
export function mapGraphQLNodeToRecord(
	objectApiName: string,
	node: GraphQLRecordNode,
	fieldPaths: string[],
): LoadedRecord {
	const fields: LoadedRecord["fields"] = {};

	for (const path of fieldPaths) {
		const parts = path.split(".");
		let cursor: unknown = node;
		for (const part of parts) {
			if (cursor === null || cursor === undefined) break;
			cursor = (cursor as Record<string, unknown>)[part];
		}
		const fieldValue = cursor as GraphQLFieldValue | null | undefined;
		fields[path] = {
			value: fieldValue?.value ?? null,
			displayValue: fieldValue?.displayValue ?? null,
		};
	}

	return {
		key: { objectApiName, recordId: node.Id },
		lastModifiedDate: typeof node.LastModifiedDate?.value === "string" ? node.LastModifiedDate.value : undefined,
		fields,
	};
}
