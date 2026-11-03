import { ShieldAlert } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const CATEGORY_KEY = "sales-revenue-operations";

export const PIPELINE_HYGIENE_INSPECTOR_USE_CASES: UseCaseDefinition[] = [
	{
		key: "pipeline-hygiene-inspector",
		label: "Pipeline Hygiene Inspector",
		description:
			"Find stale Opportunities, missing next steps, and incomplete fields across your pipeline, then apply bulk corrections directly in the grid.",
		icon: ShieldAlert,
		categoryKey: CATEGORY_KEY,
		path: "/pipeline-hygiene-inspector",
		params: {},
	},
];
