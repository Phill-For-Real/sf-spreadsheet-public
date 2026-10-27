import { createDataSDK } from "@salesforce/sdk-data";
import { isMockModeActive } from "./repositories/createRepository";
import SEARCH_DUPLICATE_RECORD_SETS from "./graphql/duplicateRecord/searchDuplicateRecordSets.graphql?raw";

/**
 * A group of duplicate candidates from a single DuplicateRecordSet,
 * with the IDs of the candidate records (Account/Contact) to compare.
 */
export interface DuplicateCandidateSet {
	setId: string;
	setName: string;
	itemRecordIds: string[];
}

interface DuplicateRecordSetResponse {
	uiapi: {
		query: {
			DuplicateRecordSet: {
				edges: (
					| {
							node: {
								Id: string;
								Name: { value: string | null; displayValue: string };
								DuplicateRecordItems: {
									edges: (
										| {
												node: {
													Id: string;
													RecordId: { value: string; displayValue: string };
												};
										  }
										| null
									)[];
								};
							};
					  }
					| null
				)[];
			};
		};
	};
}

/**
 * Fetches all DuplicateRecordSet records with their DuplicateRecordItem children,
 * parsed into a simple list of DuplicateCandidateSet for rendering.
 */
export async function fetchDuplicateCandidateSets(): Promise<DuplicateCandidateSet[]> {
	if (isMockModeActive()) {
		return fetchMockDuplicateCandidateSets();
	}

	const sdk = await createDataSDK();
	const response = await sdk.graphql?.<DuplicateRecordSetResponse>(SEARCH_DUPLICATE_RECORD_SETS);

	if (!response || response.errors?.length) {
		console.error("GraphQL errors fetching DuplicateRecordSet", response?.errors);
		return [];
	}

	const edges = response.data?.uiapi?.query?.DuplicateRecordSet?.edges ?? [];
	return edges
		.filter((edge): edge is NonNullable<typeof edge> => edge !== null)
		.map((edge) => {
			const itemEdges = edge.node.DuplicateRecordItems?.edges ?? [];
			const recordIds = itemEdges
				.filter((item): item is NonNullable<typeof item> => item !== null)
				.map((item) => item.node.RecordId.value)
				.filter((id): id is string => !!id);

			return {
				setId: edge.node.Id,
				setName: edge.node.Name.value ?? edge.node.Id,
				itemRecordIds: recordIds,
			};
		})
		.filter((set) => set.itemRecordIds.length > 1); // Only sets with 2+ candidates
}

/**
 * Mock duplicate candidate sets for testing/demo mode.
 * Returns 1 hardcoded set with 2 mock Account-like record IDs
 * that correlate with accounts in the MockAccountRepository.
 */
function fetchMockDuplicateCandidateSets(): Promise<DuplicateCandidateSet[]> {
	const mockSets: DuplicateCandidateSet[] = [
		{
			setId: "mock-set-1",
			setName: "Acme Duplicate Candidates",
			// These IDs must match the mock Account records in MockAccountRepository (seed=51, indices 1
			// and 2) — mockAccountRecordData.ts's mockId() pads the index to 12 digits, e.g.
			// mockId("001MOCK", 1) === "001MOCK000000000001AAA", not "001MOCK000000001AAA" (9-digit pad).
			itemRecordIds: ["001MOCK000000000001AAA", "001MOCK000000000002AAA"],
		},
	];
	return Promise.resolve(mockSets);
}
