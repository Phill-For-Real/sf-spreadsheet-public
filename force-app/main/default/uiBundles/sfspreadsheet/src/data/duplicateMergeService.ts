import { createDataSDK } from "@salesforce/sdk-data";

interface DuplicateMergeResponse {
	success: boolean;
	message: string;
	mergedRecordIds: string[];
}

/**
 * Calls the Apex REST endpoint to merge a duplicate record into a survivor record.
 * This is irreversible — the duplicate record will be deleted and its related lists reparented.
 *
 * @param masterRecordId The recordId of the record that survives the merge
 * @param duplicateRecordIds Array of recordIds of the records to delete and merge
 * @returns Success/failure response with message and list of merged recordIds
 */
export async function mergeDuplicateRecords(masterRecordId: string, duplicateRecordIds: string[]): Promise<DuplicateMergeResponse> {
	const sdk = await createDataSDK();
	const response = await sdk.fetch?.("/services/apexrest/DuplicateMerge", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			objectApiName: "Account",
			masterRecordId,
			duplicateRecordIds,
		}),
	});

	if (!response) {
		throw new Error("Salesforce REST is unavailable in this runtime surface.");
	}

	const result = (await response.json()) as DuplicateMergeResponse;
	if (!response.ok || !result.success) {
		throw new Error(result.message || `Duplicate merge request failed with status ${response.status}.`);
	}

	return result;
}
