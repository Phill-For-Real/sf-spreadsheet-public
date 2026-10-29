import { UserCog } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const CATEGORY_KEY = "data-governance-platform-administration";

/**
 * Use case definition for the Bulk Record Ownership Manager.
 * Allows staging and applying ownership changes across mixed Account,
 * Opportunity, and Case records, with a real-user/queue picker and a
 * before/after distribution preview before writing to Salesforce.
 */
export const BULK_RECORD_OWNERSHIP_MANAGER_USE_CASES: UseCaseDefinition[] = [
	{
		key: "bulk-record-ownership-manager",
		label: "Bulk Record Ownership Manager",
		description: "Stage and preview reassignment of record ownership across Accounts, Opportunities, and Cases, then apply the change directly to Salesforce. Search for a real user or queue, see a before/after distribution, and confirm before anything is written.",
		icon: UserCog,
		categoryKey: CATEGORY_KEY,
		path: "/bulk-record-ownership-manager",
		params: {},
	},
];
