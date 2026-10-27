import type { RecordRepository } from "../../types/recordRepository";
import { isMockModeActive } from "./createRepository";
import { MockLeadRepository } from "./MockLeadRepository";
import { SalesforceLeadRepository } from "./SalesforceLeadRepository";

let cachedMockRepository: MockLeadRepository | null = null;
let cachedSalesforceRepository: SalesforceLeadRepository | null = null;

/**
 * Returns the single shared Lead `RecordRepository` instance for the
 * active mode, using the same `isMockModeActive()` gate as every other
 * repository factory in this app. The UI depends only on the
 * `RecordRepository` interface (types/recordRepository.ts) and never imports
 * either implementation directly.
 */
export function getLeadRepository(): RecordRepository {
	if (isMockModeActive()) {
		cachedMockRepository ??= new MockLeadRepository();
		return cachedMockRepository;
	}
	cachedSalesforceRepository ??= new SalesforceLeadRepository();
	return cachedSalesforceRepository;
}

/** Test-only hook to reset cached singletons between test files. */
export function __resetLeadRepositoryCacheForTests(): void {
	cachedMockRepository = null;
	cachedSalesforceRepository = null;
}
