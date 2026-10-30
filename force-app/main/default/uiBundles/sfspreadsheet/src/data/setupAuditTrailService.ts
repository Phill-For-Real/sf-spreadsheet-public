import { createDataSDK } from "@salesforce/sdk-data";

export interface SetupAuditTrailRecord {
	id: string;
	createdDate: string;
	createdByName: string | null;
	action: string;
	section: string;
	display: string;
	delegateUser: string | null;
}

/**
 * Calls the SetupAuditTrail Apex REST endpoint (`/services/apexrest/SetupAuditTrail`)
 * via `sdk.fetch?.()`. The SetupAuditTrail object is a standard Salesforce object
 * that is not accessible through SOQL via the REST query endpoint from a UI Bundle
 * session. This Apex REST endpoint provides secure, paginated access to the audit
 * trail data with ViewSetup permission enforcement.
 */
export async function getSetupAuditTrail(): Promise<SetupAuditTrailRecord[]> {
	const sdk = await createDataSDK();
	const response = await sdk.fetch?.("/services/apexrest/SetupAuditTrail");

	if (!response || !response.ok) {
		throw new Error(`Setup Audit Trail request failed: ${response?.status ?? "no response"}`);
	}

	return (await response.json()) as SetupAuditTrailRecord[];
}
