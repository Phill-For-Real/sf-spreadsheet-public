import { ScrollText } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const CATEGORY_KEY = "data-governance-platform-administration";

export const EVENT_MONITORING_CONSOLE_USE_CASES: UseCaseDefinition[] = [
	{
		key: "event-monitoring-console",
		label: "Event Monitoring Log & API Diagnostics Console",
		description:
			"Browse EventLogFile records and parse their CSV payloads into a grid that highlights high-latency transactions and large report exports.",
		icon: ScrollText,
		categoryKey: CATEGORY_KEY,
		path: "/event-monitoring-console",
		params: {},
	},
];
