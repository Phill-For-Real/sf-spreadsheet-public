import { CheckCircle2 } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const CATEGORY_KEY = "marketing-customer-success";

/**
 * The Customer Onboarding Tracker use case: track customer onboarding
 * milestones (Tasks) across many Accounts with grouped rows.
 */
export const CUSTOMER_ONBOARDING_TRACKER_USE_CASES: UseCaseDefinition[] = [
	{
		key: "customer-onboarding-tracker",
		label: "Customer Onboarding Tracker",
		description:
			"Track customer onboarding milestones across many Accounts, editing task owners, planned dates, and completion status.",
		icon: CheckCircle2,
		categoryKey: CATEGORY_KEY,
		path: "/customer-onboarding-tracker",
		params: {},
	},
];
