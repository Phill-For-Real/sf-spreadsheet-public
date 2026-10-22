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
 * `sdk.fetch?.()` as instructed for UI API endpoints not covered by GraphQL
 * (`/services/data/v{version}/ui-api/object-info/...` — see AGENT.md's
 * permitted-APIs table). This is the real-org counterpart to the hand-
 * authored metadata in `mocks/mockFieldMetadata.ts`.
 *
 * Relationship/read-only columns configured as dotted paths (e.g.
 * "Account.Name") are not real fields on the object-info response for this
 * object, so callers pass `relationshipFields` to synthesize non-editable
 * metadata entries for them without a REST round trip.
 */
export async function fetchFieldMetadata(
	objectApiName: string,
	relationshipFields: { fieldApiName: string; label: string }[] = [],
): Promise<FieldMetadata[]> {
	const sdk = await createDataSDK();
	const version = typeof __SF_API_VERSION__ === "string" ? __SF_API_VERSION__ : "62.0";

	const objectInfoResponse = await sdk.fetch?.(`/services/data/v${version}/ui-api/object-info/${objectApiName}`);
	if (!objectInfoResponse || !objectInfoResponse.ok) {
		throw new Error(`Failed to load field metadata for ${objectApiName}: ${objectInfoResponse?.status ?? "no response"}`);
	}
	const objectInfo = (await objectInfoResponse.json()) as UiApiObjectInfo & { defaultRecordTypeId?: string | null };

	const recordTypeId = objectInfo.defaultRecordTypeId ?? MASTER_RECORD_TYPE_ID;

	let picklistValuesByField: Record<string, UiApiPicklistValue[]> = {};
	const hasPicklistField = Object.values(objectInfo.fields).some((f) => f.dataType === "Picklist");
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

	const metadata: FieldMetadata[] = Object.values(objectInfo.fields).map((field: UiApiFieldInfo) =>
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
