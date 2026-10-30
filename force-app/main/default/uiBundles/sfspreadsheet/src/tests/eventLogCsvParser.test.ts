import { describe, it, expect } from "vitest";
import {
	parseEventLogCsv,
	parseFieldNames,
	isHighLatencyRow,
	isHighVolumeReportExportRow,
	HIGH_LATENCY_THRESHOLD_MS,
	HIGH_VOLUME_RECORD_THRESHOLD,
	type EventLogRow,
} from "../utils/eventLogCsvParser";

describe("parseFieldNames", () => {
	it("splits a comma-separated field list and trims whitespace", () => {
		expect(parseFieldNames("EVENT_TYPE,TIMESTAMP, REQUEST_ID ,RUN_TIME")).toEqual([
			"EVENT_TYPE",
			"TIMESTAMP",
			"REQUEST_ID",
			"RUN_TIME",
		]);
	});

	it("drops empty segments", () => {
		expect(parseFieldNames("EVENT_TYPE,,RUN_TIME,")).toEqual(["EVENT_TYPE", "RUN_TIME"]);
	});

	it("returns an empty array for a blank string", () => {
		expect(parseFieldNames("")).toEqual([]);
	});
});

describe("parseEventLogCsv", () => {
	it("returns an empty array for empty CSV content", () => {
		expect(parseEventLogCsv("EVENT_TYPE,RUN_TIME", "")).toEqual([]);
	});

	it("returns an empty array for whitespace-only CSV content", () => {
		expect(parseEventLogCsv("EVENT_TYPE,RUN_TIME", "   \n  ")).toEqual([]);
	});

	it("returns an empty array when fieldNames is blank, even with CSV content", () => {
		expect(parseEventLogCsv("", "EVENT_TYPE,RUN_TIME\nApiEvent,100")).toEqual([]);
	});

	it("returns an empty array for header-only CSV content (no data rows)", () => {
		expect(parseEventLogCsv("EVENT_TYPE,RUN_TIME", "EVENT_TYPE,RUN_TIME")).toEqual([]);
	});

	it("parses a single data row keyed by field name", () => {
		const csv = "EVENT_TYPE,RUN_TIME\nApiEvent,123";
		const result = parseEventLogCsv("EVENT_TYPE,RUN_TIME", csv);
		expect(result).toEqual([{ EVENT_TYPE: "ApiEvent", RUN_TIME: 123 }]);
	});

	it("parses multiple data rows in order", () => {
		const csv = ["EVENT_TYPE,RUN_TIME", "ApiEvent,100", "ReportExport,200", "RestApi,300"].join("\n");
		const result = parseEventLogCsv("EVENT_TYPE,RUN_TIME", csv);
		expect(result).toEqual([
			{ EVENT_TYPE: "ApiEvent", RUN_TIME: 100 },
			{ EVENT_TYPE: "ReportExport", RUN_TIME: 200 },
			{ EVENT_TYPE: "RestApi", RUN_TIME: 300 },
		]);
	});

	it("coerces NUMBER_OF_RECORDS and RUN_TIME to numbers, not strings", () => {
		const csv = "EVENT_TYPE,RUN_TIME,NUMBER_OF_RECORDS\nReportExport,42,100";
		const [row] = parseEventLogCsv("EVENT_TYPE,RUN_TIME,NUMBER_OF_RECORDS", csv);
		expect(row.RUN_TIME).toBe(42);
		expect(typeof row.RUN_TIME).toBe("number");
		expect(row.NUMBER_OF_RECORDS).toBe(100);
		expect(typeof row.NUMBER_OF_RECORDS).toBe("number");
	});

	it("treats a blank numeric field as null rather than NaN or empty string", () => {
		const csv = "EVENT_TYPE,RUN_TIME\nApiEvent,";
		const [row] = parseEventLogCsv("EVENT_TYPE,RUN_TIME", csv);
		expect(row.RUN_TIME).toBeNull();
	});

	it("treats a missing trailing numeric column (short row) as null", () => {
		const csv = "EVENT_TYPE,RUN_TIME,NUMBER_OF_RECORDS\nApiEvent";
		const [row] = parseEventLogCsv("EVENT_TYPE,RUN_TIME,NUMBER_OF_RECORDS", csv);
		expect(row.EVENT_TYPE).toBe("ApiEvent");
		expect(row.RUN_TIME).toBeNull();
		expect(row.NUMBER_OF_RECORDS).toBeNull();
	});

	it("treats a blank non-numeric field as null, not an empty string", () => {
		const csv = "EVENT_TYPE,URI\nApiEvent,";
		const [row] = parseEventLogCsv("EVENT_TYPE,URI", csv);
		expect(row.URI).toBeNull();
	});

	it("does not coerce non-numeric-field columns that happen to look numeric", () => {
		const csv = "EVENT_TYPE,REQUEST_ID\nApiEvent,007";
		const [row] = parseEventLogCsv("EVENT_TYPE,REQUEST_ID", csv);
		expect(row.REQUEST_ID).toBe("007");
		expect(typeof row.REQUEST_ID).toBe("string");
	});

	it("parses a quoted field containing a comma as a single cell", () => {
		const csv = 'EVENT_TYPE,URI,RUN_TIME\nApiEvent,"/services/data?a=1,b=2",50';
		const [row] = parseEventLogCsv("EVENT_TYPE,URI,RUN_TIME", csv);
		expect(row.URI).toBe("/services/data?a=1,b=2");
		expect(row.RUN_TIME).toBe(50);
	});

	it("unescapes doubled quotes inside a quoted field", () => {
		const csv = 'EVENT_TYPE,MESSAGE\nApiEvent,"She said ""hello"", then left"';
		const [row] = parseEventLogCsv("EVENT_TYPE,MESSAGE", csv);
		expect(row.MESSAGE).toBe('She said "hello", then left');
	});

	it("handles multiple quoted fields with commas in the same row", () => {
		const csv = 'A,B,C\n"x,1","y,2","z,3"';
		const [row] = parseEventLogCsv("A,B,C", csv);
		expect(row).toEqual({ A: "x,1", B: "y,2", C: "z,3" });
	});

	it("handles CRLF line endings", () => {
		const csv = "EVENT_TYPE,RUN_TIME\r\nApiEvent,10\r\nReportExport,20";
		const result = parseEventLogCsv("EVENT_TYPE,RUN_TIME", csv);
		expect(result).toEqual([
			{ EVENT_TYPE: "ApiEvent", RUN_TIME: 10 },
			{ EVENT_TYPE: "ReportExport", RUN_TIME: 20 },
		]);
	});
});

describe("isHighLatencyRow", () => {
	it("is false at exactly the threshold (boundary, not strictly greater)", () => {
		const row: EventLogRow = { RUN_TIME: HIGH_LATENCY_THRESHOLD_MS };
		expect(isHighLatencyRow(row)).toBe(false);
	});

	it("is true just above the threshold", () => {
		const row: EventLogRow = { RUN_TIME: HIGH_LATENCY_THRESHOLD_MS + 1 };
		expect(isHighLatencyRow(row)).toBe(true);
	});

	it("is false just below the threshold", () => {
		const row: EventLogRow = { RUN_TIME: HIGH_LATENCY_THRESHOLD_MS - 1 };
		expect(isHighLatencyRow(row)).toBe(false);
	});

	it("is false when RUN_TIME is null (missing/blank)", () => {
		const row: EventLogRow = { RUN_TIME: null };
		expect(isHighLatencyRow(row)).toBe(false);
	});

	it("is false when RUN_TIME is absent entirely", () => {
		expect(isHighLatencyRow({})).toBe(false);
	});
});

describe("isHighVolumeReportExportRow", () => {
	it("is false at exactly the threshold (boundary, not strictly greater)", () => {
		const row: EventLogRow = { NUMBER_OF_RECORDS: HIGH_VOLUME_RECORD_THRESHOLD };
		expect(isHighVolumeReportExportRow(row, "ReportExport")).toBe(false);
	});

	it("is true just above the threshold on a ReportExport event", () => {
		const row: EventLogRow = { NUMBER_OF_RECORDS: HIGH_VOLUME_RECORD_THRESHOLD + 1 };
		expect(isHighVolumeReportExportRow(row, "ReportExport")).toBe(true);
	});

	it("is false just below the threshold", () => {
		const row: EventLogRow = { NUMBER_OF_RECORDS: HIGH_VOLUME_RECORD_THRESHOLD - 1 };
		expect(isHighVolumeReportExportRow(row, "ReportExport")).toBe(false);
	});

	it("is false above the threshold on a non-ReportExport event type", () => {
		const row: EventLogRow = { NUMBER_OF_RECORDS: HIGH_VOLUME_RECORD_THRESHOLD + 1 };
		expect(isHighVolumeReportExportRow(row, "BulkApi")).toBe(false);
	});

	it("is false when NUMBER_OF_RECORDS is null", () => {
		const row: EventLogRow = { NUMBER_OF_RECORDS: null };
		expect(isHighVolumeReportExportRow(row, "ReportExport")).toBe(false);
	});
});
