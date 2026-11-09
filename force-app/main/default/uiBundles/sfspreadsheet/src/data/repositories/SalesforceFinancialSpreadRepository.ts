import { createDataSDK } from "@salesforce/sdk-data";
import type {
	AssumptionsInput,
	ConsolidationResult,
	FinancialAssumptions,
	FinancialDetailItem,
	FinancialSpreadRepository,
	LineItemTemplateRow,
	LineValue,
	LineValueChange,
	LineValueSaveFailure,
	LineValueSaveResult,
	LinkedAsset,
	NewDetailItemInput,
	NewPeriodInput,
	NewSpreadInput,
	Period,
	SpreadSummary,
	SubjectDetails,
	SubjectRef,
	UpdateDetailItemInput,
} from "../../types/financialSpread";
import { getApplicableStatementTypes, getLineItemTemplate } from "../metadata/financialLineItemService";
import {
	mapAssumptionNode,
	mapDetailItemNode,
	mapLineValueNode,
	mapPeriodNode,
	mapSpreadNode,
	type AssumptionNode,
	type DetailItemNode,
	type LineValueNode,
	type PeriodNode,
	type SpreadNode,
} from "../mappers/financialSpreadMapper";
import { subjectFieldFor } from "../financialSpread/subjectFieldResolver";
import { buildFinancialLineValueMutation } from "../graphql/buildFinancialLineValueMutation";
import { chunk, runWithBoundedConcurrency } from "./concurrency";

import SEARCH_SPREADS_BY_ACCOUNT from "../graphql/financialSpread/searchSpreadsByAccount.graphql?raw";
import SEARCH_SPREADS_BY_CONTACT from "../graphql/financialSpread/searchSpreadsByContact.graphql?raw";
import LIST_RECENT_SPREADS from "../graphql/financialSpread/listRecentSpreads.graphql?raw";
import LIST_RECENT_SPREADS_BY_CATEGORY from "../graphql/financialSpread/listRecentSpreadsByCategory.graphql?raw";
import GET_SPREAD_BY_ID from "../graphql/financialSpread/getSpreadById.graphql?raw";
import GET_PERIODS_FOR_SPREAD from "../graphql/financialSpread/getPeriodsForSpread.graphql?raw";
import GET_LINE_VALUES_FOR_PERIODS from "../graphql/financialSpread/getLineValuesForPeriods.graphql?raw";
import CREATE_SPREAD from "../graphql/financialSpread/createSpread.graphql?raw";
import CREATE_PERIOD from "../graphql/financialSpread/createPeriod.graphql?raw";
import DELETE_PERIOD from "../graphql/financialSpread/deletePeriod.graphql?raw";
import GET_ASSUMPTIONS_FOR_SPREAD from "../graphql/financialSpread/getAssumptionsForSpread.graphql?raw";
import CREATE_ASSUMPTIONS from "../graphql/financialSpread/createAssumptions.graphql?raw";
import UPDATE_ASSUMPTIONS from "../graphql/financialSpread/updateAssumptions.graphql?raw";
import LIST_CONSOLIDATION_CANDIDATES from "../graphql/financialSpread/listConsolidationCandidates.graphql?raw";
import GET_ACCOUNT_BY_ID from "../graphql/financialSpread/getAccountById.graphql?raw";
import GET_CONTACT_BY_ID from "../graphql/financialSpread/getContactById.graphql?raw";
import GET_LOCATION_BY_ID from "../graphql/financialSpread/getLocationById.graphql?raw";
import GET_ASSET_BY_ID from "../graphql/financialSpread/getAssetById.graphql?raw";
import GET_DETAIL_ITEMS_FOR_PERIODS from "../graphql/financialSpread/getDetailItemsForPeriods.graphql?raw";
import CREATE_DETAIL_ITEM from "../graphql/financialSpread/createDetailItem.graphql?raw";
import UPDATE_DETAIL_ITEM from "../graphql/financialSpread/updateDetailItem.graphql?raw";
import DELETE_DETAIL_ITEM from "../graphql/financialSpread/deleteDetailItem.graphql?raw";

/** Max line-value mutations per GraphQL request, and max concurrent in-flight batch requests — same rationale and same values as SalesforceRecordRepository's bulk update. */
const MUTATION_BATCH_SIZE = 20;
const MUTATION_CONCURRENCY = 3;

interface SpreadConnectionResponse {
	uiapi: {
		query: {
			Financial_Spread__c: { edges: ({ node: SpreadNode } | null)[] | null } | null;
		};
	};
}

interface PeriodConnectionResponse {
	uiapi: {
		query: {
			Financial_Period__c: { edges: ({ node: PeriodNode } | null)[] | null } | null;
		};
	};
}

interface LineValueConnectionResponse {
	uiapi: {
		query: {
			Financial_Line_Value__c: { edges: ({ node: LineValueNode } | null)[] | null } | null;
		};
	};
}

interface AssumptionConnectionResponse {
	uiapi: {
		query: {
			Financial_Assumption__c: { edges: ({ node: AssumptionNode } | null)[] | null } | null;
		};
	};
}

interface AccountDetailsResponse {
	uiapi: {
		query: {
			Account: { edges: ({ node: { Id: string; Name?: { value?: string | null } | null; Industry?: { value?: string | null } | null; Phone?: { value?: string | null } | null; Website?: { value?: string | null } | null; Owner?: { Name?: { value?: string | null } | null } | null } } | null)[] | null } | null;
		};
	};
}

interface ContactDetailsResponse {
	uiapi: {
		query: {
			Contact: { edges: ({ node: { Id: string; FirstName?: { value?: string | null } | null; LastName?: { value?: string | null } | null; Email?: { value?: string | null } | null; Phone?: { value?: string | null } | null; Account?: { Name?: { value?: string | null } | null } | null } } | null)[] | null } | null;
		};
	};
}

interface LocationDetailsResponse {
	uiapi: {
		query: {
			Location: {
				edges:
					| ({
							node: {
								Id: string;
								Name?: { value?: string | null } | null;
								Addresses?: {
									edges: ({ node: { Id: string; Address?: { Street?: { value?: string | null } | null; City?: { value?: string | null } | null; State?: { value?: string | null } | null; PostalCode?: { value?: string | null } | null } | null } } | null)[] | null;
								} | null;
							};
					  } | null)[]
					| null;
			} | null;
		};
	};
}

interface SpreadDetailsResponse {
	uiapi: {
		query: {
			Financial_Spread__c: { edges: ({ node: SpreadNode & { Primary_Asset__c?: { value?: string | null } | null } } | null)[] | null } | null;
		};
	};
}

interface AssetDetailsResponse {
	uiapi: {
		query: {
			Asset: {
				edges:
					| ({
							node: {
								Id: string;
								Name?: { value?: string | null } | null;
								Description?: { value?: string | null } | null;
								Status?: { value?: string | null } | null;
								SerialNumber?: { value?: string | null } | null;
							};
					  } | null)[]
					| null;
			} | null;
		};
	};
}

interface DetailItemConnectionResponse {
	uiapi: {
		query: {
			Financial_Detail_Item__c: { edges: ({ node: DetailItemNode } | null)[] | null } | null;
		};
	};
}

/**
 * Real Salesforce-backed implementation of `FinancialSpreadRepository`.
 * Business records (Financial_Spread__c, Financial_Period__c,
 * Financial_Line_Value__c) go through GraphQL exclusively, same as
 * SalesforceRecordRepository; the two Custom Metadata Type reads
 * (line-item templates, subject mapping) go through an Apex REST endpoint
 * via data/metadata/financialLineItemService.ts, since CMTs aren't reachable
 * via GraphQL/UI API REST, and the classic SOQL REST query endpoint doesn't
 * work from a UI Bundle session (sdk.fetch?.() doesn't support it).
 *
 * `consolidateSpread` is the one deliberate, explicitly-approved exception
 * to "business records go through GraphQL exclusively": it calls the
 * SpreadConsolidationService Apex REST endpoint
 * (`/services/apexrest/SpreadConsolidation`), because aggregating
 * Financial_Line_Value__c across potentially dozens of child spreads is
 * impractical as client-side GraphQL round-trips. See
 * SpreadConsolidationService.cls's header comment for the full rationale —
 * this exception is scoped to that one operation and must not be read as
 * license to use Apex for any other business-record access in this app.
 */
export class SalesforceFinancialSpreadRepository implements FinancialSpreadRepository {
	async listSpreadsForSubject(subject: SubjectRef): Promise<SpreadSummary[]> {
		const sdk = await createDataSDK();
		const query = subject.objectApiName === "Account" ? SEARCH_SPREADS_BY_ACCOUNT : SEARCH_SPREADS_BY_CONTACT;
		const variableName = subject.objectApiName === "Account" ? "accountId" : "contactId";

		const response = await sdk.graphql?.<SpreadConnectionResponse>(query, { [variableName]: subject.recordId });
		if (!response) throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
		if (response.errors?.length) {
			throw new Error(`Failed to load spreads for ${subject.objectApiName} ${subject.recordId}: ${response.errors.map((e) => e.message).join("; ")}`);
		}

		const edges = response.data?.uiapi?.query?.Financial_Spread__c?.edges ?? [];
		return edges
			.filter((edge): edge is { node: SpreadNode } => edge !== null && edge.node !== null)
			.map((edge) => mapSpreadNode(edge.node));
	}

	async listRecentSpreads(limit = 10, category?: string): Promise<SpreadSummary[]> {
		const sdk = await createDataSDK();
		const response = category
			? await sdk.graphql?.<SpreadConnectionResponse>(LIST_RECENT_SPREADS_BY_CATEGORY, { limit, category })
			: await sdk.graphql?.<SpreadConnectionResponse>(LIST_RECENT_SPREADS, { limit });
		if (!response) throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
		if (response.errors?.length) {
			throw new Error(`Failed to load recent spreads: ${response.errors.map((e) => e.message).join("; ")}`);
		}

		const edges = response.data?.uiapi?.query?.Financial_Spread__c?.edges ?? [];
		return edges
			.filter((edge): edge is { node: SpreadNode } => edge !== null && edge.node !== null)
			.map((edge) => mapSpreadNode(edge.node));
	}

	async getSpread(spreadId: string): Promise<SpreadSummary | null> {
		const sdk = await createDataSDK();
		const response = await sdk.graphql?.<SpreadConnectionResponse>(GET_SPREAD_BY_ID, { spreadId });
		if (!response) throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
		if (response.errors?.length) {
			throw new Error(`Failed to load spread ${spreadId}: ${response.errors.map((e) => e.message).join("; ")}`);
		}

		const edges = response.data?.uiapi?.query?.Financial_Spread__c?.edges ?? [];
		const firstEdge = edges.find((edge): edge is { node: SpreadNode } => edge !== null && edge.node !== null);
		return firstEdge ? mapSpreadNode(firstEdge.node) : null;
	}

	async loadSpread(spreadId: string): Promise<{ periods: Period[]; values: LineValue[] }> {
		const sdk = await createDataSDK();

		const periodsResponse = await sdk.graphql?.<PeriodConnectionResponse>(GET_PERIODS_FOR_SPREAD, { spreadId });
		if (!periodsResponse) throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
		if (periodsResponse.errors?.length) {
			throw new Error(`Failed to load periods for spread ${spreadId}: ${periodsResponse.errors.map((e) => e.message).join("; ")}`);
		}

		const periodEdges = periodsResponse.data?.uiapi?.query?.Financial_Period__c?.edges ?? [];
		const periods = periodEdges
			.filter((edge): edge is { node: PeriodNode } => edge !== null && edge.node !== null)
			.map((edge) => mapPeriodNode(edge.node));

		if (periods.length === 0) {
			return { periods: [], values: [] };
		}

		const periodIds = periods.map((p) => p.periodId);
		const valuesResponse = await sdk.graphql?.<LineValueConnectionResponse>(GET_LINE_VALUES_FOR_PERIODS, { periodIds });
		if (!valuesResponse) throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
		if (valuesResponse.errors?.length) {
			throw new Error(`Failed to load line values for spread ${spreadId}: ${valuesResponse.errors.map((e) => e.message).join("; ")}`);
		}

		const valueEdges = valuesResponse.data?.uiapi?.query?.Financial_Line_Value__c?.edges ?? [];
		const values = valueEdges
			.filter((edge): edge is { node: LineValueNode } => edge !== null && edge.node !== null)
			.map((edge) => mapLineValueNode(edge.node));

		return { periods, values };
	}

	async getApplicableStatementTypes(subjectObjectApiName: string): Promise<string[]> {
		return getApplicableStatementTypes(subjectObjectApiName);
	}

	async getLineItemTemplate(statementType: string): Promise<LineItemTemplateRow[]> {
		return getLineItemTemplate(statementType);
	}

	async createSpread(subject: SubjectRef, input: NewSpreadInput): Promise<SpreadSummary> {
		const sdk = await createDataSDK();
		const subjectField = subjectFieldFor(subject.objectApiName);

		const mutationInput: Record<string, unknown> = {
			[subjectField]: subject.recordId,
			Spread_Label__c: input.label,
			Statement_Category__c: input.statementCategory,
			Status__c: "Draft",
		};
		if (input.relatedOpportunityId) {
			mutationInput.Related_Opportunity__c = input.relatedOpportunityId;
		}

		const response = await sdk.graphql?.<{ uiapi: { Financial_Spread__cCreate: { Record: SpreadNode } } }>(
			CREATE_SPREAD,
			{ input: mutationInput },
		);
		if (!response) throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
		if (response.errors?.length) {
			throw new Error(`Failed to create spread: ${response.errors.map((e) => e.message).join("; ")}`);
		}

		return mapSpreadNode(response.data.uiapi.Financial_Spread__cCreate.Record);
	}

	async createPeriod(spreadId: string, input: NewPeriodInput): Promise<Period> {
		const sdk = await createDataSDK();

		const mutationInput = {
			Financial_Spread__c: spreadId,
			Period_Label__c: input.label,
			Period_End_Date__c: input.endDate,
			Period_Type__c: input.periodType,
			Sequence__c: input.sequence,
			Scenario__c: input.scenario ?? "Base",
		};

		const response = await sdk.graphql?.<{ uiapi: { Financial_Period__cCreate: { Record: PeriodNode } } }>(
			CREATE_PERIOD,
			{ input: mutationInput },
		);
		if (!response) throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
		if (response.errors?.length) {
			throw new Error(`Failed to create period: ${response.errors.map((e) => e.message).join("; ")}`);
		}

		return mapPeriodNode(response.data.uiapi.Financial_Period__cCreate.Record);
	}

	/** Permanently deletes a period; Financial_Period__c's master-detail relationship to Financial_Line_Value__c cascades the delete to every cell under it. */
	async deletePeriod(periodId: string): Promise<void> {
		const sdk = await createDataSDK();
		const response = await sdk.graphql?.<{ uiapi: { Financial_Period__cDelete: { Id: string | null } } }>(
			DELETE_PERIOD,
			{ id: periodId },
		);
		if (!response) throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
		if (response.errors?.length) {
			throw new Error(`Failed to delete period: ${response.errors.map((e) => e.message).join("; ")}`);
		}
	}

	async saveLineValues(changes: LineValueChange[]): Promise<LineValueSaveResult> {
		if (changes.length === 0) {
			return { successes: [], failures: [] };
		}

		const sdk = await createDataSDK();
		const batches = chunk(changes, MUTATION_BATCH_SIZE);

		const batchResults = await runWithBoundedConcurrency(batches, MUTATION_CONCURRENCY, async (batch) => {
			const { query, aliasMap } = buildFinancialLineValueMutation(batch);
			const response = await sdk.graphql?.<Record<string, unknown>>(query);

			const successes: LineValueSaveResult["successes"] = [];
			const failures: LineValueSaveFailure[] = [];

			if (!response) {
				for (const change of batch) {
					failures.push({ periodId: change.periodId, lineItemCode: change.lineItemCode, message: "Salesforce GraphQL is unavailable." });
				}
				return { successes, failures };
			}

			const errorsByAlias = new Map<string, string>();
			for (const error of response.errors ?? []) {
				const alias = error.path?.[error.path.length - 1];
				if (alias) errorsByAlias.set(alias, error.message);
			}

			const data = response.data as { uiapi?: Record<string, { Record?: { Id: string } } | null> } | undefined;

			for (const [alias, change] of aliasMap.entries()) {
				const operationResult = data?.uiapi?.[alias];
				const errorMessage = errorsByAlias.get(alias);

				if (errorMessage || !operationResult?.Record) {
					failures.push({
						periodId: change.periodId,
						lineItemCode: change.lineItemCode,
						message: errorMessage ?? "Salesforce rejected this value for an unknown reason.",
					});
					continue;
				}

				successes.push({ periodId: change.periodId, lineItemCode: change.lineItemCode, lineValueId: operationResult.Record.Id });
			}

			return { successes, failures };
		});

		return {
			successes: batchResults.flatMap((r) => r.successes),
			failures: batchResults.flatMap((r) => r.failures),
		};
	}

	async getAssumptions(spreadId: string): Promise<FinancialAssumptions | null> {
		const sdk = await createDataSDK();
		const response = await sdk.graphql?.<AssumptionConnectionResponse>(GET_ASSUMPTIONS_FOR_SPREAD, { spreadId });
		if (!response) throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
		if (response.errors?.length) {
			throw new Error(`Failed to load assumptions for spread ${spreadId}: ${response.errors.map((e) => e.message).join("; ")}`);
		}

		const edges = response.data?.uiapi?.query?.Financial_Assumption__c?.edges ?? [];
		const firstEdge = edges.find((edge): edge is { node: AssumptionNode } => edge !== null && edge.node !== null);
		return firstEdge ? mapAssumptionNode(firstEdge.node) : null;
	}

	async saveAssumptions(spreadId: string, input: AssumptionsInput, existingAssumptionId?: string): Promise<FinancialAssumptions> {
		const sdk = await createDataSDK();

		if (existingAssumptionId) {
			const mutationInput = {
				Revenue_Growth_Percent__c: input.revenueGrowthPercent,
				COGS_Percent_Of_Revenue__c: input.cogsPercentOfRevenue,
				OpEx_Growth_Percent__c: input.opexGrowthPercent,
			};
			const response = await sdk.graphql?.<{ uiapi: { Financial_Assumption__cUpdate: { Record: AssumptionNode } } }>(
				UPDATE_ASSUMPTIONS,
				{ id: existingAssumptionId, input: mutationInput },
			);
			if (!response) throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
			if (response.errors?.length) {
				throw new Error(`Failed to update assumptions for spread ${spreadId}: ${response.errors.map((e) => e.message).join("; ")}`);
			}
			return mapAssumptionNode(response.data.uiapi.Financial_Assumption__cUpdate.Record);
		}

		const mutationInput = {
			Financial_Spread__c: spreadId,
			Revenue_Growth_Percent__c: input.revenueGrowthPercent,
			COGS_Percent_Of_Revenue__c: input.cogsPercentOfRevenue,
			OpEx_Growth_Percent__c: input.opexGrowthPercent,
		};
		const response = await sdk.graphql?.<{ uiapi: { Financial_Assumption__cCreate: { Record: AssumptionNode } } }>(
			CREATE_ASSUMPTIONS,
			{ input: mutationInput },
		);
		if (!response) throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
		if (response.errors?.length) {
			throw new Error(`Failed to create assumptions for spread ${spreadId}: ${response.errors.map((e) => e.message).join("; ")}`);
		}
		return mapAssumptionNode(response.data.uiapi.Financial_Assumption__cCreate.Record);
	}

	async listConsolidationCandidates(excludeSpreadId: string, searchTerm = ""): Promise<SpreadSummary[]> {
		const sdk = await createDataSDK();
		const labelTerm = `%${searchTerm}%`;
		const response = await sdk.graphql?.<SpreadConnectionResponse>(LIST_CONSOLIDATION_CANDIDATES, { excludeSpreadId, labelTerm });
		if (!response) throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
		if (response.errors?.length) {
			throw new Error(`Failed to load consolidation candidates: ${response.errors.map((e) => e.message).join("; ")}`);
		}

		const edges = response.data?.uiapi?.query?.Financial_Spread__c?.edges ?? [];
		return edges
			.filter((edge): edge is { node: SpreadNode } => edge !== null && edge.node !== null)
			.map((edge) => mapSpreadNode(edge.node));
	}

	/**
	 * Calls the SpreadConsolidationService Apex REST endpoint — see this
	 * class's header comment and SpreadConsolidationService.cls for why
	 * this one operation is an approved exception to GraphQL-only business
	 * record access. Request/response DTOs are camelCase to match the Apex
	 * side's own naming (Apex rejects `__c`-suffixed identifiers as
	 * user-declared member names), matching financialLineItemService.ts's
	 * convention.
	 */
	async consolidateSpread(parentSpreadId: string, childSpreadIds: string[]): Promise<ConsolidationResult> {
		const sdk = await createDataSDK();
		const response = await sdk.fetch?.("/services/apexrest/SpreadConsolidation", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ parentSpreadId, childSpreadIds }),
		});
		if (!response) {
			throw new Error("Salesforce REST is unavailable in this runtime surface.");
		}
		const result = (await response.json()) as ConsolidationResult;
		if (!response.ok || !result.success) {
			throw new Error(result.message || `Consolidation request failed with status ${response.status}.`);
		}
		return result;
	}

	async getSubjectDetails(subject: SubjectRef): Promise<SubjectDetails | null> {
		const sdk = await createDataSDK();

		if (subject.objectApiName === "Account") {
			const response = await sdk.graphql?.<AccountDetailsResponse>(GET_ACCOUNT_BY_ID, { id: subject.recordId });
			if (!response || response.errors?.length) return null;
			const edges = response.data?.uiapi?.query?.Account?.edges ?? [];
			const node = edges[0]?.node;
			if (!node) return null;
			return {
				objectApiName: "Account",
				recordId: node.Id,
				displayName: node.Name?.value ?? node.Id,
				fields: {
					Industry: node.Industry?.value ?? null,
					Phone: node.Phone?.value ?? null,
					Website: node.Website?.value ?? null,
					Owner: node.Owner?.Name?.value ?? null,
				},
			};
		}

		if (subject.objectApiName === "Contact") {
			const response = await sdk.graphql?.<ContactDetailsResponse>(GET_CONTACT_BY_ID, { id: subject.recordId });
			if (!response || response.errors?.length) return null;
			const edges = response.data?.uiapi?.query?.Contact?.edges ?? [];
			const node = edges[0]?.node;
			if (!node) return null;
			const displayName = [node.FirstName?.value, node.LastName?.value].filter(Boolean).join(" ") || node.Id;
			return {
				objectApiName: "Contact",
				recordId: node.Id,
				displayName,
				fields: {
					Email: node.Email?.value ?? null,
					Phone: node.Phone?.value ?? null,
					Account: node.Account?.Name?.value ?? null,
				},
			};
		}

		if (subject.objectApiName === "Location") {
			const response = await sdk.graphql?.<LocationDetailsResponse>(GET_LOCATION_BY_ID, { id: subject.recordId });
			if (!response || response.errors?.length) return null;
			const edges = response.data?.uiapi?.query?.Location?.edges ?? [];
			const node = edges[0]?.node;
			if (!node) return null;
			const addressNode = node.Addresses?.edges?.[0]?.node;
			const address = addressNode?.Address;
			const addressLine = address
				? [address.Street?.value, address.City?.value, address.State?.value, address.PostalCode?.value].filter(Boolean).join(", ")
				: null;
			return {
				objectApiName: "Location",
				recordId: node.Id,
				displayName: node.Name?.value ?? node.Id,
				fields: {
					Address: addressLine || null,
				},
			};
		}

		return null;
	}

	async cloneScenario(spreadId: string, targetScenario: string): Promise<{ periodsCreated: number; valuesCloned: number }> {
		const sdk = await createDataSDK();

		// Get all Base periods for the spread
		const periodsResponse = await sdk.graphql?.<PeriodConnectionResponse>(GET_PERIODS_FOR_SPREAD, { spreadId });
		if (!periodsResponse || periodsResponse.errors?.length) {
			throw new Error(`Failed to load periods for cloning: ${periodsResponse?.errors?.map((e) => e.message).join("; ")}`);
		}

		const edges = periodsResponse.data?.uiapi?.query?.Financial_Period__c?.edges ?? [];
		const allPeriods = edges
			.filter((edge): edge is { node: PeriodNode } => edge !== null && edge.node !== null)
			.map((edge) => mapPeriodNode(edge.node));

		const basePeriods = allPeriods.filter((p) => p.scenario === "Base");
		const basePeriodIds = basePeriods.map((p) => p.periodId);

		// Get line values for Base periods
		const lineValuesResponse = await sdk.graphql?.<LineValueConnectionResponse>(GET_LINE_VALUES_FOR_PERIODS, { periodIds: basePeriodIds });
		if (!lineValuesResponse || lineValuesResponse.errors?.length) {
			throw new Error(`Failed to load line values for cloning: ${lineValuesResponse?.errors?.map((e) => e.message).join("; ")}`);
		}

		const lineValueEdges = lineValuesResponse.data?.uiapi?.query?.Financial_Line_Value__c?.edges ?? [];
		const baseLineValues = lineValueEdges
			.filter((edge): edge is { node: LineValueNode } => edge !== null && edge.node !== null)
			.map((edge) => mapLineValueNode(edge.node));

		// Create new periods for target scenario and track the mapping
		const basePeriodToNewPeriodId = new Map<string, string>();
		let periodsCreated = 0;

		for (const basePeriod of basePeriods) {
			const newPeriod = await this.createPeriod(spreadId, {
				label: basePeriod.label,
				endDate: basePeriod.endDate,
				periodType: basePeriod.periodType,
				sequence: basePeriod.sequence,
				scenario: targetScenario as "Base" | "Downside" | "Stress" | "Upside",
			});
			basePeriodToNewPeriodId.set(basePeriod.periodId, newPeriod.periodId);
			periodsCreated++;
		}

		// Clone line values to new periods
		const changes: LineValueChange[] = [];
		let valuesCloned = 0;

		for (const baseLineValue of baseLineValues) {
			const newPeriodId = basePeriodToNewPeriodId.get(baseLineValue.periodId);
			if (newPeriodId) {
				changes.push({
					periodId: newPeriodId,
					lineItemCode: baseLineValue.lineItemCode,
					newValue: baseLineValue.value,
				});
				valuesCloned++;
			}
		}

		if (changes.length > 0) {
			await this.saveLineValues(changes);
		}

		return { periodsCreated, valuesCloned };
	}

	async getLinkedAsset(spreadId: string): Promise<LinkedAsset | null> {
		const sdk = await createDataSDK();

		// First, get the spread to retrieve the Primary_Asset__c ID
		const spreadResponse = await sdk.graphql?.<SpreadDetailsResponse>(GET_SPREAD_BY_ID, { spreadId });
		if (!spreadResponse || spreadResponse.errors?.length) return null;
		const edges = spreadResponse.data?.uiapi?.query?.Financial_Spread__c?.edges ?? [];
		const spreadNode = edges[0]?.node;
		if (!spreadNode || !spreadNode.Primary_Asset__c?.value) return null;

		const assetId = spreadNode.Primary_Asset__c.value;

		// Now fetch the Asset details
		const assetResponse = await sdk.graphql?.<AssetDetailsResponse>(GET_ASSET_BY_ID, { id: assetId });
		if (!assetResponse || assetResponse.errors?.length) return null;
		const assetEdges = assetResponse.data?.uiapi?.query?.Asset?.edges ?? [];
		const assetNode = assetEdges[0]?.node;
		if (!assetNode) return null;

		return {
			assetId: assetNode.Id,
			name: assetNode.Name?.value ?? assetNode.Id,
			description: assetNode.Description?.value ?? null,
			fields: {
				Status: assetNode.Status?.value ?? null,
				SerialNumber: assetNode.SerialNumber?.value ?? null,
			},
		};
	}

	async getDetailItemsForPeriods(periodIds: string[]): Promise<FinancialDetailItem[]> {
		const sdk = await createDataSDK();
		const response = await sdk.graphql?.<DetailItemConnectionResponse>(GET_DETAIL_ITEMS_FOR_PERIODS, { periodIds });
		if (!response) throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
		if (response.errors?.length) {
			throw new Error(`Failed to load detail items: ${response.errors.map((e) => e.message).join("; ")}`);
		}

		const edges = response.data?.uiapi?.query?.Financial_Detail_Item__c?.edges ?? [];
		return edges.filter((edge): edge is { node: DetailItemNode } => edge !== null && edge.node !== null).map((edge) => mapDetailItemNode(edge.node));
	}

	async createDetailItem(periodId: string, input: NewDetailItemInput): Promise<FinancialDetailItem> {
		const sdk = await createDataSDK();

		const mutationInput = {
			Financial_Period__c: periodId,
			Detail_Type__c: input.detailType,
			Target_Line_Item_Code__c: input.targetLineItemCode,
			Item_Name__c: input.itemName,
			Amount__c: input.amount,
			Detail_1__c: input.detail1 ?? null,
			Detail_2__c: input.detail2 ?? null,
			Detail_3__c: input.detail3 ?? null,
		};

		const response = await sdk.graphql?.<{ uiapi: { Financial_Detail_Item__cCreate: { Record: DetailItemNode } } }>(
			CREATE_DETAIL_ITEM,
			{ input: mutationInput },
		);
		if (!response) throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
		if (response.errors?.length) {
			throw new Error(`Failed to create detail item: ${response.errors.map((e) => e.message).join("; ")}`);
		}

		return mapDetailItemNode(response.data.uiapi.Financial_Detail_Item__cCreate.Record);
	}

	async updateDetailItem(detailItemId: string, input: UpdateDetailItemInput): Promise<FinancialDetailItem> {
		const sdk = await createDataSDK();

		const mutationInput: Record<string, unknown> = {};
		if (input.itemName !== undefined) mutationInput.Item_Name__c = input.itemName;
		if (input.amount !== undefined) mutationInput.Amount__c = input.amount;
		if (input.detail1 !== undefined) mutationInput.Detail_1__c = input.detail1;
		if (input.detail2 !== undefined) mutationInput.Detail_2__c = input.detail2;
		if (input.detail3 !== undefined) mutationInput.Detail_3__c = input.detail3;

		const response = await sdk.graphql?.<{ uiapi: { Financial_Detail_Item__cUpdate: { Record: DetailItemNode } } }>(
			UPDATE_DETAIL_ITEM,
			{ id: detailItemId, input: mutationInput },
		);
		if (!response) throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
		if (response.errors?.length) {
			throw new Error(`Failed to update detail item: ${response.errors.map((e) => e.message).join("; ")}`);
		}

		return mapDetailItemNode(response.data.uiapi.Financial_Detail_Item__cUpdate.Record);
	}

	async deleteDetailItem(detailItemId: string): Promise<void> {
		const sdk = await createDataSDK();
		const response = await sdk.graphql?.<{ uiapi: { Financial_Detail_Item__cDelete: { Id: string | null } } }>(
			DELETE_DETAIL_ITEM,
			{ id: detailItemId },
		);
		if (!response) throw new Error("Salesforce GraphQL is unavailable in this runtime surface.");
		if (response.errors?.length) {
			throw new Error(`Failed to delete detail item: ${response.errors.map((e) => e.message).join("; ")}`);
		}
	}
}
