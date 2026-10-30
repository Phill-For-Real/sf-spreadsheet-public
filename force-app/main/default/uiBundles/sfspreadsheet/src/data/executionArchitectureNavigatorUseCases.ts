import { Network } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const CATEGORY_KEY = "data-governance-platform-administration";

export const EXECUTION_ARCHITECTURE_NAVIGATOR_USE_CASES: UseCaseDefinition[] = [
	{
		key: "execution-architecture-navigator",
		label: "Execution Architecture Navigator",
		description:
			"Map every active Apex Trigger and Flow by object and execution context. Identify race conditions, best-practice violations, and automation order-of-execution risks.",
		icon: Network,
		categoryKey: CATEGORY_KEY,
		path: "/execution-architecture-navigator",
		params: {},
	},
];
