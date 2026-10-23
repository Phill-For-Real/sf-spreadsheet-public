import { createDataSDK } from "@salesforce/sdk-data";
import type { SubjectRef } from "../../types/financialSpread";
import SEARCH_ACCOUNTS from "../graphql/financialSpread/searchSubjects.graphql?raw";
import SEARCH_CONTACTS from "../graphql/financialSpread/searchSubjectContacts.graphql?raw";
import SEARCH_LOCATIONS from "../graphql/financialSpread/searchSubjectLocations.graphql?raw";

export interface SubjectSearchResult {
	subject: SubjectRef;
	displayName: string;
}

interface AccountSearchResponse {
	uiapi: { query: { Account: { edges: ({ node: { Id: string; Name?: { value?: string | null } | null } } | null)[] | null } } };
}

interface ContactSearchResponse {
	uiapi: {
		query: {
			Contact: { edges: ({ node: { Id: string; FirstName?: { value?: string | null } | null; LastName?: { value?: string | null } | null } } | null)[] | null };
		};
	};
}

interface LocationSearchResponse {
	uiapi: {
		query: {
			Location: { edges: ({ node: { Id: string; Name?: { value?: string | null } | null } } | null)[] | null };
		};
	};
}

/**
 * Searches for a subject to spread — an Account (business), a Contact
 * (guarantor), or a Location (real estate) — by name, for the "New Spread"
 * flow on the spread list page. GraphQL queries request only `first: 10`,
 * well under the UI API's documented per-subquery/record limits, since this
 * is a type-ahead-style lookup, not a paginated browse.
 */
export async function searchSubjects(objectApiName: "Account" | "Contact" | "Location", term: string): Promise<SubjectSearchResult[]> {
	if (term.trim() === "") return [];
	const sdk = await createDataSDK();
	const likeTerm = `%${term}%`;

	if (objectApiName === "Account") {
		const response = await sdk.graphql?.<AccountSearchResponse>(SEARCH_ACCOUNTS, { term: likeTerm });
		if (!response || response.errors?.length) return [];
		const edges = response.data?.uiapi?.query?.Account?.edges ?? [];
		return edges
			.filter((edge): edge is NonNullable<typeof edge> => edge !== null)
			.map((edge) => ({
				subject: { objectApiName: "Account", recordId: edge.node.Id },
				displayName: edge.node.Name?.value ?? edge.node.Id,
			}));
	}

	if (objectApiName === "Contact") {
		const response = await sdk.graphql?.<ContactSearchResponse>(SEARCH_CONTACTS, { term: likeTerm });
		if (!response || response.errors?.length) return [];
		const edges = response.data?.uiapi?.query?.Contact?.edges ?? [];
		return edges
			.filter((edge): edge is NonNullable<typeof edge> => edge !== null)
			.map((edge) => ({
				subject: { objectApiName: "Contact", recordId: edge.node.Id },
				displayName: [edge.node.FirstName?.value, edge.node.LastName?.value].filter(Boolean).join(" ") || edge.node.Id,
			}));
	}

	// Location search
	const response = await sdk.graphql?.<LocationSearchResponse>(SEARCH_LOCATIONS, { term: likeTerm });
	if (!response || response.errors?.length) return [];
	const edges = response.data?.uiapi?.query?.Location?.edges ?? [];
	return edges
		.filter((edge): edge is NonNullable<typeof edge> => edge !== null)
		.map((edge) => ({
			subject: { objectApiName: "Location", recordId: edge.node.Id },
			displayName: edge.node.Name?.value ?? edge.node.Id,
		}));
}
