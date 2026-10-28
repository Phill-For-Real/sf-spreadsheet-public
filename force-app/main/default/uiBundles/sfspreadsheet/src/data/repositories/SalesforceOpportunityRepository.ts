import { createDataSDK } from "@salesforce/sdk-data";
import type { FieldMetadata, LoadedRecord, PageResult } from "../../types/record";
import type { QueryOptions, RecordChange, RecordRepository, SaveFailure, SaveResult } from "../../types/recordRepository";
import { mapGraphQLNodeToRecord, type GraphQLRecordNode } from "../mappers/graphqlRecordMapper";
import { fetchFieldMetadata } from "../metadata/salesforceMetadataService";
import { buildBulkUpdateMutation } from "../graphql/buildMutation";
import { buildOrderByClause, buildWhereClause } from "./graphqlFilterBuilder";
import { chunk, runWithBoundedConcurrency } from "./concurrency";

import SEARCH_OPPORTUNITIES from "../graphql/opportunity/searchOpportunities.graphql?raw";
import GET_OPPORTUNITIES_BY_IDS from "../graphql/opportunity/getOpportunitiesByIds.graphql?raw";

const OBJECT_API_NAME = "Opportunity";
const FIELD_PATHS = ["Name", "Account.Name", "StageName", "Amount", "CloseDate", "Probability", "NextStep", "Owner.Name", "LastModifiedDate"];
const RELATIONSHIP_FIELDS = [
	{ fieldApiName: "Account.Name", label: "Account Name" },
	{ fieldApiName: "Owner.Name", label: "Opportunity Owner" },
];

/** Max records updated per GraphQL mutation request, and max concurrent in-flight batch requests — same values as SalesforceFinancialSpreadRepository's bulk update. */
const MUTATION_BATCH_SIZE = 20;
const MUTATION_CONCURRENCY = 3;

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

/**
 * Real Salesforce-backed `RecordRepository` for Opportunity, using the Data
 * SDK's GraphQL (queries/mutations) and REST `sdk.fetch?.()` (object-info
 * metadata) capabilities — the per-object repository worked example every
 * other new single-object repository in this effort follows exactly.
 */
export class SalesforceOpportunityRepository implements RecordRepository {
	async getFieldMetadata(fields?: string[]): Promise<FieldMetadata[]> {
		return fetchFieldMetadata(OBJECT_API_NAME, RELATIONSHIP_FIELDS, fields);
	}

	async loadPage(options: QueryOptions): Promise<PageResult> {
		const sdk = await createDataSDK();

		const where = buildWhereClause(options.filters);
		const orderBy = buildOrderByClause(options.sort);

		const response = await sdk.graphql?.<GraphQLConnectionResponse>(SEARCH_OPPORTUNITIES, {
			first: options.first,
			after: options.after,
			where,
			orderBy,
		});

		if (!response) {
			throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
		}
		if (response.errors?.length) {
			throw new Error(`Failed to load Opportunity records: ${response.errors.map((e) => e.message).join("; ")}`);
		}

		const connection = response.data?.uiapi?.query?.[OBJECT_API_NAME];
		if (!connection) {
			return { records: [], pageInfo: { hasNextPage: false }, totalCount: 0 };
		}

		const records = (connection.edges ?? [])
			.filter((edge): edge is { node: GraphQLRecordNode } => edge !== null && edge.node !== null)
			.map((edge) => mapGraphQLNodeToRecord(OBJECT_API_NAME, edge.node, FIELD_PATHS));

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
			const { query, aliasMap } = buildBulkUpdateMutation(OBJECT_API_NAME, batch);
			const response = await sdk.graphql?.<Record<string, unknown>>(query);

			const successes: SaveResult["successes"] = [];
			const failures: SaveFailure[] = [];

			if (!response) {
				for (const change of batch) {
					failures.push({ recordId: change.recordId, message: "Salesforce GraphQL is unavailable." });
				}
				return { successes, failures };
			}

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
						recordId: change.recordId,
						message: errorMessage ?? "Salesforce rejected this update for an unknown reason.",
					});
					continue;
				}

				successes.push({ objectApiName: OBJECT_API_NAME, recordId: change.recordId });
			}

			return { successes, failures };
		});

		const successes = batchResults.flatMap((r) => r.successes);
		const failures = batchResults.flatMap((r) => r.failures);

		const refreshedRecords = successes.length > 0 ? await this.refetchByIds(successes.map((s) => s.recordId)) : [];

		return { successes, failures, refreshedRecords };
	}

	private async refetchByIds(recordIds: string[]): Promise<LoadedRecord[]> {
		const sdk = await createDataSDK();

		const response = await sdk.graphql?.<GraphQLByIdsResponse>(GET_OPPORTUNITIES_BY_IDS, { ids: recordIds });
		if (!response || response.errors?.length) return [];

		const connection = response.data?.uiapi?.query?.[OBJECT_API_NAME];
		if (!connection) return [];

		return (connection.edges ?? [])
			.filter((edge): edge is { node: GraphQLRecordNode } => edge !== null && edge.node !== null)
			.map((edge) => mapGraphQLNodeToRecord(OBJECT_API_NAME, edge.node, FIELD_PATHS));
	}
}
