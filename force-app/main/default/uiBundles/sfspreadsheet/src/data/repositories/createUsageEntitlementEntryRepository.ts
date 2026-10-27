import type { RecordRepository } from "../../types/recordRepository";
import { isMockModeActive } from "./createRepository";
import { MockUsageEntitlementEntryRepository } from "./MockUsageEntitlementEntryRepository";
import { SalesforceUsageEntitlementEntryRepository } from "./SalesforceUsageEntitlementEntryRepository";

let cachedMockRepository: MockUsageEntitlementEntryRepository | null = null;
let cachedSalesforceRepository: SalesforceUsageEntitlementEntryRepository | null = null;

/**
 * Returns the single shared UsageEntitlementEntry `RecordRepository` instance for the
 * active mode, using the same `isMockModeActive()` gate as every other
 * repository factory in this app. The UI depends only on the
 * `RecordRepository` interface (types/recordRepository.ts) and never imports
 * either implementation directly.
 */
export function getUsageEntitlementEntryRepository(): RecordRepository {
	if (isMockModeActive()) {
		cachedMockRepository ??= new MockUsageEntitlementEntryRepository();
		return cachedMockRepository;
	}
	cachedSalesforceRepository ??= new SalesforceUsageEntitlementEntryRepository();
	return cachedSalesforceRepository;
}

/** Test-only hook to reset cached singletons between test files. */
export function __resetUsageEntitlementEntryRepositoryCacheForTests(): void {
	cachedMockRepository = null;
	cachedSalesforceRepository = null;
}
