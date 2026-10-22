import type { MockFinancialSpreadRepository } from "../repositories/MockFinancialSpreadRepository";
import type { SubjectSearchResult } from "./subjectSearchService";

/**
 * Mock-mode counterpart to subjectSearchService.ts's `searchSubjects`,
 * searching the active MockFinancialSpreadRepository's in-memory
 * Account/Contact data instead of issuing a GraphQL request — needed so
 * the "New Spread" flow is fully exercisable in mock mode without an org,
 * per the mock-mode-parity requirement for this feature.
 */
export function searchMockSubjects(
	repository: MockFinancialSpreadRepository,
	objectApiName: "Account" | "Contact",
	term: string,
): SubjectSearchResult[] {
	const needle = term.trim().toLowerCase();
	if (needle === "") return [];

	if (objectApiName === "Account") {
		return repository.accounts
			.filter((a) => a.name.toLowerCase().includes(needle))
			.slice(0, 10)
			.map((a) => ({ subject: { objectApiName: "Account", recordId: a.id }, displayName: a.name }));
	}

	return repository.contacts
		.filter((c) => `${c.firstName} ${c.lastName}`.toLowerCase().includes(needle))
		.slice(0, 10)
		.map((c) => ({ subject: { objectApiName: "Contact", recordId: c.id }, displayName: `${c.firstName} ${c.lastName}` }));
}
