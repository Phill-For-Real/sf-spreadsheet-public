/**
 * Pure renewal window calculation logic for Contract records.
 * Bucketed by EndDate relative to today into "Expired" | "0-30 days" | "31-90 days" | "91+ days" | "No End Date".
 */

export type RenewalWindow = "Expired" | "0-30 days" | "31-90 days" | "91+ days" | "No End Date";

/**
 * Computes which renewal window a Contract EndDate falls into.
 * - Expired: EndDate < today
 * - 0-30 days: EndDate >= today and EndDate <= today + 30 days (inclusive boundaries)
 * - 31-90 days: EndDate > today + 30 days and EndDate <= today + 90 days
 * - 91+ days: EndDate > today + 90 days
 * - No End Date: EndDate is null/undefined
 *
 * @param endDate ISO 8601 date string or null/undefined
 * @param today Optional reference date for testing; defaults to today
 * @returns the RenewalWindow this Contract falls into
 */
export function computeRenewalWindow(endDate: string | null | undefined, today: Date = new Date()): RenewalWindow {
	if (!endDate) {
		return "No End Date";
	}

	// Parse the ISO date; ignore time component
	const endDateObj = new Date(endDate);
	if (Number.isNaN(endDateObj.getTime())) {
		return "No End Date";
	}

	// Normalize both dates to midnight for clean day-boundary comparison
	const todayNormalized = new Date(today.getFullYear(), today.getMonth(), today.getDate());
	const endDateNormalized = new Date(endDateObj.getFullYear(), endDateObj.getMonth(), endDateObj.getDate());

	const daysDiff = Math.floor((endDateNormalized.getTime() - todayNormalized.getTime()) / (1000 * 60 * 60 * 24));

	if (daysDiff < 0) {
		return "Expired";
	} else if (daysDiff >= 0 && daysDiff <= 30) {
		return "0-30 days";
	} else if (daysDiff >= 31 && daysDiff <= 90) {
		return "31-90 days";
	} else {
		return "91+ days";
	}
}
