import type { RecordRepository } from "../../types/recordRepository";
import { isMockModeActive } from "./createRepository";
import { MockAccountRepository } from "./MockAccountRepository";
import { SalesforceAccountRepository } from "./SalesforceAccountRepository";

let cachedMockRepository: MockAccountRepository | null = null;
let cachedSalesforceRepository: SalesforceAccountRepository | null = null;

/** Returns the single shared Account `RecordRepository` instance for the active mode. */
export function getAccountRepository(): RecordRepository {
	if (isMockModeActive()) {
		cachedMockRepository ??= new MockAccountRepository();
		return cachedMockRepository;
	}
	cachedSalesforceRepository ??= new SalesforceAccountRepository();
	return cachedSalesforceRepository;
}

/** Test-only hook to reset cached singletons between test files. */
export function __resetAccountRepositoryCacheForTests(): void {
	cachedMockRepository = null;
	cachedSalesforceRepository = null;
}
