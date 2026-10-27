import type { RecordRepository } from "../../types/recordRepository";
import { isMockModeActive } from "./createRepository";
import { MockCaseRepository } from "./MockCaseRepository";
import { SalesforceCaseRepository } from "./SalesforceCaseRepository";

let cachedSalesforceRepository: SalesforceCaseRepository | null = null;

/**
 * Returns a Case `RecordRepository` for the active mode. Same non-singleton
 * shape as `getTaskRepository` — in mock mode, Cases correlate to a real
 * Account `{id, name}` list the caller has already loaded.
 */
export function getCaseRepository(accounts: { id: string; name: string }[]): RecordRepository {
	if (isMockModeActive()) {
		return new MockCaseRepository(accounts);
	}
	cachedSalesforceRepository ??= new SalesforceCaseRepository();
	return cachedSalesforceRepository;
}

/** Test-only hook to reset cached singletons between test files. */
export function __resetCaseRepositoryCacheForTests(): void {
	cachedSalesforceRepository = null;
}
