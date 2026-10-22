import SEARCH_OPPORTUNITIES from "../graphql/opportunity/searchOpportunities.graphql?raw";
import GET_OPPORTUNITIES_BY_IDS from "../graphql/opportunity/getOpportunitiesByIds.graphql?raw";
import SEARCH_ACCOUNTS from "../graphql/account/searchAccountsSpreadsheet.graphql?raw";
import GET_ACCOUNTS_BY_IDS from "../graphql/account/getAccountsByIds.graphql?raw";

export interface ObjectQueryConfig {
	objectApiName: string;
	searchQuery: string;
	byIdsQuery: string;
	/** All field API names/dotted relationship paths returned by both queries above, for mapping GraphQL nodes to LoadedRecord. */
	fieldPaths: string[];
	/** Relationship fields that are not real fields on this object's object-info response — synthesized as read-only metadata. */
	relationshipFields: { fieldApiName: string; label: string }[];
}

export const OPPORTUNITY_QUERY_CONFIG: ObjectQueryConfig = {
	objectApiName: "Opportunity",
	searchQuery: SEARCH_OPPORTUNITIES,
	byIdsQuery: GET_OPPORTUNITIES_BY_IDS,
	fieldPaths: [
		"Name",
		"Account.Name",
		"StageName",
		"Amount",
		"CloseDate",
		"Probability",
		"NextStep",
		"Owner.Name",
		"LastModifiedDate",
	],
	relationshipFields: [
		{ fieldApiName: "Account.Name", label: "Account Name" },
		{ fieldApiName: "Owner.Name", label: "Opportunity Owner" },
	],
};

export const ACCOUNT_QUERY_CONFIG: ObjectQueryConfig = {
	objectApiName: "Account",
	searchQuery: SEARCH_ACCOUNTS,
	byIdsQuery: GET_ACCOUNTS_BY_IDS,
	fieldPaths: ["Name", "Industry", "Type", "Phone", "Website", "Owner.Name", "LastModifiedDate"],
	relationshipFields: [{ fieldApiName: "Owner.Name", label: "Owner" }],
};

export function getObjectQueryConfig(objectApiName: string): ObjectQueryConfig {
	if (objectApiName === "Opportunity") return OPPORTUNITY_QUERY_CONFIG;
	if (objectApiName === "Account") return ACCOUNT_QUERY_CONFIG;
	throw new Error(`No query configuration for object "${objectApiName}". Supported: Opportunity, Account.`);
}
