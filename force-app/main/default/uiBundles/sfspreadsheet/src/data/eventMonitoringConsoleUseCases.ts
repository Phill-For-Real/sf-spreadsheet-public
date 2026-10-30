import { ScrollText } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const CATEGORY_KEY = "data-governance-platform-administration";

export const EVENT_MONITORING_CONSOLE_USE_CASES: UseCaseDefinition[] = [
	{
		key: "event-monitoring-console",
		label: "Event Monitoring Log & API Diagnostics Console",
		description:
			"Browse EventLogFile records grouped by event type and parse their raw CSV payloads into a flat, dynamically-columned grid. Highlights high-latency transactions and large report exports for security and performance review.",
		icon: ScrollText,
		categoryKey: CATEGORY_KEY,
		path: "/event-monitoring-console",
		params: {},
	},
];
