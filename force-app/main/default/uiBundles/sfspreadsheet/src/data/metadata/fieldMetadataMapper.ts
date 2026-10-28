import type { FieldMetadata, FieldValueType, PicklistValueOption } from "../../types/record";

/**
 * Shape of a single entry in the UI API object-info `fields` map
 * (`/services/data/v{version}/ui-api/object-info/{objectApiName}`). Field
 * names and semantics per the UI API Object Info / Field reference:
 * updateable, createable, calculated, compound, dataType, length, required,
 * defaultValue, defaultedOnCreate.
 */
export interface UiApiFieldInfo {
	apiName: string;
	label: string;
	dataType: string;
	updateable: boolean;
	createable: boolean;
	calculated: boolean;
	compound: boolean;
	required: boolean;
	length?: number;
	reference?: boolean;
	referenceToInfos?: { apiName: string }[];
	relationshipName?: string | null;
}

export interface UiApiObjectInfo {
	apiName: string;
	fields: Record<string, UiApiFieldInfo>;
}

/** Shape of a single UI API picklist value entry, from the picklist-values-by-record-type endpoint. */
export interface UiApiPicklistValue {
	value: string;
	label: string;
	active: boolean;
	defaultValue: boolean;
}

const DATA_TYPE_MAP: Record<string, FieldValueType> = {
	String: "string",
	TextArea: "textarea",
	Int: "number",
	Double: "number",
	Currency: "currency",
	Percent: "percent",
	Date: "date",
	DateTime: "datetime",
	Boolean: "boolean",
	Picklist: "picklist",
	MultiPicklist: "unsupported",
	Reference: "reference",
	Id: "id",
	Phone: "string",
	Url: "string",
	Email: "string",
};

function mapDataType(uiApiDataType: string): FieldValueType {
	return DATA_TYPE_MAP[uiApiDataType] ?? "unsupported";
}

/**
 * Maps a UI API object-info field entry (+ optional picklist values) into
 * this app's internal `FieldMetadata` shape. Keeps the UI API response
 * format out of the editing engine and grid, which only ever see
 * `FieldMetadata`.
 */
export function mapUiApiFieldToMetadata(
	objectApiName: string,
	field: UiApiFieldInfo,
	picklistValues?: UiApiPicklistValue[],
): FieldMetadata {
	const picklist: PicklistValueOption[] | undefined =
		field.dataType === "Picklist" && picklistValues
			? picklistValues.map((p) => ({ value: p.value, label: p.label, active: p.active, defaultValue: p.defaultValue }))
			: undefined;

	return {
		objectApiName,
		fieldApiName: field.apiName,
		label: field.label,
		dataType: mapDataType(field.dataType),
		updateable: field.updateable,
		calculated: field.calculated,
		required: field.required,
		length: field.length,
		picklistValues: picklist,
		relationshipName: field.relationshipName ?? undefined,
		referenceToObject: field.referenceToInfos?.[0]?.apiName,
	};
}

/**
 * Narrows a mock repository's static `FieldMetadata[]` constant down to
 * just the given (non-dotted) field API names, mirroring how
 * `salesforceMetadataService.ts`'s `fetchFieldMetadata` narrows the live UI
 * API response — keeps mock mode's grid columns consistent with live mode
 * for the same page. Dotted relationship entries (e.g. "Owner.Name") always
 * pass through unfiltered, the mock-data equivalent of `relationshipFields`
 * being handled separately from the allowlist on the Salesforce side.
 * Omitting `fields` returns the metadata list unchanged.
 */
export function filterFieldMetadata(metadata: FieldMetadata[], fields?: string[]): FieldMetadata[] {
	if (!fields) return metadata;
	const allowlist = new Set(fields);
	return metadata.filter((m) => m.fieldApiName.includes(".") || allowlist.has(m.fieldApiName));
}
