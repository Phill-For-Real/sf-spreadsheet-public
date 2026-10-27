import { ShieldAlert } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const APP_LABEL = "Pipeline Hygiene Inspector";
const CATEGORY_KEY = "sales-revenue-operations";

export const PIPELINE_HYGIENE_INSPECTOR_USE_CASES: UseCaseDefinition[] = [
	{
		key: "pipeline-hygiene-inspector",
		label: "Pipeline Hygiene Inspector",
		description:
			"Find stale Opportunities, missing next steps, outdated close dates, and incomplete fields across your pipeline. Apply bulk corrections and see rule failures directly in the grid.",
		icon: ShieldAlert,
		categoryKey: CATEGORY_KEY,
		appLabel: APP_LABEL,
		path: "/pipeline-hygiene-inspector",
		params: {},
	},
];
