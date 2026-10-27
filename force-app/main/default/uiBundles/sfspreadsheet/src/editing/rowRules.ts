/**
 * A generic "evaluate a rule over every row, flag the ones that fail"
 * primitive, shared by every use case whose signature feature is
 * rule-based flagging + a bulk fix (Pipeline Hygiene Inspector, Lead
 * Qualification Review, Customer Health Risk Register, Duplicate Record
 * Resolution Workbench). Each use case supplies its own `RowRule<T>[]` —
 * its own business logic for what "stale" or "low score" or "a likely
 * duplicate" means — and this module only ever evaluates and reports;
 * applying a fix goes through `editing/commands.ts`'s `applyBulkEdit`.
 *
 * Deliberately pure and React/AG-Grid-free, matching every other module in
 * `editing/` (see validation.ts) — so rule logic is unit-testable without
 * mounting a grid.
 */

export type RuleSeverity = "error" | "warning" | "info";

export interface RuleViolation {
	ruleId: string;
	severity: RuleSeverity;
	message: string;
}

export interface RowRule<T> {
	id: string;
	label: string;
	severity: RuleSeverity;
	/** Returns true when the row VIOLATES this rule (not when it passes). */
	evaluate: (row: T) => boolean;
	message: (row: T) => string;
}

/**
 * Evaluates every rule against every row, returning a map keyed by
 * `getRowId(row)` — NOT by the row object's own reference. A caller always
 * needs to look a row's violations back up later from a DIFFERENT object
 * (e.g. the grid gives you a `SpreadsheetRowData` built fresh on every
 * render, not the exact row object `evaluateRules` was called with), so
 * keying by object identity would make every lookup silently miss. Keying
 * by a stable id (normally the row's `recordId`) is what makes the map
 * actually usable across that rebuild. A row with no violations is simply
 * absent from the returned map (not present with an empty array), so
 * callers can test `violationsByRowId.has(id)` as a cheap presence check.
 */
export function evaluateRules<T>(rows: T[], rules: RowRule<T>[], getRowId: (row: T) => string): Map<string, RuleViolation[]> {
	const violationsByRowId = new Map<string, RuleViolation[]>();

	for (const row of rows) {
		const violations: RuleViolation[] = [];
		for (const rule of rules) {
			if (rule.evaluate(row)) {
				violations.push({ ruleId: rule.id, severity: rule.severity, message: rule.message(row) });
			}
		}
		if (violations.length > 0) {
			violationsByRowId.set(getRowId(row), violations);
		}
	}

	return violationsByRowId;
}

/** The most severe violation across a row's violations, for a single flag-cell indicator (error > warning > info). */
export function mostSevere(violations: RuleViolation[]): RuleSeverity | null {
	if (violations.some((v) => v.severity === "error")) return "error";
	if (violations.some((v) => v.severity === "warning")) return "warning";
	if (violations.some((v) => v.severity === "info")) return "info";
	return null;
}
