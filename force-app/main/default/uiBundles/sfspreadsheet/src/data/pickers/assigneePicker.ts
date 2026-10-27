import { createDataSDK } from "@salesforce/sdk-data";
import SEARCH_USERS from "../graphql/assignee/searchUsers.graphql?raw";
import SEARCH_GROUPS from "../graphql/assignee/searchGroups.graphql?raw";
import LIST_QUEUES from "../graphql/assignee/listQueues.graphql?raw";

/**
 * A single User or Group (queue) that a record's owner-like field
 * (Case.OwnerId, Account.OwnerId, ...) can be reassigned to. Deliberately
 * not a full `RecordRepository` — no use case bulk-edits User/Group rows in
 * a grid, they're only ever "pick an assignee" targets, so a lightweight
 * search function is enough.
 */
export interface AssigneeOption {
	id: string;
	name: string;
	kind: "User" | "Group";
	isQueue: boolean;
}

interface UserSearchResponse {
	uiapi: { query: { User: { edges: ({ node: { Id: string; Name?: { value?: string | null } | null } } | null)[] | null } } };
}

interface GroupSearchResponse {
	uiapi: {
		query: {
			Group: {
				edges: ({ node: { Id: string; Name?: { value?: string | null } | null; Type?: { value?: string | null } | null } } | null)[] | null;
			};
		};
	};
}

/** Searches both Users and Groups by name, for an assignee-picker control. Returns at most 20 results (10 of each). */
export async function searchAssignees(term: string): Promise<AssigneeOption[]> {
	if (term.trim() === "") return [];
	const sdk = await createDataSDK();
	const likeTerm = `%${term}%`;

	const [userResponse, groupResponse] = await Promise.all([
		sdk.graphql?.<UserSearchResponse>(SEARCH_USERS, { term: likeTerm }),
		sdk.graphql?.<GroupSearchResponse>(SEARCH_GROUPS, { term: likeTerm }),
	]);

	const users: AssigneeOption[] = (userResponse?.data?.uiapi?.query?.User?.edges ?? [])
		.filter((edge): edge is NonNullable<typeof edge> => edge !== null)
		.map((edge) => ({ id: edge.node.Id, name: edge.node.Name?.value ?? edge.node.Id, kind: "User" as const, isQueue: false }));

	const groups: AssigneeOption[] = (groupResponse?.data?.uiapi?.query?.Group?.edges ?? [])
		.filter((edge): edge is NonNullable<typeof edge> => edge !== null)
		.map((edge) => ({
			id: edge.node.Id,
			name: edge.node.Name?.value ?? edge.node.Id,
			kind: "Group" as const,
			isQueue: edge.node.Type?.value === "Queue",
		}));

	return [...users, ...groups];
}

/** Lists every Group of Type "Queue" — the set of queues a Case/Lead/etc. can be routed to. */
export async function listQueues(): Promise<AssigneeOption[]> {
	const sdk = await createDataSDK();
	const response = await sdk.graphql?.<GroupSearchResponse>(LIST_QUEUES, {});
	const edges = response?.data?.uiapi?.query?.Group?.edges ?? [];
	return edges
		.filter((edge): edge is NonNullable<typeof edge> => edge !== null)
		.map((edge) => ({ id: edge.node.Id, name: edge.node.Name?.value ?? edge.node.Id, kind: "Group" as const, isQueue: true }));
}
