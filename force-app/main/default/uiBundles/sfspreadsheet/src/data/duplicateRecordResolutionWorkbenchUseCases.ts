import { GitCompare } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const APP_LABEL = "Duplicate Record Resolution Workbench";
const CATEGORY_KEY = "data-governance-platform-administration";

/**
 * Use case definition for the Duplicate Record Resolution Workbench.
 * This tool lets users review duplicate candidates side-by-side,
 * compare field values, and select preferred values for staging.
 * No merge is executed by this tool — that requires a separate operation.
 */
export const DUPLICATE_RECORD_RESOLUTION_WORKBENCH_USE_CASES: UseCaseDefinition[] = [
	{
		key: "duplicate-record-resolution-workbench",
		label: "Duplicate Record Resolution Workbench",
		description:
			"Review duplicate candidates and compare field values side by side. Final record merging requires a separately validated server operation — this tool stages and recommends, it never executes a merge.",
		icon: GitCompare,
		categoryKey: CATEGORY_KEY,
		appLabel: APP_LABEL,
		path: "/duplicate-record-resolution-workbench",
		params: {},
	},
];
