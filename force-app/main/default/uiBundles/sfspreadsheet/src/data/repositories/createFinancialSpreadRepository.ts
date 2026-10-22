import type { FinancialSpreadRepository } from "../../types/financialSpread";
import { isMockModeActive } from "./createRepository";
import { MockFinancialSpreadRepository } from "./MockFinancialSpreadRepository";
import { SalesforceFinancialSpreadRepository } from "./SalesforceFinancialSpreadRepository";

let cachedMockRepository: MockFinancialSpreadRepository | null = null;
let cachedSalesforceRepository: SalesforceFinancialSpreadRepository | null = null;

/**
 * Returns the single shared FinancialSpreadRepository instance for the
 * active mode, using the same `isMockModeActive()` gate as
 * createRepository.ts's `getRecordRepository()` — mock mode is dev-only and
 * can never activate in a production build regardless of URL parameters.
 * The UI depends only on the `FinancialSpreadRepository` interface
 * (types/financialSpread.ts) and never imports either implementation
 * directly.
 */
export function getFinancialSpreadRepository(): FinancialSpreadRepository {
	if (isMockModeActive()) {
		cachedMockRepository ??= new MockFinancialSpreadRepository();
		return cachedMockRepository;
	}
	cachedSalesforceRepository ??= new SalesforceFinancialSpreadRepository();
	return cachedSalesforceRepository;
}

/** Test-only hook to reset cached singletons between test files. */
export function __resetFinancialSpreadRepositoryCacheForTests(): void {
	cachedMockRepository = null;
	cachedSalesforceRepository = null;
}
