import type { LucideIcon } from "lucide-react";

/**
 * A business-function category, shown as a heading on the Home page with
 * every use case grouped under it rendered directly beneath — not a
 * separate page/click. See `data/categoryRegistry.ts` for the fixed list.
 */
export interface CategoryDefinition {
	key: string;
	label: string;
	description: string;
}

/**
 * One use case: a tile on the Home page, grouped under its category
 * heading (`categoryKey`) and, within that, its app heading (`appLabel`,
 * purely cosmetic grouping text — not a navigable page). Clicking the tile
 * deep-links straight into the use case's actual workflow with `params`
 * merged onto the current query string (so e.g. `?mock=1` survives
 * navigation — see Home.tsx's `goToUseCase`), in exactly one click from
 * Home. `params` is a plain string record rather than a per-app shape
 * (e.g. Financial Spreading's own `{ objectApiName, category }`) because
 * Home renders every app's use cases generically, merging whatever keys
 * each one declares onto the query string without knowing their names —
 * an app's own use-case-list file (see `data/financialSpreadingUseCases.ts`)
 * is free to define its own more specific params type for ITS OWN internal
 * clarity and just assign a plain-string literal into this field. Adding a
 * future use case to an existing app means adding one entry to that app's
 * own use-case list; adding a future app to an existing category means
 * adding one new use-case list file with its own `appLabel` — Home.tsx
 * itself never changes either way.
 */
export interface UseCaseDefinition {
	key: string;
	label: string;
	description: string;
	icon: LucideIcon;
	/** Which CategoryDefinition.key this use case is grouped under on the Home page. */
	categoryKey: string;
	/** The app this use case belongs to, shown as a sub-heading within its category (e.g. "Financial Spreading") — cosmetic grouping only, not a route. */
	appLabel: string;
	/** Route this use case deep-links into (e.g. "/financial-spreading") — `params` is merged onto this path's query string. */
	path: string;
	params: Record<string, string>;
}
