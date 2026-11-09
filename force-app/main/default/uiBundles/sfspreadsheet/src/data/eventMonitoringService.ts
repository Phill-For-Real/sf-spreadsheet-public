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
 * Thrown by `getEventLogPayload` specifically for a 404 — `EventMonitoringService.cls`
 * returns this status deliberately when the requested `EventLogFile` row is simply
 * gone (it rolled off Salesforce's own retention window between the list call and
 * the user's click, or a client-side list is otherwise stale). This is expected,
 * user-facing, non-error behavior, not a bug — see that class's own `handleGet()`
 * comment. `EventMonitoringConsolePage` catches this type to show a calm "log no
 * longer available" message instead of the generic error alert used for every
 * other failure (403/500/network/etc.).
 */
export class EventLogNotFoundError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "EventLogNotFoundError";
	}
}

/** Best-effort read of the Apex class's `{ "error": "..." }` JSON error body, so a real failure surfaces the actual server message instead of just a bare status code. */
async function readErrorMessage(response: Response): Promise<string | null> {
	try {
		const body = (await response.json()) as { error?: string };
		return typeof body.error === "string" && body.error.length > 0 ? body.error : null;
	} catch {
		return null;
	}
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

	if (!response) {
		throw new Error("Event Monitoring log request failed: no response");
	}

	if (!response.ok) {
		const serverMessage = await readErrorMessage(response);
		if (response.status === 404) {
			throw new EventLogNotFoundError(
				serverMessage ??
					"This log is no longer available — it may have rolled off Salesforce's retention window since the list was loaded.",
			);
		}
		throw new Error(serverMessage ?? `Event Monitoring log request failed: ${response.status}`);
	}

	return (await response.json()) as EventLogPayload;
}
