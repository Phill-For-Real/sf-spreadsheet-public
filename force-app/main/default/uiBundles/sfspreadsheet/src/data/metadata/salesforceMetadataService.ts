import { createDataSDK } from "@salesforce/sdk-data";
import type { FieldMetadata } from "../../types/record";
import { mapUiApiFieldToMetadata, type UiApiFieldInfo, type UiApiObjectInfo, type UiApiPicklistValue } from "./fieldMetadataMapper";

/** Master record type ID, used as a fallback when an object has no explicit default record type (per UI API Object Info docs). */
const MASTER_RECORD_TYPE_ID = "012000000000000AAA";

interface PicklistValuesResponse {
	picklistFieldValues: Record<string, { values: UiApiPicklistValue[] }>;
}

/**
 * Fetches field metadata (editability, required-ness, type, length,
 * picklist values) for a Salesforce object via UI API REST, using
 * `sdk.fetch?.()` for UI API endpoints not covered by GraphQL
 * (`/services/data/v{version}/ui-api/object-info/...`). This is the real-org
 * counterpart to each object's own hand-authored mock field metadata.
 *
 * Relationship/read-only columns configured as dotted paths (e.g.
 * "Account.Name") are not real fields on the object-info response for this
 * object, so callers pass `relationshipFields` to synthesize non-editable
 * metadata entries for them without a REST round trip.
 *
 * `fields`, when provided, narrows the object-info response down to just
 * those API names before building grid columns from it — every use case's
 * page already declares the exact fields it cares about via its own
 * `loadPage({ fields: [...] })` call, so callers pass that same list here
 * rather than letting every field on the object become a column. Omitting
 * it returns the full object schema, as before.
 */
export async function fetchFieldMetadata(
	objectApiName: string,
	relationshipFields: { fieldApiName: string; label: string }[] = [],
	fields?: string[],
): Promise<FieldMetadata[]> {
	const sdk = await createDataSDK();
	const version = typeof __SF_API_VERSION__ === "string" ? __SF_API_VERSION__ : "62.0";

	const objectInfoResponse = await sdk.fetch?.(`/services/data/v${version}/ui-api/object-info/${objectApiName}`);
	if (!objectInfoResponse || !objectInfoResponse.ok) {
		throw new Error(`Failed to load field metadata for ${objectApiName}: ${objectInfoResponse?.status ?? "no response"}`);
	}
	const objectInfo = (await objectInfoResponse.json()) as UiApiObjectInfo & { defaultRecordTypeId?: string | null };

	const recordTypeId = objectInfo.defaultRecordTypeId ?? MASTER_RECORD_TYPE_ID;

	const fieldAllowlist = fields ? new Set(fields) : null;
	const selectedFields = fieldAllowlist
		? Object.values(objectInfo.fields).filter((f) => fieldAllowlist.has(f.apiName))
		: Object.values(objectInfo.fields);

	let picklistValuesByField: Record<string, UiApiPicklistValue[]> = {};
	const hasPicklistField = selectedFields.some((f) => f.dataType === "Picklist");
	if (hasPicklistField) {
		const picklistResponse = await sdk.fetch?.(
			`/services/data/v${version}/ui-api/object-info/${objectApiName}/picklist-values/${recordTypeId}`,
		);
		if (picklistResponse?.ok) {
			const picklistData = (await picklistResponse.json()) as PicklistValuesResponse;
			picklistValuesByField = Object.fromEntries(
				Object.entries(picklistData.picklistFieldValues ?? {}).map(([field, data]) => [field, data.values]),
			);
		}
	}

	const metadata: FieldMetadata[] = selectedFields.map((field: UiApiFieldInfo) =>
		mapUiApiFieldToMetadata(objectApiName, field, picklistValuesByField[field.apiName]),
	);

	for (const relationship of relationshipFields) {
		metadata.push({
			objectApiName,
			fieldApiName: relationship.fieldApiName,
			label: relationship.label,
			dataType: "string",
			updateable: false,
			calculated: false,
			required: false,
		});
	}

	return metadata;
}
