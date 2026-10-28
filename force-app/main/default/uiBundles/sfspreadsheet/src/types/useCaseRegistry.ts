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
 * heading (`categoryKey`) only — every use case in a category renders in
 * one flat tile grid, with no further sub-grouping. Clicking the tile
 * deep-links straight into the use case's actual workflow with `params`
 * merged onto the current query string (so e.g. `?mock=1` survives
 * navigation — see Home.tsx's `goToUseCase`), in exactly one click from
 * Home. `params` is a plain string record rather than a per-app shape
 * (e.g. Financial Spreading's own `{ objectApiName, category }`) because
 * Home renders every use case generically, merging whatever keys each one
 * declares onto the query string without knowing their names — a
 * use-case-list file (see `data/financialSpreadingUseCases.ts`) is free to
 * define its own more specific params type for ITS OWN internal clarity
 * and just assign a plain-string literal into this field. Adding a future
 * use case means adding one entry to its use-case list — Home.tsx itself
 * never changes.
 */
export interface UseCaseDefinition {
	key: string;
	label: string;
	description: string;
	icon: LucideIcon;
	/** Which CategoryDefinition.key this use case is grouped under on the Home page. */
	categoryKey: string;
	/** Route this use case deep-links into (e.g. "/financial-spreading") — `params` is merged onto this path's query string. */
	path: string;
	params: Record<string, string>;
}
