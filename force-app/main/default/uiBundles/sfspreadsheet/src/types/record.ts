/**
 * Core record identity and field metadata types shared across the editing
 * engine, repositories, and grid. These types are intentionally independent
 * of AG Grid and of any single Salesforce API shape (GraphQL vs REST) so the
 * editing engine in `src/editing` can be unit tested without either.
 */

/** Scalar field value types the grid understands. Salesforce field types map onto these. */
export type FieldValueType =
	| "string"
	| "textarea"
	| "number"
	| "currency"
	| "percent"
	| "date"
	| "datetime"
	| "boolean"
	| "picklist"
	| "reference"
	| "id"
	| "unsupported";

export interface PicklistValueOption {
	value: string;
	label: string;
	active: boolean;
	defaultValue: boolean;
}

/**
 * Field metadata independent of any single record. Drives editability,
 * validation, and cell rendering/parsing in the grid. Sourced from Salesforce
 * UI API object-info where possible (see `data/metadata`); mock mode supplies
 * a hand-authored equivalent.
 */
export interface FieldMetadata {
	objectApiName: string;
	fieldApiName: string;
	label: string;
	dataType: FieldValueType;
	/** Whether Salesforce allows writing this field for the current user. */
	updateable: boolean;
	/** Whether the field is a formula/calculated field. Always non-editable regardless of `updateable`. */
	calculated: boolean;
	required: boolean;
	/** Max length for string-like fields. */
	length?: number;
	picklistValues?: PicklistValueOption[];
	/** For reference fields: the API name of the relationship (e.g. "Account" on Opportunity). */
	relationshipName?: string;
	/** For reference fields: the API name of the related object (e.g. "Account"). */
	referenceToObject?: string;
}

/**
 * Identifies a single record uniquely across objects. Used as the stable
 * identity for row data in the grid regardless of which object it came from.
 */
export interface RecordKey {
	objectApiName: string;
	recordId: string;
}

export function recordKeyToString(key: RecordKey): string {
	return `${key.objectApiName}:${key.recordId}`;
}

/**
 * Identifies a single field on a single record. This is the atomic unit of
 * a draft change — see `editing/draftStore.ts`.
 */
export interface FieldKey extends RecordKey {
	fieldApiName: string;
}

export function fieldKeyToString(key: FieldKey): string {
	return `${key.objectApiName}:${key.recordId}:${key.fieldApiName}`;
}

/**
 * A single field's value as loaded from Salesforce, using the UI API's
 * `{ value, displayValue }` convention so currency/date/picklist formatting
 * from the server is preserved for display while `value` stays the raw
 * editable value.
 */
export interface FieldValue {
	value: unknown;
	displayValue: string | null;
}

/**
 * A single loaded record: its identity plus a map of field API name to value.
 * Relationship fields (e.g. Account.Name on an Opportunity row) are flattened
 * into dotted keys like "Account.Name" so the grid can treat them as regular
 * columns while the draft store still only ever targets fields on
 * `objectApiName`/`recordId` directly (relationship fields are read-only in
 * this release — see AGENT constraints in editing/validation.ts).
 */
export interface LoadedRecord {
	key: RecordKey;
	fields: Record<string, FieldValue>;
	/** Raw Salesforce LastModifiedDate ISO string, used for optimistic-concurrency checks on save. */
	lastModifiedDate?: string;
}

export interface PageInfo {
	hasNextPage: boolean;
	endCursor?: string;
}

export interface PageResult {
	records: LoadedRecord[];
	pageInfo: PageInfo;
	totalCount?: number;
}
