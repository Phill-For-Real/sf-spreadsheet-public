import { CalendarClock } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

export const CONTRACT_RENEWAL_REVIEW_USE_CASES: UseCaseDefinition[] = [
	{
		key: "contract-renewal-review",
		label: "Contract and Renewal Review",
		description:
			"Review upcoming Contract renewals, end dates, ownership, and contract risk indicators, grouped by how soon they renew.",
		icon: CalendarClock,
		categoryKey: "finance-commercial-operations",
		appLabel: "Contract and Renewal Review",
		path: "/contract-renewal-review",
		params: {},
	},
];
