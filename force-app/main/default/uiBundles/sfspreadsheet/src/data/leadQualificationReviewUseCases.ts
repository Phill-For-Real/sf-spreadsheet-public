import { UserCheck } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

export const LEAD_QUALIFICATION_REVIEW_USE_CASES: UseCaseDefinition[] = [
	{
		key: "lead-qualification-review",
		label: "Lead Qualification Review",
		description: "Review and normalize Lead details before routing or conversion, with multi-row validation and lead-scoring comparisons.",
		categoryKey: "marketing-customer-success",
		appLabel: "Lead Qualification Review",
		path: "/lead-qualification-review",
		params: {},
		icon: UserCheck,
	},
];
