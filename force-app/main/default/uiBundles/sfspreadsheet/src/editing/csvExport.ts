import type { FieldMetadata, LoadedRecord } from "../types/record";
import { useDraftStore } from "./draftStore";
import { csvEscapeField } from "./clipboard";

/**
 * Builds CSV text for the currently loaded rows, applying the same
 * draft-over-original precedence and spreadsheet-formula-injection
 * protection used by copy/paste. Only loaded rows are exported — exporting
 * never silently triggers an unbounded server fetch beyond what's already
 * paged in (see hooks/spreadsheet/useSpreadsheetData.ts).
 */
export function buildCsvExport(records: LoadedRecord[], fieldMetadata: FieldMetadata[]): string {
	const store = useDraftStore.getState();
	const header = fieldMetadata.map((f) => csvEscapeField(f.label)).join(",");

	const rows = records.map((record) => {
		return fieldMetadata
			.map((field) => {
				const cell = store.getCellValue({
					objectApiName: record.key.objectApiName,
					recordId: record.key.recordId,
					fieldApiName: field.fieldApiName,
				});
				const text = cell.displayValue ?? (cell.value === null || cell.value === undefined ? "" : String(cell.value));
				return csvEscapeField(text);
			})
			.join(",");
	});

	return [header, ...rows].join("\n");
}

export function downloadCsv(filename: string, csvContent: string): void {
	const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	document.body.appendChild(link);
	link.click();
	document.body.removeChild(link);
	URL.revokeObjectURL(url);
}
