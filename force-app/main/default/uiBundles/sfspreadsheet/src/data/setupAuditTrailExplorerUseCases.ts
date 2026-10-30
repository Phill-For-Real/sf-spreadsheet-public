import { History } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const CATEGORY_KEY = "data-governance-platform-administration";

export const SETUP_AUDIT_TRAIL_EXPLORER_USE_CASES: UseCaseDefinition[] = [
	{
		key: "setup-audit-trail-explorer",
		label: "Setup Audit Trail Explorer",
		description:
			"Search and filter Salesforce setup changes across users and actions. Find who made what changes, when, and to which setup sections.",
		icon: History,
		categoryKey: CATEGORY_KEY,
		path: "/setup-audit-trail-explorer",
		params: {},
	},
];
