import { HeartPulse } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const CATEGORY_KEY = "marketing-customer-success";

/**
 * Customer Health Risk Register use cases. Single entry for now,
 * but the structure mirrors financialSpreadingUseCases.ts so future
 * variants (e.g. by customer segment) can be added easily.
 */
export const CUSTOMER_HEALTH_RISK_REGISTER_USE_CASES: UseCaseDefinition[] = [
	{
		key: "customer-health-risk-register",
		label: "Customer Health Risk Register",
		description: "Review Account health, risks, proposed actions, and intervention owners, with bulk risk classification and calculated health trends.",
		icon: HeartPulse,
		categoryKey: CATEGORY_KEY,
		path: "/customer-health-risk-register",
		params: {},
	},
];
