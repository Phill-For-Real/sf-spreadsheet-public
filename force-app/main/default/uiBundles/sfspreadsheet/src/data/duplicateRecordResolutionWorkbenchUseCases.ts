import { GitCompare } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const CATEGORY_KEY = "data-governance-platform-administration";

/**
 * Use case definition for the Duplicate Record Resolution Workbench.
 * This tool lets users review duplicate candidates side-by-side, compare
 * field values, choose which record survives, and apply preferred values
 * to that real surviving record. The two records are never merged/deleted
 * here — that step still requires a person to finish separately.
 */
export const DUPLICATE_RECORD_RESOLUTION_WORKBENCH_USE_CASES: UseCaseDefinition[] = [
	{
		key: "duplicate-record-resolution-workbench",
		label: "Duplicate Record Resolution Workbench",
		description:
			"Review duplicate candidates and compare field values side by side. Choose which record survives and apply preferred values to it directly. Merging and deleting the duplicate still requires a person to finish separately.",
		icon: GitCompare,
		categoryKey: CATEGORY_KEY,
		path: "/duplicate-record-resolution-workbench",
		params: {},
	},
];
