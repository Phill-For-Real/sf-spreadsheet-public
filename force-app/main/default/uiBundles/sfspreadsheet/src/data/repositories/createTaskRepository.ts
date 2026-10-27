import type { RecordRepository } from "../../types/recordRepository";
import { isMockModeActive } from "./createRepository";
import { MockTaskRepository } from "./MockTaskRepository";
import { SalesforceTaskRepository } from "./SalesforceTaskRepository";

let cachedSalesforceRepository: SalesforceTaskRepository | null = null;

/**
 * Returns a Task `RecordRepository` for the active mode. Unlike
 * `getOpportunityRepository`/`getAccountRepository`, this is not a bare
 * singleton: in mock mode, Task records must correlate to a real parent
 * (Account or Opportunity) `{id, name}` list the caller has already loaded —
 * see `MockTaskRepository`'s constructor — so a fresh mock instance is
 * built per call, scoped to the parents passed in. The Salesforce-backed
 * instance has no such constructor dependency and is still cached.
 */
export function getTaskRepository(parents: { id: string; name: string }[]): RecordRepository {
	if (isMockModeActive()) {
		return new MockTaskRepository(parents);
	}
	cachedSalesforceRepository ??= new SalesforceTaskRepository();
	return cachedSalesforceRepository;
}

/** Test-only hook to reset cached singletons between test files. */
export function __resetTaskRepositoryCacheForTests(): void {
	cachedSalesforceRepository = null;
}
