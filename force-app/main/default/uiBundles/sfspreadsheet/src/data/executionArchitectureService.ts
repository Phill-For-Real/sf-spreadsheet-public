import { createDataSDK } from "@salesforce/sdk-data";

export interface ExecutionArchitectureRecord {
	id: string;
	automationType: "ApexTrigger" | "Flow";
	name: string;
	objectApiName: string;
	executionContext:
		| "BeforeInsert"
		| "AfterInsert"
		| "BeforeUpdate"
		| "AfterUpdate"
		| "BeforeDelete"
		| "AfterDelete"
		| "BeforeSave"
		| "AfterSave"
		| "Other";
	status: string;
}

/**
 * Calls the ExecutionArchitecture Apex REST endpoint
 * (`/services/apexrest/ExecutionArchitecture`) via `sdk.fetch?.()`.
 * Returns an array of all active automations (Apex Triggers and Flows)
 * across all objects, grouped by object and execution context.
 */
async function callExecutionArchitectureEndpoint(): Promise<ExecutionArchitectureRecord[]> {
	const sdk = await createDataSDK();
	const response = await sdk.fetch?.(`/services/apexrest/ExecutionArchitecture`);
	if (!response || !response.ok) {
		throw new Error(`Execution architecture request failed: ${response?.status ?? "no response"}`);
	}
	return (await response.json()) as ExecutionArchitectureRecord[];
}

/**
 * Fetches all execution architecture records (Apex Triggers and Flows)
 * from the org.
 */
export async function getExecutionArchitecture(): Promise<ExecutionArchitectureRecord[]> {
	return callExecutionArchitectureEndpoint();
}
