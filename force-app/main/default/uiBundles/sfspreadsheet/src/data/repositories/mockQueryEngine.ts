import type { LoadedRecord, PageResult } from "../../types/record";
import type { QueryOptions } from "../../types/recordRepository";

function compareValues(a: unknown, b: unknown): number {
	if (a === b) return 0;
	if (a === null || a === undefined) return -1;
	if (b === null || b === undefined) return 1;
	if (typeof a === "number" && typeof b === "number") return a - b;
	return String(a).localeCompare(String(b));
}

/**
 * Generic in-memory filter + sort + cursor-paginate over a `LoadedRecord[]`,
 * matching `QueryOptions`'s filter operators and the GraphQL repositories'
 * cursor convention (`after` = previous page's last record ID). Every
 * `Mock<Object>Repository.loadPage` delegates here instead of re-implementing
 * the same loop, so filter/sort/pagination behavior is identical in mock
 * mode across every object.
 */
/** `Id` is always a valid filter field on the real UI API GraphQL, regardless of whether it's one of the fields a query explicitly selected — mirror that here by reading the record's own identity rather than requiring an "Id" entry in `fields` (this app's `LoadedRecord` convention never puts one there; the id lives in `key.recordId`). */
function valueForFilterField(record: LoadedRecord, fieldApiName: string): unknown {
	if (fieldApiName === "Id") return record.key.recordId;
	return record.fields[fieldApiName]?.value;
}

export function filterAndPaginate(records: LoadedRecord[], options: QueryOptions): PageResult {
	let filtered = records;
	for (const filter of options.filters ?? []) {
		filtered = filtered.filter((record) => {
			const value = valueForFilterField(record, filter.fieldApiName);
			switch (filter.operator) {
				case "eq":
					return value === filter.value;
				case "neq":
					return value !== filter.value;
				case "like": {
					const needle = String(filter.value).toLowerCase().replace(/%/g, "");
					return String(value ?? "").toLowerCase().includes(needle);
				}
				case "gte":
					return compareValues(value, filter.value) >= 0;
				case "lte":
					return compareValues(value, filter.value) <= 0;
				case "in":
					return Array.isArray(filter.value) && filter.value.includes(value);
				default:
					return true;
			}
		});
	}

	if (options.sort && options.sort.length > 0) {
		const sortSpecs = options.sort;
		filtered = [...filtered].sort((a, b) => {
			for (const spec of sortSpecs) {
				const aVal = valueForFilterField(a, spec.fieldApiName);
				const bVal = valueForFilterField(b, spec.fieldApiName);
				const cmp = compareValues(aVal, bVal);
				if (cmp !== 0) return spec.direction === "ASC" ? cmp : -cmp;
			}
			return 0;
		});
	}

	const afterIndex = options.after ? filtered.findIndex((r) => r.key.recordId === options.after) + 1 : 0;
	const page = filtered.slice(afterIndex, afterIndex + options.first);
	const hasNextPage = afterIndex + options.first < filtered.length;

	return {
		records: page,
		pageInfo: {
			hasNextPage,
			endCursor: page.length > 0 ? page[page.length - 1].key.recordId : undefined,
		},
		totalCount: filtered.length,
	};
}
