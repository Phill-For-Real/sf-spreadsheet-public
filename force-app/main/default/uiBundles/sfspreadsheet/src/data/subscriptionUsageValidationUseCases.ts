import { Gauge } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

/**
 * Use case for Subscription Usage Validation: reviewing usage quantities,
 * billing periods, and suspected usage anomalies before a billing process.
 */
export const SUBSCRIPTION_USAGE_VALIDATION_USE_CASES: UseCaseDefinition[] = [
	{
		key: "subscription-usage-validation",
		label: "Subscription Usage Validation",
		description:
			"Review usage quantities, billing periods, and suspected usage anomalies before a billing process. Variance calculations and duplicate detection.",
		icon: Gauge,
		categoryKey: "finance-commercial-operations",
		appLabel: "Subscription Usage Validation",
		path: "/subscription-usage-validation",
		params: {},
	},
];
