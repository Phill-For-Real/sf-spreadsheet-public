/**
 * "Explain this value" — a pure function that turns one grid cell (a
 * LineItemTemplateRow + the Period it's being rendered for) into a flat,
 * human-readable explanation: what kind of row it is, which other codes
 * (same-statement, cross-statement, or prior-period) it depends on, and —
 * for a calculated row — the formula string driving it. This is read-only
 * description, never a second evaluation path: dependency codes are parsed
 * via `parseFormula`'s own token grammar (the same one `evaluateFormula`
 * and `evaluateFormulaWithStatus` already use), not a hand-rolled parallel
 * parser that could silently drift from the real grammar's rules.
 *
 * Built per A13's FS-31 remit ("Add an Explain this value panel. Show
 * reported value, adjustment, policy, formula version, dependencies,
 * source, and calculation status") — scoped to what's actually deployed
 * today: dependencies, formula text, and row kind are real and always
 * available; `valueStatus`/evidence/formula-version are accepted as
 * OPTIONAL inputs (see `ExplainValueContext`) because the schema fields
 * that would supply them (`Value_Status__c`, `Formula_Version__c`,
 * `Financial_Line_Value_Evidence__c`) are specified by A02/A03/A04 but not
 * yet deployed (see docs/financial-spreading/analyst-workflow-contract.md
 * §3) — this function must not pretend those are populated when the caller
 * has nothing to pass for them.
 */

import { isProductChain, parseFormula, parseProductChain, type FormulaToken } from "./formulaEvaluator";
import type { LineItemTemplateRow } from "../types/financialSpread";

/**
 * One dependency this row's formula reads. `statementPrefix` is the raw
 * alias token as written in Formula__c (e.g. "BS"), not resolved to a full
 * Statement_Type__c name — resolving that mapping (`STATEMENT_PREFIXES`)
 * lives in `financialGridColumnBuilder.tsx`, which this module must not
 * import from: that file is this module's eventual caller (see
 * analyst-workflow-contract.md §3), and a back-import here would create a
 * circular dependency. A caller that wants the full statement-type name for
 * display resolves it itself via `STATEMENT_PREFIXES[dep.statementPrefix]`.
 */
export interface ExplainDependency {
	code: string;
	/** null = "this statement" (no PREFIX.-token) */
	statementPrefix: string | null;
	isPrevPeriod: boolean;
}

export type ExplainKind = "SectionHeader" | "EditableLineItem" | "DetailAggregated" | "CalculatedFormula";

export interface ExplainValueResult {
	kind: ExplainKind;
	label: string;
	code: string;
	statementType: string;
	/** The literal Formula__c string, only for kind === "CalculatedFormula". */
	formula: string | null;
	/** Parsed from `formula` via the real grammar — empty for every non-formula kind. */
	dependencies: ExplainDependency[];
	/** Optional context the caller supplies when available — see header comment. Each field is independently optional; a caller with only some of these (e.g. valueStatus but no evidence) should pass only what it has. */
	valueStatus?: string;
	formulaVersion?: string;
	evidence?: { sourceDocument?: string; sourceLocation?: string; reportedValue?: number | null; adjustmentValue?: number | null; adjustmentReason?: string };
}

/**
 * Extracts every code token a formula references, across the numerator and
 * (if present) denominator chains, or a product chain's terms — reusing
 * `parseFormula`/`parseProductChain`'s own grammar rather than re-deriving
 * dependency extraction with a second, possibly-inconsistent implementation.
 * `MIN`/`MAX`/`IRR` calls are unwrapped one level (their inner expression is
 * itself a chain or nested MIN/MAX — see formulaEvaluator.ts's header
 * comment) so a dependency list is still produced for those formula shapes,
 * not just the plain +/- and * cases.
 */
function extractDependencyTokens(formula: string): FormulaToken[] {
	const trimmed = formula.trim();

	const irrMatch = trimmed.match(/^IRR\s*\(\s*(.*)\s*\)$/i);
	if (irrMatch) return extractDependencyTokens(irrMatch[1]);

	const minMaxMatch = trimmed.match(/^(?:MIN|MAX)\s*\(\s*(.*?)\s*,\s*(.*?)\s*\)$/i);
	if (minMaxMatch) return [...extractDependencyTokens(minMaxMatch[1]), ...extractDependencyTokens(minMaxMatch[2])];

	if (isProductChain(trimmed)) return parseProductChain(trimmed, formula);

	const parsed = parseFormula(formula);
	return parsed.denominator ? [...parsed.numerator, ...parsed.denominator] : parsed.numerator;
}

function toDependency(token: FormulaToken): ExplainDependency {
	return {
		code: token.code,
		statementPrefix: token.statementPrefix,
		isPrevPeriod: token.isPrevPeriod ?? false,
	};
}

/**
 * Builds the explanation for one row. Does not evaluate the formula or look
 * up any current value — this is a description of HOW the cell is computed
 * (or why it's a plain input), not a second computation of WHAT it equals
 * right now (the grid's own `evaluateRowForPeriod` already does that; this
 * function is deliberately side-effect-free and evaluation-free so it can't
 * drift from, or duplicate the cost of, the real evaluation path).
 */
export function explainValue(row: LineItemTemplateRow, statementType: string): ExplainValueResult {
	const base = { label: row.label, code: row.code, statementType };

	if (row.rowType === "SectionHeader") {
		return { ...base, kind: "SectionHeader", formula: null, dependencies: [] };
	}

	if (row.isDetailAggregated) {
		return { ...base, kind: "DetailAggregated", formula: null, dependencies: [] };
	}

	if (row.isCalculated && row.formula) {
		let dependencies: ExplainDependency[] = [];
		try {
			dependencies = extractDependencyTokens(row.formula).map(toDependency);
		} catch {
			// A malformed Formula__c string is a template-authoring error A03's
			// contract (formula-engine-contract.md §2) says should fail loudly
			// at deploy/test time, not here — this panel is read-only and must
			// never throw just because a user clicked a cell, so an unparseable
			// formula explains as "no dependencies could be determined" rather
			// than crashing the explain panel itself.
			dependencies = [];
		}
		return { ...base, kind: "CalculatedFormula", formula: row.formula, dependencies };
	}

	return { ...base, kind: "EditableLineItem", formula: null, dependencies: [] };
}
