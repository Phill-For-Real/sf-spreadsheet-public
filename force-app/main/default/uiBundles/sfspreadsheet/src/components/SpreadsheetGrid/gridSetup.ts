import { AllCommunityModule, ModuleRegistry } from "ag-grid-community";

let registered = false;

/**
 * Registers AG Grid Community modules exactly once per app lifetime.
 * `AllCommunityModule` bundles every Community (free) feature — row model,
 * selection, editing, filtering, sorting. Enterprise modules (range
 * selection, Excel export, row grouping, pivoting) are intentionally never
 * registered here — see `features/enterprise/` for the optional,
 * separately-gated module that registers them only when a license key is
 * configured.
 */
export function ensureGridModulesRegistered(): void {
	if (registered) return;
	ModuleRegistry.registerModules([AllCommunityModule]);
	registered = true;
}
