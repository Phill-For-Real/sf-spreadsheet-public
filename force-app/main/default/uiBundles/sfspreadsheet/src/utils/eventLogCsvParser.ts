/**
 * Parses an EventLogFile's raw CSV payload (as returned by
 * `EventMonitoringService.cls`'s `mode=log` call — see
 * `data/eventMonitoringService.ts`) into row objects keyed by field name,
 * plus the two anomaly-highlighting predicates from the Event Monitoring
 * Console spec (latency and report-export volume). Pure functions only —
 * no AG Grid or network dependency — mirroring
 * `utils/executionArchitectureMatrix.ts`'s split between business logic
 * (here, unit tested) and rendering (in the page component).
 */

/** One parsed cell value: numeric fields are coerced to number, everything else stays a string; blank/missing cells are null either way. */
export type EventLogFieldValue = string | number | null;

/** One parsed CSV data row, keyed by field name (from `LogFileFieldNames`/`fieldNames`). */
export type EventLogRow = Record<string, EventLogFieldValue>;

/**
 * EventLogFile field names that are always numeric and feed the
 * threshold-based highlighting rules below. Every other field is left as
 * a string — several EventLogFile columns look numeric (REQUEST_ID,
 * TIMESTAMP, USER_ID) but are opaque identifiers, not quantities that
 * should ever be compared with `>`.
 */
const NUMERIC_FIELD_NAMES = new Set(["RUN_TIME", "NUMBER_OF_RECORDS"]);

/** RUN_TIME (ms) above this is flagged as a latency anomaly (spec: "Highlight row Red (Latency)"). */
export const HIGH_LATENCY_THRESHOLD_MS = 5000;

/** NUMBER_OF_RECORDS above this on a ReportExport event is flagged as a DLP/volume anomaly (spec: "Highlight row Orange"). */
export const HIGH_VOLUME_RECORD_THRESHOLD = 10000;

/**
 * Splits `fieldNames` (the comma-separated `LogFileFieldNames` string)
 * into trimmed, non-empty column headers, in CSV column order. Exported
 * so the page can build AG Grid `columnDefs` from exactly the same header
 * list used as this module's row object keys — one source of truth, no
 * risk of the two drifting apart.
 */
export function parseFieldNames(fieldNames: string): string[] {
	return fieldNames
		.split(",")
		.map((name) => name.trim())
		.filter((name) => name.length > 0);
}

/**
 * Tokenizes raw CSV text into rows of raw string cells, honoring
 * RFC-4180-style quoting: a field wrapped in double quotes may contain
 * commas or newlines, and an embedded double quote is escaped by
 * doubling it (""). EventLogFile CSV exports use this quoting for
 * free-text columns (e.g. URI, REQUEST_STATUS) that can legitimately
 * contain commas. Blank lines (no content at all between line breaks)
 * are dropped rather than surfaced as phantom one-cell rows.
 */
function tokenizeCsv(csvContent: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = "";
	let inQuotes = false;
	let sawAnyFieldContentOnThisRow = false;
	const len = csvContent.length;
	let i = 0;

	const endField = () => {
		row.push(field);
		field = "";
	};
	const endRow = () => {
		endField();
		// Drop lines that were entirely empty (a single blank cell and
		// nothing else was ever appended on this line).
		if (!(row.length === 1 && row[0] === "" && !sawAnyFieldContentOnThisRow)) {
			rows.push(row);
		}
		row = [];
		sawAnyFieldContentOnThisRow = false;
	};

	while (i < len) {
		const char = csvContent[i];

		if (inQuotes) {
			if (char === '"') {
				if (csvContent[i + 1] === '"') {
					field += '"';
					i += 2;
					continue;
				}
				inQuotes = false;
				i += 1;
				continue;
			}
			field += char;
			sawAnyFieldContentOnThisRow = true;
			i += 1;
			continue;
		}

		if (char === '"') {
			inQuotes = true;
			sawAnyFieldContentOnThisRow = true;
			i += 1;
			continue;
		}

		if (char === ",") {
			endField();
			sawAnyFieldContentOnThisRow = true;
			i += 1;
			continue;
		}

		if (char === "\r") {
			i += 1;
			if (csvContent[i] === "\n") i += 1;
			endRow();
			continue;
		}

		if (char === "\n") {
			i += 1;
			endRow();
			continue;
		}

		field += char;
		sawAnyFieldContentOnThisRow = true;
		i += 1;
	}

	// Final row if the content didn't end with a line break.
	if (field.length > 0 || row.length > 0 || sawAnyFieldContentOnThisRow) {
		endRow();
	}

	return rows;
}

/** Coerces one raw CSV cell into its typed field value for `header`. */
function toFieldValue(header: string, raw: string | undefined): EventLogFieldValue {
	if (raw === undefined || raw === "") {
		return null;
	}
	if (NUMERIC_FIELD_NAMES.has(header)) {
		const parsed = Number(raw);
		return Number.isFinite(parsed) ? parsed : null;
	}
	return raw;
}

/**
 * Parses an EventLogFile's `fieldNames` + `csvContent` (the `LogPayloadDTO`
 * shape from `EventMonitoringService.cls`) into row objects keyed by
 * field name. `csvContent`'s first line is the CSV's own header row
 * (redundant with `fieldNames`, which is used as the canonical column
 * order) — every line after it is treated as a data row. Returns `[]` for
 * empty/blank CSV content or a blank `fieldNames`.
 */
export function parseEventLogCsv(fieldNames: string, csvContent: string): EventLogRow[] {
	const headers = parseFieldNames(fieldNames);
	if (headers.length === 0 || !csvContent || csvContent.trim().length === 0) {
		return [];
	}

	const allRows = tokenizeCsv(csvContent);
	const dataRows = allRows.slice(1);

	return dataRows.map((cells) => {
		const row: EventLogRow = {};
		headers.forEach((header, index) => {
			row[header] = toFieldValue(header, cells[index]);
		});
		return row;
	});
}

/**
 * True when a row's RUN_TIME exceeds the latency threshold. Missing/blank
 * RUN_TIME (null) never matches — a log row with no timing data is not a
 * latency anomaly.
 */
export function isHighLatencyRow(row: EventLogRow): boolean {
	const runTime = row.RUN_TIME;
	return typeof runTime === "number" && runTime > HIGH_LATENCY_THRESHOLD_MS;
}

/**
 * True when a row's NUMBER_OF_RECORDS exceeds the DLP/volume threshold on
 * a ReportExport event — the spec's "mass export" warning. Scoped to
 * ReportExport because NUMBER_OF_RECORDS also appears on other EventTypes
 * (e.g. BulkApi) where a large count isn't a data-exfiltration signal.
 */
export function isHighVolumeReportExportRow(row: EventLogRow, eventType: string): boolean {
	const numberOfRecords = row.NUMBER_OF_RECORDS;
	return (
		eventType === "ReportExport" &&
		typeof numberOfRecords === "number" &&
		numberOfRecords > HIGH_VOLUME_RECORD_THRESHOLD
	);
}
