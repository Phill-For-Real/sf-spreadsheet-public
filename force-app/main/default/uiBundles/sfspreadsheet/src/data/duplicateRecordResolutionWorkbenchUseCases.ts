import { GitCompare } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const CATEGORY_KEY = "data-governance-platform-administration";

/**
 * Use case definition for the Duplicate Record Resolution Workbench.
 * This tool lets users review duplicate candidates side-by-side, compare
 * field values, choose which record survives, apply preferred values
 * to that real surviving record, and perform an irreversible merge that
 * permanently deletes the duplicate record and reparents its related lists.
 */
export const DUPLICATE_RECORD_RESOLUTION_WORKBENCH_USE_CASES: UseCaseDefinition[] = [
	{
		key: "duplicate-record-resolution-workbench",
		label: "Duplicate Record Resolution Workbench",
		description:
			"Review duplicate candidates side by side, choose which record survives, and perform an irreversible merge to permanently delete the duplicate.",
		icon: GitCompare,
		categoryKey: CATEGORY_KEY,
		path: "/duplicate-record-resolution-workbench",
		params: {},
	},
];
