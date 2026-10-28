/**
 * The generic data-access contract for a single-object flat record grid —
 * one `RecordRepository` instance per Salesforce object (Opportunity,
 * Account, Task, Case, ...), implemented by both a `Salesforce<Object>Repository`
 * (real org via Data SDK) and a `Mock<Object>Repository` (local dev/test
 * data). The UI and editing engine depend only on this interface, never on
 * either concrete implementation, so the two are interchangeable per
 * `data/repositories/createRepository.ts`'s `isMockModeActive()` gate.
 *
 * Deliberately narrower than the deleted `types/query.ts`'s `RecordRepository`:
 * since one instance now always targets exactly one object, `objectApiName`
 * is never threaded through `QueryOptions`/`RecordChange` — it's implicit in
 * which repository you called.
 */
import type { FieldMetadata, LoadedRecord, PageResult, RecordKey } from "./record";

export type SortDirection = "ASC" | "DESC";

export interface SortSpec {
	fieldApiName: string;
	direction: SortDirection;
}

/** A single field-level filter. Operators mirror what the GraphQL `where` clause and the mock query engine both support. */
export interface FilterSpec {
	fieldApiName: string;
	operator: "eq" | "neq" | "like" | "gte" | "lte" | "in";
	value: unknown;
}

export interface QueryOptions {
	/** Field API names to load, including dotted relationship paths like "Account.Name". */
	fields: string[];
	filters?: FilterSpec[];
	sort?: SortSpec[];
	/** Page size. Server-side pagination — see repositories/*.ts. */
	first: number;
	/** Opaque cursor from a previous page's `pageInfo.endCursor`. */
	after?: string;
}

export interface RecordChange {
	recordId: string;
	/** Field API name -> new value. Only fields that actually changed. */
	fields: Record<string, unknown>;
	/** LastModifiedDate captured when the record was loaded, used for stale-data detection. */
	baselineLastModifiedDate?: string;
}

export interface SaveFailure {
	recordId: string;
	message: string;
	/** True when the failure looks like a stale-data conflict (LastModifiedDate mismatch reported by Salesforce). */
	isConflict?: boolean;
}

export interface SaveResult {
	successes: RecordKey[];
	failures: SaveFailure[];
	/** Freshly reloaded records for successful saves, used to refresh the draft baseline. */
	refreshedRecords: LoadedRecord[];
}

export interface RecordRepository {
	loadPage(options: QueryOptions): Promise<PageResult>;
	updateRecords(changes: RecordChange[]): Promise<SaveResult>;
	/**
	 * `fields`, when provided, narrows the result to just those (non-dotted)
	 * field API names — callers pass the same list already given to
	 * `loadPage({ fields: [...] })` so the grid only gets a column per field
	 * the use case actually cares about. Omitting it returns every field on
	 * the object, as before.
	 */
	getFieldMetadata(fields?: string[]): Promise<FieldMetadata[]>;
}
