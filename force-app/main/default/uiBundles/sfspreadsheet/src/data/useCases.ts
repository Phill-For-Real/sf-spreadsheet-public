import type { UseCaseDefinition } from "../types/useCaseRegistry";
import { FINANCIAL_SPREADING_USE_CASES } from "./financialSpreadingUseCases";
import { DUPLICATE_RECORD_RESOLUTION_WORKBENCH_USE_CASES } from "./duplicateRecordResolutionWorkbenchUseCases";

/**
 * Every use case across every app, flattened into one list for the Home
 * page to group by category/app (see `pages/Home.tsx`). Adding a future
 * app means adding its own use-case list file (mirroring
 * `financialSpreadingUseCases.ts`) and spreading it in here — Home.tsx
 * itself never changes.
 */
export const ALL_USE_CASES: UseCaseDefinition[] = [...FINANCIAL_SPREADING_USE_CASES, ...DUPLICATE_RECORD_RESOLUTION_WORKBENCH_USE_CASES];
