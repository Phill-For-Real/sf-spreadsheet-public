import type { RecordRepository } from "../../types/recordRepository";
import { isMockModeActive } from "./createRepository";
import { MockOpportunityRepository } from "./MockOpportunityRepository";
import { SalesforceOpportunityRepository } from "./SalesforceOpportunityRepository";

let cachedMockRepository: MockOpportunityRepository | null = null;
let cachedSalesforceRepository: SalesforceOpportunityRepository | null = null;

/**
 * Returns the single shared Opportunity `RecordRepository` instance for the
 * active mode, using the same `isMockModeActive()` gate as every other
 * repository factory in this app. The UI depends only on the
 * `RecordRepository` interface (types/recordRepository.ts) and never imports
 * either implementation directly.
 */
export function getOpportunityRepository(): RecordRepository {
	if (isMockModeActive()) {
		cachedMockRepository ??= new MockOpportunityRepository();
		return cachedMockRepository;
	}
	cachedSalesforceRepository ??= new SalesforceOpportunityRepository();
	return cachedSalesforceRepository;
}

/** Test-only hook to reset cached singletons between test files. */
export function __resetOpportunityRepositoryCacheForTests(): void {
	cachedMockRepository = null;
	cachedSalesforceRepository = null;
}
