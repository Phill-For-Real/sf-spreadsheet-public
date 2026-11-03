import { z } from "zod";
import type { FieldMetadata } from "../types/record";

/**
 * Validates a single candidate field value against its Salesforce field
 * metadata. This is client-side validation only — it catches obvious
 * mistakes early (wrong type, missing required value, out-of-range picklist)
 * so users get instant feedback, but it is never the final authority.
 * Salesforce still enforces validation rules, required-ness tied to record
 * type, duplicate rules, and field-level security at save time — see
 * `saveCoordinator.ts`, which surfaces server-rejected values even when
 * client validation passed.
 */
export function validateFieldValue(metadata: FieldMetadata, rawValue: unknown): string[] {
	const errors: string[] = [];

	if (!metadata.updateable || metadata.calculated) {
		errors.push(`${metadata.label} is read-only and cannot be edited.`);
		return errors;
	}

	const isEmpty = rawValue === null || rawValue === undefined || rawValue === "";

	if (metadata.required && isEmpty) {
		errors.push(`${metadata.label} is required.`);
		return errors;
	}

	if (isEmpty) {
		return errors;
	}

	switch (metadata.dataType) {
		case "string":
		case "textarea": {
			const schema = z.string();
			const result = schema.safeParse(rawValue);
			if (!result.success) {
				errors.push(`${metadata.label} must be text.`);
				break;
			}
			if (metadata.length && result.data.length > metadata.length) {
				errors.push(`${metadata.label} must be ${metadata.length} characters or fewer.`);
			}
			break;
		}
		case "number":
		case "currency":
		case "percent": {
			const numeric = typeof rawValue === "number" ? rawValue : Number(rawValue);
			if (typeof rawValue !== "number" && (rawValue === "" || Number.isNaN(numeric))) {
				errors.push(`${metadata.label} must be a number.`);
				break;
			}
			if (Number.isNaN(numeric)) {
				errors.push(`${metadata.label} must be a number.`);
				break;
			}
			if (metadata.dataType === "percent" && (numeric < 0 || numeric > 100)) {
				errors.push(`${metadata.label} must be between 0 and 100.`);
			}
			if (metadata.dataType === "currency" && numeric < 0) {
				errors.push(`${metadata.label} cannot be negative.`);
			}
			break;
		}
		case "boolean": {
			if (typeof rawValue !== "boolean") {
				errors.push(`${metadata.label} must be true or false.`);
			}
			break;
		}
		case "date":
		case "datetime": {
			const dateValue = typeof rawValue === "string" ? rawValue : String(rawValue);
			const parsed = new Date(dateValue);
			if (Number.isNaN(parsed.getTime())) {
				errors.push(`${metadata.label} must be a valid date.`);
			}
			break;
		}
		case "picklist": {
			const options = metadata.picklistValues ?? [];
			const stringValue = String(rawValue);
			const match = options.find((opt) => opt.value === stringValue);
			if (!match) {
				errors.push(`${metadata.label} must be one of the available picklist values.`);
			} else if (match.active === false) {
				// Not `!match.active`: the UI API's picklist-values-by-record-type
				// endpoint returns `active: null` (not `true`) for every value on
				// some record types (confirmed live for Opportunity.StageName and
				// Case.Status) — treating a missing/null flag as inactive would
				// reject a value the dropdown itself just offered as valid.
				errors.push(`${metadata.label} value "${match.label}" is inactive.`);
			}
			break;
		}
		case "reference":
		case "id": {
			errors.push(`${metadata.label} cannot be edited directly.`);
			break;
		}
		case "unsupported": {
			errors.push(`${metadata.label} has an unsupported field type for editing.`);
			break;
		}
	}

	return errors;
}

/**
 * Coerces a raw string (e.g. pasted clipboard text) into the type expected
 * by the field's metadata. Returns `{ ok: false }` when the value can't be
 * meaningfully converted — callers should treat that as a validation error
 * rather than writing a garbage value into the draft.
 */
export function coerceValueForField(
	metadata: FieldMetadata,
	raw: string,
): { ok: true; value: unknown } | { ok: false; reason: string } {
	const trimmed = raw.trim();

	if (trimmed === "") {
		return { ok: true, value: null };
	}

	switch (metadata.dataType) {
		case "number":
		case "percent": {
			const cleaned = trimmed.replace(/,/g, "").replace(/%$/, "");
			const num = Number(cleaned);
			if (Number.isNaN(num)) return { ok: false, reason: `"${raw}" is not a valid number.` };
			return { ok: true, value: num };
		}
		case "currency": {
			const cleaned = trimmed.replace(/[,$]/g, "");
			const num = Number(cleaned);
			if (Number.isNaN(num)) return { ok: false, reason: `"${raw}" is not a valid currency amount.` };
			return { ok: true, value: num };
		}
		case "boolean": {
			const lowered = trimmed.toLowerCase();
			if (["true", "1", "yes", "y"].includes(lowered)) return { ok: true, value: true };
			if (["false", "0", "no", "n"].includes(lowered)) return { ok: true, value: false };
			return { ok: false, reason: `"${raw}" is not a valid true/false value.` };
		}
		case "date": {
			const parsed = new Date(trimmed);
			if (Number.isNaN(parsed.getTime())) return { ok: false, reason: `"${raw}" is not a valid date.` };
			return { ok: true, value: parsed.toISOString().slice(0, 10) };
		}
		case "datetime": {
			const parsed = new Date(trimmed);
			if (Number.isNaN(parsed.getTime()))
				return { ok: false, reason: `"${raw}" is not a valid date/time.` };
			return { ok: true, value: parsed.toISOString() };
		}
		case "picklist": {
			const options = metadata.picklistValues ?? [];
			const byValue = options.find((o) => o.value.toLowerCase() === trimmed.toLowerCase());
			const byLabel = options.find((o) => o.label.toLowerCase() === trimmed.toLowerCase());
			const match = byValue ?? byLabel;
			if (!match) return { ok: false, reason: `"${raw}" is not a valid option.` };
			return { ok: true, value: match.value };
		}
		case "string":
		case "textarea":
			return { ok: true, value: trimmed };
		case "reference":
		case "id":
		case "unsupported":
			return { ok: false, reason: `${metadata.label} cannot be set from pasted text.` };
	}
}
