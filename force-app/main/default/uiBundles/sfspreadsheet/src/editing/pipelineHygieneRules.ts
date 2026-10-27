import type { RowRule } from "./rowRules";

/**
 * A pipeline hygiene rule row carries the minimum fields needed to evaluate
 * the three rules: recordId + objectApiName (for getCellValue lookups) plus
 * the field values themselves (pulled either from the loaded record or from
 * live drafts via getCellValue).
 */
export interface PipelineHygieneRow {
	objectApiName: string;
	recordId: string;
	nextStep: string | null | undefined;
	stageName: string | null | undefined;
	closeDate: string | null | undefined;
	lastModifiedDate: string | null | undefined;
}

/**
 * "Missing Next Step" rule: flag when NextStep is empty/null/undefined.
 * Severity: warning.
 */
export const MISSING_NEXT_STEP: RowRule<PipelineHygieneRow> = {
	id: "missing-next-step",
	label: "Missing Next Step",
	severity: "warning",
	evaluate: (row) => !row.nextStep,
	message: () => "No Next Step set.",
};

/**
 * "Stale Close Date" rule: flag when StageName is NOT "Closed Won" or "Closed Lost"
 * AND CloseDate is in the past. Severity: error.
 */
export const STALE_CLOSE_DATE: RowRule<PipelineHygieneRow> = {
	id: "stale-close-date",
	label: "Stale Close Date",
	severity: "error",
	evaluate: (row) => {
		const isNotClosed =
			row.stageName !== "Closed Won" && row.stageName !== "Closed Lost";
		if (!isNotClosed) return false;

		if (!row.closeDate) return false;

		const closeDate = new Date(row.closeDate);
		const today = new Date();
		today.setHours(0, 0, 0, 0);
		return closeDate < today;
	},
	message: (row) => `Close date ${row.closeDate} is in the past.`,
};

/**
 * "No Recent Activity" rule: flag when LastModifiedDate is more than 30 days ago.
 * Severity: info.
 */
export const NO_RECENT_ACTIVITY: RowRule<PipelineHygieneRow> = {
	id: "no-recent-activity",
	label: "No Recent Activity",
	severity: "info",
	evaluate: (row) => {
		if (!row.lastModifiedDate) return false;

		const lastModified = new Date(row.lastModifiedDate);
		const thirtyDaysAgo = new Date();
		thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
		thirtyDaysAgo.setHours(0, 0, 0, 0);

		return lastModified < thirtyDaysAgo;
	},
	message: () => "No activity for more than 30 days.",
};

export const PIPELINE_HYGIENE_RULES: RowRule<PipelineHygieneRow>[] = [
	MISSING_NEXT_STEP,
	STALE_CLOSE_DATE,
	NO_RECENT_ACTIVITY,
];
