import type { FieldKey, FieldMetadata } from "../types/record";
import { coerceValueForField } from "./validation";

/** Parses tab-separated clipboard text (Excel/Sheets format) into a 2D grid of strings. */
export function parseTsv(text: string): string[][] {
	const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
	const lines = normalized.split("\n");
	// Trailing newline from copy produces one trailing empty row — drop it.
	if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
	return lines.map((line) => line.split("\t"));
}

/** Serializes a 2D grid of display strings into tab-separated clipboard text. */
export function toTsv(rows: string[][]): string {
	return rows.map((row) => row.join("\t")).join("\n");
}

export interface PasteTargetColumn {
	fieldApiName: string;
}

export interface PasteTargetRow {
	objectApiName: string;
	recordId: string;
}

export interface PasteRejection {
	rowIndex: number;
	colIndex: number;
	fieldApiName: string;
	recordId: string;
	rawValue: string;
	reason: string;
}

export interface PasteAcceptance {
	key: FieldKey;
	value: unknown;
}

export interface PastePlan {
	accepted: PasteAcceptance[];
	rejected: PasteRejection[];
}

/**
 * Plans a paste operation: maps pasted TSV cells onto destination rows/columns
 * starting at the active cell, checks editability, converts each value to the
 * field's Salesforce type, and validates it. Nothing is written to the draft
 * store here — the caller applies `accepted` as a single undo-able command so
 * the whole paste can be undone in one action (see editing/commands.ts).
 *
 * Mismatched dimensions are handled by clamping: if fewer destination rows/columns
 * are available than pasted cells, the extra pasted cells are silently dropped,
 * matching common spreadsheet behavior when pasting past the end of a sheet.
 */
export function planPaste(
	tsvRows: string[][],
	destRows: PasteTargetRow[],
	destColumns: PasteTargetColumn[],
	getMetadata: (objectApiName: string, fieldApiName: string) => FieldMetadata | undefined,
): PastePlan {
	const accepted: PasteAcceptance[] = [];
	const rejected: PasteRejection[] = [];

	const rowCount = Math.min(tsvRows.length, destRows.length);

	for (let r = 0; r < rowCount; r++) {
		const sourceRow = tsvRows[r];
		const destRow = destRows[r];
		const colCount = Math.min(sourceRow.length, destColumns.length);

		for (let c = 0; c < colCount; c++) {
			const rawValue = sourceRow[c];
			const column = destColumns[c];
			const metadata = getMetadata(destRow.objectApiName, column.fieldApiName);

			if (!metadata) {
				rejected.push({
					rowIndex: r,
					colIndex: c,
					fieldApiName: column.fieldApiName,
					recordId: destRow.recordId,
					rawValue,
					reason: `Unknown field "${column.fieldApiName}".`,
				});
				continue;
			}

			if (!metadata.updateable || metadata.calculated) {
				rejected.push({
					rowIndex: r,
					colIndex: c,
					fieldApiName: column.fieldApiName,
					recordId: destRow.recordId,
					rawValue,
					reason: `${metadata.label} is read-only.`,
				});
				continue;
			}

			const coerced = coerceValueForField(metadata, rawValue);
			if (!coerced.ok) {
				rejected.push({
					rowIndex: r,
					colIndex: c,
					fieldApiName: column.fieldApiName,
					recordId: destRow.recordId,
					rawValue,
					reason: coerced.reason,
				});
				continue;
			}

			accepted.push({
				key: {
					objectApiName: destRow.objectApiName,
					recordId: destRow.recordId,
					fieldApiName: column.fieldApiName,
				},
				value: coerced.value,
			});
		}
	}

	return { accepted, rejected };
}

/**
 * Writes TSV text to the system clipboard. Falls back to a visible error
 * rather than failing silently when the Clipboard API is unavailable
 * (e.g. insecure context, or permission denied).
 */
export async function copyToClipboard(text: string): Promise<{ ok: true } | { ok: false; reason: string }> {
	if (!navigator.clipboard || !navigator.clipboard.writeText) {
		return { ok: false, reason: "Clipboard access is not available in this browser context." };
	}
	try {
		await navigator.clipboard.writeText(text);
		return { ok: true };
	} catch {
		return { ok: false, reason: "Clipboard write was blocked. Check browser permissions." };
	}
}

export async function readFromClipboard(): Promise<{ ok: true; text: string } | { ok: false; reason: string }> {
	if (!navigator.clipboard || !navigator.clipboard.readText) {
		return { ok: false, reason: "Clipboard access is not available in this browser context." };
	}
	try {
		const text = await navigator.clipboard.readText();
		return { ok: true, text };
	} catch {
		return { ok: false, reason: "Clipboard read was blocked. Check browser permissions, or use Ctrl/Cmd+V." };
	}
}

/**
 * Escapes a display value for safe CSV export and spreadsheet-formula-injection
 * protection. Values beginning with =, +, -, @, tab, or CR (characters that
 * Excel/Sheets/LibreOffice interpret as the start of a formula) are prefixed
 * with a single quote so they're treated as literal text when opened, per
 * OWASP's CSV injection guidance.
 */
export function sanitizeForSpreadsheetExport(value: string): string {
	if (/^[=+\-@\t\r]/.test(value)) {
		return `'${value}`;
	}
	return value;
}

/** Escapes a single field for CSV (RFC 4180 quoting) after formula-injection sanitization. */
export function csvEscapeField(value: string): string {
	const sanitized = sanitizeForSpreadsheetExport(value);
	if (/[",\n]/.test(sanitized)) {
		return `"${sanitized.replace(/"/g, '""')}"`;
	}
	return sanitized;
}
