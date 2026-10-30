import { createDataSDK } from "@salesforce/sdk-data";

/** One row from the log-selector list — mirrors `EventMonitoringService.cls`'s `LogSummaryDTO`. */
export interface EventLogSummary {
	id: string;
	eventType: string;
	logDate: string;
	logFileLength: number;
}

/** A single log's full payload — mirrors `EventMonitoringService.cls`'s `LogPayloadDTO`. */
export interface EventLogPayload {
	id: string;
	eventType: string;
	/** Comma-separated, matches the CSV column order — see `utils/eventLogCsvParser.ts`. */
	fieldNames: string;
	/** Raw decoded CSV text (header row + data rows); parsed client-side. */
	csvContent: string;
}

/**
 * Calls the EventMonitoring Apex REST endpoint
 * (`/services/apexrest/EventMonitoring`) via `sdk.fetch?.()` to list every
 * available `EventLogFile` as a lightweight summary (no CSV payload —
 * see `getEventLogPayload` for that). EventLogFile is a standard object
 * not reachable via GraphQL or UI API REST from a UI Bundle session, same
 * reasoning as `setupAuditTrailService.ts`.
 */
export async function getEventLogs(): Promise<EventLogSummary[]> {
	const sdk = await createDataSDK();
	const response = await sdk.fetch?.("/services/apexrest/EventMonitoring");

	if (!response || !response.ok) {
		throw new Error(`Event Monitoring request failed: ${response?.status ?? "no response"}`);
	}

	return (await response.json()) as EventLogSummary[];
}

/**
 * Calls the EventMonitoring Apex REST endpoint with `mode=log&id=<logId>`
 * to fetch one log's raw CSV payload and its field-name order. Parsing
 * the CSV into rows is left to the caller (see
 * `utils/eventLogCsvParser.ts`) since the column schema varies per
 * `eventType`.
 */
export async function getEventLogPayload(logId: string): Promise<EventLogPayload> {
	const sdk = await createDataSDK();
	const response = await sdk.fetch?.(
		`/services/apexrest/EventMonitoring?mode=log&id=${encodeURIComponent(logId)}`,
	);

	if (!response || !response.ok) {
		throw new Error(`Event Monitoring log request failed: ${response?.status ?? "no response"}`);
	}

	return (await response.json()) as EventLogPayload;
}
