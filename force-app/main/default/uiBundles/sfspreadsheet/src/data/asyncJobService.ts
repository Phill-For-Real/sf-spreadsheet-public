import { createDataSDK } from "@salesforce/sdk-data";

export interface UnifiedJobRecord {
	id: string;
	jobType: string;
	jobName: string;
	status: string;
	createdDate: string;
	createdByName: string | null;
	totalJobItems: number | null;
	jobItemsProcessed: number | null;
	numberOfErrors: number | null;
	nextFireTime: string | null;
	abortable: boolean;
}

/**
 * Fetches the unified list of async jobs (AsyncApexJob + CronTrigger records)
 * from the /services/apexrest/AsyncJob endpoint.
 */
export async function fetchUnifiedJobs(): Promise<UnifiedJobRecord[]> {
	const sdk = await createDataSDK();
	const response = await sdk.fetch?.("/services/apexrest/AsyncJob");
	if (!response || !response.ok) {
		throw new Error(`Failed to fetch async jobs: ${response?.status ?? "no response"}`);
	}
	return (await response.json()) as UnifiedJobRecord[];
}

/**
 * Aborts a job by calling the POST /services/apexrest/AsyncJob endpoint.
 * The server-side handler will call System.abortJob(jobId) for the given job.
 *
 * @param jobId The ID of the job to abort
 * @param jobType The job type (e.g., "BatchApex", "Future", "Queueable", "ScheduledApex", "Scheduled")
 * @returns The result from the server with success flag and message
 */
export async function abortJob(jobId: string, jobType: string): Promise<{ success: boolean; message: string }> {
	const sdk = await createDataSDK();
	const response = await sdk.fetch?.("/services/apexrest/AsyncJob", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ jobId, jobType }),
	});
	if (!response) {
		throw new Error("Salesforce REST is unavailable in this runtime surface.");
	}
	const result = (await response.json()) as { success: boolean; message: string };
	if (!response.ok || !result.success) {
		throw new Error(result.message || `Abort request failed with status ${response.status}.`);
	}
	return result;
}
