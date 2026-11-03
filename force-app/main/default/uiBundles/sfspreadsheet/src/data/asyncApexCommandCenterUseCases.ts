import { Activity } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const CATEGORY_KEY = "data-governance-platform-administration";

export const ASYNC_APEX_COMMAND_CENTER_USE_CASES: UseCaseDefinition[] = [
	{
		key: "async-apex-command-center",
		label: "Async Apex Command Center",
		description:
			"Monitor and manage Apex jobs, scheduled jobs, and async operations across your org, including aborting jobs that are stuck.",
		icon: Activity,
		categoryKey: CATEGORY_KEY,
		path: "/async-apex-command-center",
		params: {},
	},
];
