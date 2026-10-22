import { createDataSDK } from "@salesforce/sdk-data";
import type { PageResult, QueryOptions, RecordChange, RecordRepository, SaveFailure, SaveResult } from "../../types/query";
import type { FieldMetadata, LoadedRecord } from "../../types/record";
import { mapGraphQLNodeToRecord, type GraphQLRecordNode } from "../mappers/graphqlRecordMapper";
import { fetchFieldMetadata } from "../metadata/salesforceMetadataService";
import { getObjectQueryConfig } from "./objectQueryConfig";
import { buildBulkUpdateMutation } from "../graphql/buildMutation";
import { chunk, runWithBoundedConcurrency } from "./concurrency";

interface GraphQLConnectionResponse {
	uiapi: {
		query: Record<
			string,
			{
				edges: ({ node: GraphQLRecordNode } | null)[] | null;
				pageInfo: { hasNextPage: boolean; endCursor: string | null };
				totalCount: number;
			} | null
		>;
	};
}

interface GraphQLByIdsResponse {
	uiapi: {
		query: Record<string, { edges: ({ node: GraphQLRecordNode } | null)[] | null } | null>;
	};
}

/** Max records updated per GraphQL mutation request. Each aliased mutation is a separate operation within the request, so this keeps individual requests from growing unbounded on very large bulk saves. */
const MUTATION_BATCH_SIZE = 20;
/** Max concurrent in-flight mutation batch requests. */
const MUTATION_CONCURRENCY = 3;

/**
 * Real Salesforce-backed implementation of `RecordRepository`, using the
 * Data SDK's GraphQL and REST (`fetch`) capabilities per AGENT.md's data
 * access rules: GraphQL for queries/mutations, UI API REST via `sdk.fetch?.()`
 * for metadata that GraphQL doesn't expose (object-info, picklist values).
 *
 * `loadPage` and `updateRecords` never assume the Data SDK's query cache
 * behaves like a server-push subscription — each call is a fresh request,
 * and refresh is just calling `loadPage` again.
 */
export class SalesforceRecordRepository implements RecordRepository {
	async getFieldMetadata(objectApiName: string): Promise<FieldMetadata[]> {
		const config = getObjectQueryConfig(objectApiName);
		return fetchFieldMetadata(objectApiName, config.relationshipFields);
	}

	async loadPage(options: QueryOptions): Promise<PageResult> {
		const config = getObjectQueryConfig(options.objectApiName);
		const sdk = await createDataSDK();

		const where = buildWhereClause(options.filters);
		const orderBy = buildOrderByClause(options.sort);

		const response = await sdk.graphql?.<GraphQLConnectionResponse>(config.searchQuery, {
			first: options.first,
			after: options.after,
			where,
			orderBy,
		});

		if (!response) {
			throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
		}
		if (response.errors?.length) {
			throw new Error(`Failed to load ${options.objectApiName} records: ${response.errors.map((e) => e.message).join("; ")}`);
		}

		const connection = response.data?.uiapi?.query?.[options.objectApiName];
		if (!connection) {
			return { records: [], pageInfo: { hasNextPage: false }, totalCount: 0 };
		}

		const records = (connection.edges ?? [])
			.filter((edge): edge is { node: GraphQLRecordNode } => edge !== null && edge.node !== null)
			.map((edge) => mapGraphQLNodeToRecord(options.objectApiName, edge.node, config.fieldPaths));

		return {
			records,
			pageInfo: {
				hasNextPage: connection.pageInfo.hasNextPage,
				endCursor: connection.pageInfo.endCursor ?? undefined,
			},
			totalCount: connection.totalCount,
		};
	}

	async updateRecords(changes: RecordChange[]): Promise<SaveResult> {
		if (changes.length === 0) {
			return { successes: [], failures: [], refreshedRecords: [] };
		}

		const sdk = await createDataSDK();
		const batches = chunk(changes, MUTATION_BATCH_SIZE);

		const batchResults = await runWithBoundedConcurrency(batches, MUTATION_CONCURRENCY, async (batch) => {
			const { query, aliasMap } = buildBulkUpdateMutation(batch);
			const response = await sdk.graphql?.<Record<string, unknown>>(query);

			const successes: SaveResult["successes"] = [];
			const failures: SaveFailure[] = [];
			const refreshedRecords: LoadedRecord[] = [];

			if (!response) {
				for (const change of batch) {
					failures.push({ objectApiName: change.objectApiName, recordId: change.recordId, message: "Salesforce GraphQL is unavailable." });
				}
				return { successes, failures, refreshedRecords };
			}

			// HTTP 200 does not imply success for every aliased mutation — each
			// aliased operation that failed shows up as `null` under its alias
			// in `data.uiapi` and has a matching entry (keyed by `path`) in the
			// top-level `errors` array (allOrNone: false — see buildMutation.ts).
			const errorsByAlias = new Map<string, string>();
			for (const error of response.errors ?? []) {
				const alias = error.path?.[error.path.length - 1];
				if (alias) errorsByAlias.set(alias, error.message);
			}

			const data = response.data as { uiapi?: Record<string, { Record?: { Id: string; LastModifiedDate?: { value: string } } } | null> } | undefined;

			for (const [alias, change] of aliasMap.entries()) {
				const operationResult = data?.uiapi?.[alias];
				const errorMessage = errorsByAlias.get(alias);

				if (errorMessage || !operationResult?.Record) {
					failures.push({
						objectApiName: change.objectApiName,
						recordId: change.recordId,
						message: errorMessage ?? "Salesforce rejected this update for an unknown reason.",
					});
					continue;
				}

				successes.push({ objectApiName: change.objectApiName, recordId: change.recordId });
			}

			return { successes, failures, refreshedRecords };
		});

		const successes = batchResults.flatMap((r) => r.successes);
		const failures = batchResults.flatMap((r) => r.failures);

		const refreshedRecords = successes.length > 0 ? await this.refetchByIds(changes[0].objectApiName, successes.map((s) => s.recordId)) : [];

		return { successes, failures, refreshedRecords };
	}

	private async refetchByIds(objectApiName: string, recordIds: string[]): Promise<LoadedRecord[]> {
		const config = getObjectQueryConfig(objectApiName);
		const sdk = await createDataSDK();

		const response = await sdk.graphql?.<GraphQLByIdsResponse>(config.byIdsQuery, { ids: recordIds });
		if (!response || response.errors?.length) return [];

		const connection = response.data?.uiapi?.query?.[objectApiName];
		if (!connection) return [];

		return (connection.edges ?? [])
			.filter((edge): edge is { node: GraphQLRecordNode } => edge !== null && edge.node !== null)
			.map((edge) => mapGraphQLNodeToRecord(objectApiName, edge.node, config.fieldPaths));
	}
}

function buildWhereClause(filters?: QueryOptions["filters"]): Record<string, unknown> | undefined {
	if (!filters || filters.length === 0) return undefined;
	const clauses = filters.map((filter) => ({ [filter.fieldApiName]: { [filter.operator]: filter.value } }));
	return clauses.length === 1 ? clauses[0] : { and: clauses };
}

/**
 * Builds the `orderBy` variable as a single `<Object>_OrderBy` object, not a
 * list — the UI API GraphQL schema's `orderBy` argument takes one object
 * with one key per sorted field (e.g. `{ Name: { order: ASC }, Amount: { order: DESC } }`),
 * matching the existing `buildOrderBy` convention in
 * `features/object-search/utils/sortUtils.ts`. Passing a list here
 * (`[Account_OrderBy!]`) is a schema type mismatch and fails with
 * `VariableTypeMismatch`.
 */
function buildOrderByClause(sort?: QueryOptions["sort"]): Record<string, unknown> | undefined {
	if (!sort || sort.length === 0) return undefined;
	const orderBy: Record<string, unknown> = {};
	for (const spec of sort) {
		orderBy[spec.fieldApiName] = { order: spec.direction === "ASC" ? "ASC" : "DESC", nulls: "LAST" };
	}
	return orderBy;
}
