import { Scale } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const APP_LABEL = "Support Queue Load Balancer";
const CATEGORY_KEY = "customer-service-support";

/**
 * Support Queue Load Balancer use cases: reassign Cases across agents and queues
 * while viewing live workload distribution by owner and priority.
 */
export const SUPPORT_QUEUE_LOAD_BALANCER_USE_CASES: UseCaseDefinition[] = [
	{
		key: "support-queue-load-balancer",
		label: "Support Queue Load Balancer",
		description: "Reallocate Cases between agents and queues while seeing workload totals, priority mix, and assignment constraints.",
		icon: Scale,
		categoryKey: CATEGORY_KEY,
		appLabel: APP_LABEL,
		path: "/support-queue-load-balancer",
		params: {},
	},
];
