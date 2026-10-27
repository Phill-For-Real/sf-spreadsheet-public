import type { RecordRepository } from "../../types/recordRepository";
import { isMockModeActive } from "./createRepository";
import { MockContractRepository } from "./MockContractRepository";
import { SalesforceContractRepository } from "./SalesforceContractRepository";

let cachedSalesforceRepository: SalesforceContractRepository | null = null;

/**
 * Returns a Contract `RecordRepository` for the active mode. In mock mode,
 * Contracts correlate to a real Account `{id, name}` list the caller has
 * already loaded. In Salesforce mode, the accounts parameter is ignored.
 */
export function getContractRepository(accounts: { id: string; name: string }[]): RecordRepository {
	if (isMockModeActive()) {
		return new MockContractRepository(accounts);
	}
	cachedSalesforceRepository ??= new SalesforceContractRepository();
	return cachedSalesforceRepository;
}

/** Test-only hook to reset cached singletons between test files. */
export function __resetContractRepositoryCacheForTests(): void {
	cachedSalesforceRepository = null;
}
