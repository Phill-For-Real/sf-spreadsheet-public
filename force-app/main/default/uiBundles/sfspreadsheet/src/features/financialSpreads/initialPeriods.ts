import type { NewPeriodInput } from "../../types/financialSpread";

/**
 * The 3 periods auto-created for every new spread: the current calendar
 * year plus the 2 prior years, oldest first (sequence ascending = chronological,
 * matching every other period-sequencing convention in this codebase). Pulled
 * out of FinancialSpreadListPage.tsx's handleCreateSpread so the year/label/
 * sequence logic is unit-testable without rendering the page.
 */
export function buildInitialPeriodInputs(now: Date = new Date()): NewPeriodInput[] {
	const currentYear = now.getFullYear();
	const years = [currentYear - 2, currentYear - 1, currentYear];
	return years.map((year, index) => ({
		label: `FY${year}`,
		endDate: `${year}-12-31`,
		periodType: "Historical",
		sequence: index + 1,
	}));
}
