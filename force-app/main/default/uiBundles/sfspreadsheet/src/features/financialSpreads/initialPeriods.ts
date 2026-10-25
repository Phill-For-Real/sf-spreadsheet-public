import type { NewPeriodInput } from "../../types/financialSpread";

/**
 * The periods auto-created for every new spread: yearCount consecutive
 * calendar years ending at the current year, oldest first (sequence
 * ascending = chronological, matching every other period-sequencing
 * convention in this codebase). Pulled out of FinancialSpreadListPage.tsx's
 * handleCreateSpread so the year/label/sequence logic is unit-testable
 * without rendering the page.
 */
export function buildInitialPeriodInputs(yearCount: number, now: Date = new Date()): NewPeriodInput[] {
	const currentYear = now.getFullYear();
	const years = Array.from({ length: yearCount }, (_, i) => currentYear - (yearCount - 1 - i));
	return years.map((year, index) => ({
		label: `FY${year}`,
		endDate: `${year}-12-31`,
		periodType: "Historical",
		sequence: index + 1,
	}));
}
