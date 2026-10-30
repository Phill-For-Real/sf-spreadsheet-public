import { Activity } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const CATEGORY_KEY = "data-governance-platform-administration";

export const ASYNC_APEX_COMMAND_CENTER_USE_CASES: UseCaseDefinition[] = [
	{
		key: "async-apex-command-center",
		label: "Async Apex Command Center",
		description:
			"Monitor and manage Apex jobs, scheduled jobs, and async operations across your org. View execution status, batch progress, and errors — and abort jobs that are stuck. Aborting a job is a real, immediate action that cannot be undone.",
		icon: Activity,
		categoryKey: CATEGORY_KEY,
		path: "/async-apex-command-center",
		params: {},
	},
];
