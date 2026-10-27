import { UserCog } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const APP_LABEL = "Bulk Record Ownership Manager";
const CATEGORY_KEY = "data-governance-platform-administration";

/**
 * Use case definition for the Bulk Record Ownership Manager.
 * Allows reviewing and staging ownership changes across mixed Account, Opportunity, and Case records.
 */
export const BULK_RECORD_OWNERSHIP_MANAGER_USE_CASES: UseCaseDefinition[] = [
	{
		key: "bulk-record-ownership-manager",
		label: "Bulk Record Ownership Manager",
		description: "Review and stage reassignment of record ownership across teams. Bulk owner selection, permission checks, and distribution previews. Use approved services for ownership changes that trigger additional sharing or reassignment rules.",
		icon: UserCog,
		categoryKey: CATEGORY_KEY,
		appLabel: APP_LABEL,
		path: "/bulk-record-ownership-manager",
		params: {},
	},
];
