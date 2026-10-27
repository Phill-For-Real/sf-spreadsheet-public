import type { FilterSpec, SortSpec } from "../../types/recordRepository";

/** Builds the `where` GraphQL variable from a flat `FilterSpec[]` (implicit AND across all filters). */
export function buildWhereClause(filters?: FilterSpec[]): Record<string, unknown> | undefined {
	if (!filters || filters.length === 0) return undefined;
	const clauses = filters.map((filter) => ({ [filter.fieldApiName]: { [filter.operator]: filter.value } }));
	return clauses.length === 1 ? clauses[0] : { and: clauses };
}

/**
 * Builds the `orderBy` variable as a single `<Object>_OrderBy` object, not a
 * list — the UI API GraphQL schema's `orderBy` argument takes one object
 * with one key per sorted field (e.g. `{ Name: { order: ASC }, Amount: { order: DESC } }`).
 * Passing a list here (`[Account_OrderBy!]`) is a schema type mismatch and
 * fails with `VariableTypeMismatch`.
 */
export function buildOrderByClause(sort?: SortSpec[]): Record<string, unknown> | undefined {
	if (!sort || sort.length === 0) return undefined;
	const orderBy: Record<string, unknown> = {};
	for (const spec of sort) {
		orderBy[spec.fieldApiName] = { order: spec.direction === "ASC" ? "ASC" : "DESC", nulls: "LAST" };
	}
	return orderBy;
}
