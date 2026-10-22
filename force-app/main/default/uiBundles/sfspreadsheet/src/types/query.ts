import type { PageResult, FieldMetadata, LoadedRecord, RecordKey } from "./record";

export type SortDirection = "ASC" | "DESC";

export interface SortSpec {
	fieldApiName: string;
	direction: SortDirection;
}

/** A single field-level filter. Operators mirror what the GraphQL `where` clause and the mock repository both support. */
export interface FilterSpec {
	fieldApiName: string;
	operator: "eq" | "neq" | "like" | "gte" | "lte" | "in";
	value: unknown;
}

export interface QueryOptions {
	objectApiName: string;
	/** Field API names to load, including dotted relationship paths like "Account.Name". */
	fields: string[];
	filters?: FilterSpec[];
	sort?: SortSpec[];
	/** Page size. Server-side pagination — see repositories/*.ts. */
	first: number;
	/** Opaque cursor from a previous page's `pageInfo.endCursor`. */
	after?: string;
}

export { type PageResult };

export interface CellChange {
	objectApiName: string;
	recordId: string;
	fieldApiName: string;
	originalValue: unknown;
	newValue: unknown;
	validationErrors: string[];
}

export interface RecordChange {
	objectApiName: string;
	recordId: string;
	/** Field API name -> new value. Only fields that actually changed. */
	fields: Record<string, unknown>;
	/** LastModifiedDate captured when the record was loaded, used for stale-data detection. */
	baselineLastModifiedDate?: string;
}

export interface SaveFailure {
	objectApiName: string;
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

/**
 * The data-access contract the UI depends on. Implemented by both
 * `SalesforceRecordRepository` (real org via Data SDK) and
 * `MockRecordRepository` (local dev/test data) — see `data/repositories/`.
 * The UI and editing engine never import either implementation directly;
 * they depend on this interface so the two are interchangeable.
 */
export interface RecordRepository {
	loadPage(options: QueryOptions): Promise<PageResult>;
	updateRecords(changes: RecordChange[]): Promise<SaveResult>;
	getFieldMetadata(objectApiName: string): Promise<FieldMetadata[]>;
}
