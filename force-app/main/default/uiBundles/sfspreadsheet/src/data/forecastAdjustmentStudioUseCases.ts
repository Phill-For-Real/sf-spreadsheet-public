import { TrendingUp } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const APP_LABEL = "Forecast Adjustment Studio";
const CATEGORY_KEY = "sales-revenue-operations";

/**
 * The Forecast Adjustment Studio use case: edit Opportunity fields
 * (Probability, Amount, CloseDate, StageName) in bulk with live what-if
 * forecast calculation showing Committed vs Draft projected revenue.
 */
export const FORECAST_ADJUSTMENT_STUDIO_USE_CASES: UseCaseDefinition[] = [
	{
		key: "forecast-adjustment-studio",
		label: "Forecast Adjustment Studio",
		description: "Edit probability, expected close date, stage, and forecast-related values across many Opportunities, with projected revenue totals before and after your edits.",
		icon: TrendingUp,
		categoryKey: CATEGORY_KEY,
		appLabel: APP_LABEL,
		path: "/forecast-adjustment-studio",
		params: {},
	},
];
