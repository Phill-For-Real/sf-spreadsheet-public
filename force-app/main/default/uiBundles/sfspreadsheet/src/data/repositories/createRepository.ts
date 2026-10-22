import type { RecordRepository } from "../../types/query";
import { MockRecordRepository } from "./MockRecordRepository";
import { SalesforceRecordRepository } from "./SalesforceRecordRepository";

/**
 * Mock mode is a development-only convenience, never a production fallback.
 * It activates only when explicitly requested via `?mock=1` in the URL or
 * the `VITE_SPREADSHEET_MOCK_MODE=1` build-time env var, AND the build is
 * not a production build (`import.meta.env.PROD` is false, i.e. `vite dev`
 * or `vite preview` of a dev build) — so a stray query param can never
 * silently flip a deployed production UIBundle into mock mode. See
 * `components/layout/MockModeBanner.tsx` for the visible on-screen indicator
 * required whenever this is active.
 */
export function isMockModeActive(): boolean {
	if (import.meta.env.PROD) return false;

	const envFlag = import.meta.env.VITE_SPREADSHEET_MOCK_MODE === "1";
	const urlFlag = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("mock") === "1";

	return envFlag || urlFlag;
}

let cachedMockRepository: MockRecordRepository | null = null;
let cachedSalesforceRepository: SalesforceRecordRepository | null = null;

/**
 * Mock dataset size, configurable via `?mockSize=N` for performance testing
 * and the 10,000-record scale demonstration (see README's performance
 * section and the Definition of Done's mock-mode scale requirement).
 * Defaults to a modest size so routine local development stays snappy.
 */
function getMockDatasetSize(): number {
	if (typeof window === "undefined") return 800;
	const raw = new URLSearchParams(window.location.search).get("mockSize");
	const parsed = raw ? Number(raw) : NaN;
	return Number.isFinite(parsed) && parsed > 0 ? parsed : 800;
}

/**
 * Returns the single shared repository instance for the active mode. The UI
 * and editing engine depend only on the `RecordRepository` interface (see
 * `types/query.ts`) and never import either implementation directly, so
 * swapping modes here doesn't touch any consuming code.
 */
export function getRecordRepository(): RecordRepository {
	if (isMockModeActive()) {
		const size = getMockDatasetSize();
		cachedMockRepository ??= new MockRecordRepository({ accountCount: Math.ceil(size / 3), opportunityCount: size });
		return cachedMockRepository;
	}
	cachedSalesforceRepository ??= new SalesforceRecordRepository();
	return cachedSalesforceRepository;
}

/** Test-only hook to reset cached singletons between test files. */
export function __resetRepositoryCacheForTests(): void {
	cachedMockRepository = null;
	cachedSalesforceRepository = null;
}
