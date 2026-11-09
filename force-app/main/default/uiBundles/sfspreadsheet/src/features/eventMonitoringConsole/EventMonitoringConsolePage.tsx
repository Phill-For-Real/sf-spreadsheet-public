import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Inbox, Loader } from "lucide-react";
import { AgGridReact } from "ag-grid-react";
import type { CellClassParams, ColDef } from "ag-grid-community";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { Badge } from "../../components/ui/badge";
import { ensureGridModulesRegistered } from "../../components/SpreadsheetGrid/gridSetup";
import { spreadsheetGridTheme } from "../../components/SpreadsheetGrid/gridTheme";
import {
	getEventLogs,
	getEventLogPayload,
	EventLogNotFoundError,
	type EventLogSummary,
} from "../../data/eventMonitoringService";
import {
	parseEventLogCsv,
	parseFieldNames,
	isHighLatencyRow,
	isHighVolumeReportExportRow,
	type EventLogRow,
} from "../../utils/eventLogCsvParser";

// Register AG Grid modules once
ensureGridModulesRegistered();

interface EventTypeGroup {
	eventType: string;
	entries: EventLogSummary[];
}

/** Formats a byte count (EventLogFile.LogFileLength) as a short human-readable size. */
function formatBytes(bytes: number): string {
	if (!Number.isFinite(bytes) || bytes < 0) return "—";
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Formats an EventLogFile LogDate (a date-only string) for display, falling back to the raw value if unparseable. */
function formatLogDate(logDate: string): string {
	if (!logDate) return "";
	try {
		const parsed = new Date(logDate);
		if (Number.isNaN(parsed.getTime())) return logDate;
		return parsed.toLocaleDateString();
	} catch {
		return logDate;
	}
}

/** Prettifies a raw EventLogFile CSV header (e.g. "RUN_TIME") into a readable column title ("Run Time"). */
function prettifyFieldName(field: string): string {
	return field
		.split("_")
		.filter(Boolean)
		.map((word) => word.charAt(0) + word.slice(1).toLowerCase())
		.join(" ");
}

/**
 * Shared `cellClassRules`, applied to every dynamically-generated column so
 * every cell in an anomalous row picks up the highlight — the same
 * per-column-application pattern `ExecutionArchitectureNavigatorPage` uses
 * to approximate whole-row highlighting with AG Grid Community (no
 * Enterprise row-styling module registered here — see `gridSetup.ts`).
 * Red (latency) takes priority over orange (volume) when a row somehow
 * matches both, since the spec lists latency first and the two Tailwind
 * background classes would otherwise both apply with an unpredictable
 * visual result.
 */
function getAnomalyCellClassRules(eventType: string): Record<string, (params: CellClassParams<EventLogRow>) => boolean> {
	return {
		"bg-red-100 border border-red-300": (params) => !!params.data && isHighLatencyRow(params.data),
		"bg-orange-100 border border-orange-300": (params) =>
			!!params.data && !isHighLatencyRow(params.data) && isHighVolumeReportExportRow(params.data, eventType),
	};
}

/**
 * EventMonitoringConsolePage: a two-pane diagnostics console over standard
 * `EventLogFile` records. The left pane lists available logs grouped by
 * `eventType`; selecting one fetches and parses its CSV payload into the
 * right pane's grid, with dynamic columns built from that log's own field
 * schema and `cellClassRules` flagging high-latency and high-volume
 * anomalies (see `utils/eventLogCsvParser.ts`).
 */
export default function EventMonitoringConsolePage() {
	const [logs, setLogs] = useState<EventLogSummary[]>([]);
	const [loadingLogs, setLoadingLogs] = useState(true);
	const [logsError, setLogsError] = useState<string | null>(null);

	const [selectedLog, setSelectedLog] = useState<EventLogSummary | null>(null);
	const [rows, setRows] = useState<EventLogRow[]>([]);
	const [fieldOrder, setFieldOrder] = useState<string[]>([]);
	const [loadingPayload, setLoadingPayload] = useState(false);
	const [payloadError, setPayloadError] = useState<string | null>(null);
	const [payloadNotFound, setPayloadNotFound] = useState<string | null>(null);

	// Load the log list on mount.
	useEffect(() => {
		let isMounted = true;

		(async () => {
			try {
				setLoadingLogs(true);
				setLogsError(null);
				const data = await getEventLogs();
				if (isMounted) {
					setLogs(data);
				}
			} catch (err) {
				if (isMounted) {
					setLogsError(err instanceof Error ? err.message : "Failed to load event logs");
				}
			} finally {
				if (isMounted) {
					setLoadingLogs(false);
				}
			}
		})();

		return () => {
			isMounted = false;
		};
	}, []);

	const groupedLogs: EventTypeGroup[] = useMemo(() => {
		const groups = new Map<string, EventLogSummary[]>();
		for (const log of logs) {
			const entries = groups.get(log.eventType) ?? [];
			entries.push(log);
			groups.set(log.eventType, entries);
		}
		return Array.from(groups.entries())
			.map(([eventType, entries]) => ({ eventType, entries }))
			.sort((a, b) => a.eventType.localeCompare(b.eventType));
	}, [logs]);

	const handleSelectLog = useCallback(async (log: EventLogSummary) => {
		setSelectedLog(log);
		setLoadingPayload(true);
		setPayloadError(null);
		setPayloadNotFound(null);
		setRows([]);
		setFieldOrder([]);

		try {
			const payload = await getEventLogPayload(log.id);
			const headers = parseFieldNames(payload.fieldNames);
			const parsedRows = parseEventLogCsv(payload.fieldNames, payload.csvContent);
			setFieldOrder(headers);
			setRows(parsedRows);
		} catch (err) {
			if (err instanceof EventLogNotFoundError) {
				setPayloadNotFound(err.message);
			} else {
				setPayloadError(err instanceof Error ? err.message : "Failed to load log payload");
			}
		} finally {
			setLoadingPayload(false);
		}
	}, []);

	const columnDefs: ColDef<EventLogRow>[] = useMemo(() => {
		const eventType = selectedLog?.eventType ?? "";
		return fieldOrder.map((field) => ({
			field,
			headerName: prettifyFieldName(field),
			headerTooltip: field,
			minWidth: 130,
			filter: true,
			sortable: true,
			resizable: true,
			cellClassRules: getAnomalyCellClassRules(eventType),
		}));
	}, [fieldOrder, selectedLog]);

	const anomalyStats = useMemo(() => {
		const eventType = selectedLog?.eventType ?? "";
		let highLatency = 0;
		let highVolume = 0;
		for (const row of rows) {
			if (isHighLatencyRow(row)) {
				highLatency += 1;
			} else if (isHighVolumeReportExportRow(row, eventType)) {
				highVolume += 1;
			}
		}
		return { highLatency, highVolume };
	}, [rows, selectedLog]);

	if (loadingLogs) {
		return (
			<div className="flex h-[calc(100vh-4rem)] flex-col items-center justify-center bg-white">
				<Loader className="h-8 w-8 animate-spin text-blue-600" />
				<p className="mt-4 text-gray-600">Loading event logs...</p>
			</div>
		);
	}

	if (logsError) {
		return (
			<div className="flex h-[calc(100vh-4rem)] flex-col bg-white p-4">
				<Alert variant="destructive">
					<AlertCircle className="h-4 w-4" />
					<AlertTitle>Error loading event logs</AlertTitle>
					<AlertDescription>{logsError}</AlertDescription>
				</Alert>
			</div>
		);
	}

	if (logs.length === 0) {
		return (
			<div className="flex h-[calc(100vh-4rem)] flex-col bg-white">
				<div className="border-b border-gray-200 p-4">
					<h1 className="text-2xl font-bold text-gray-900">Event Monitoring Log &amp; API Diagnostics Console</h1>
					<p className="mt-1 text-sm text-gray-600">
						Parse EventLogFile records to detect high-latency transactions and large report exports.
					</p>
				</div>
				<div className="flex flex-1 flex-col items-center justify-center text-center px-6">
					<Inbox className="h-12 w-12 text-gray-400" />
					<h2 className="mt-4 text-lg font-semibold text-gray-900">No event logs found</h2>
					<p className="mt-2 max-w-md text-sm text-gray-600">
						This org has no <code className="rounded bg-gray-100 px-1 py-0.5 text-xs">EventLogFile</code> records right
						now. Event Monitoring may not be enabled for this org's edition, or logs simply haven't been generated
						yet — Salesforce produces these on a rolling basis as users interact with the platform. This is not an
						error; check back once Event Monitoring has data to diagnose.
					</p>
				</div>
			</div>
		);
	}

	return (
		<div className="flex h-[calc(100vh-4rem)] flex-col bg-white">
			{/* Header */}
			<div className="border-b border-gray-200 p-4">
				<h1 className="text-2xl font-bold text-gray-900">Event Monitoring Log &amp; API Diagnostics Console</h1>
				<p className="mt-1 text-sm text-gray-600">
					{logs.length} log{logs.length === 1 ? "" : "s"} across {groupedLogs.length} event type
					{groupedLogs.length === 1 ? "" : "s"}. Select a log to parse and inspect its records.
				</p>
			</div>

			{/* Two-pane body */}
			<div className="flex flex-1 overflow-hidden">
				{/* Log selector panel */}
				<div className="w-80 flex-shrink-0 overflow-y-auto border-r border-gray-200 bg-gray-50">
					{groupedLogs.map((group) => (
						<div key={group.eventType}>
							<div className="sticky top-0 flex items-center justify-between bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
								<span>{group.eventType}</span>
								<Badge variant="secondary">{group.entries.length}</Badge>
							</div>
							{group.entries.map((log) => {
								const isSelected = selectedLog?.id === log.id;
								return (
									<button
										key={log.id}
										type="button"
										onClick={() => void handleSelectLog(log)}
										className={`block w-full border-b border-gray-200 px-3 py-2 text-left text-sm transition-colors ${
											isSelected ? "bg-blue-50 border-l-4 border-l-blue-600" : "hover:bg-gray-100"
										}`}
									>
										<div className="font-medium text-gray-900">{formatLogDate(log.logDate)}</div>
										<div className="text-xs text-gray-500">{formatBytes(log.logFileLength)}</div>
									</button>
								);
							})}
						</div>
					))}
				</div>

				{/* Parsed event grid */}
				<div className="flex flex-1 flex-col overflow-hidden">
					{!selectedLog && (
						<div className="flex flex-1 items-center justify-center text-center">
							<p className="text-gray-500">Select a log on the left to view its parsed records.</p>
						</div>
					)}

					{selectedLog && loadingPayload && (
						<div className="flex flex-1 items-center justify-center">
							<Loader className="h-6 w-6 animate-spin text-blue-600" />
							<span className="ml-3 text-gray-600">Loading and parsing log payload...</span>
						</div>
					)}

					{selectedLog && !loadingPayload && payloadNotFound && (
						<div className="flex flex-1 flex-col items-center justify-center text-center px-6">
							<Inbox className="h-12 w-12 text-gray-400" />
							<h2 className="mt-4 text-lg font-semibold text-gray-900">Log no longer available</h2>
							<p className="mt-2 max-w-md text-sm text-gray-600">{payloadNotFound}</p>
						</div>
					)}

					{selectedLog && !loadingPayload && !payloadNotFound && payloadError && (
						<div className="p-4">
							<Alert variant="destructive">
								<AlertCircle className="h-4 w-4" />
								<AlertTitle>Error loading log</AlertTitle>
								<AlertDescription>{payloadError}</AlertDescription>
							</Alert>
						</div>
					)}

					{selectedLog && !loadingPayload && !payloadError && !payloadNotFound && (
						<>
							<div className="flex items-center justify-between border-b border-gray-200 bg-gray-50 px-4 py-2">
								<div className="text-sm text-gray-700">
									<span className="font-semibold">{selectedLog.eventType}</span> &middot; {rows.length} row
									{rows.length === 1 ? "" : "s"}
								</div>
								<div className="flex gap-2">
									{anomalyStats.highLatency > 0 && (
										<Badge className="bg-red-100 text-red-800">
											{anomalyStats.highLatency} high-latency
										</Badge>
									)}
									{anomalyStats.highVolume > 0 && (
										<Badge className="bg-orange-100 text-orange-800">
											{anomalyStats.highVolume} high-volume export
										</Badge>
									)}
								</div>
							</div>
							<div className="flex-1 overflow-hidden">
								{rows.length === 0 ? (
									<div className="flex h-full items-center justify-center text-gray-500">
										This log has no data rows.
									</div>
								) : (
									<AgGridReact<EventLogRow>
										columnDefs={columnDefs}
										rowData={rows}
										theme={spreadsheetGridTheme}
										defaultColDef={{ sortable: true, resizable: true }}
										pagination
										paginationPageSize={50}
									/>
								)}
							</div>
						</>
					)}
				</div>
			</div>
		</div>
	);
}
