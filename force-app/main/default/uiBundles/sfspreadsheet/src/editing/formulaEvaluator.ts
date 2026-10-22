/**
 * Evaluates a Financial_Line_Item__mdt `Formula__c` string against a
 * period's current values, for live-rendering Subtotal/Total rows as a
 * user edits a cell. Deliberately minimal grammar, matching the schema
 * comment on Formula__c:
 *
 *   - A sequence of line-item codes joined by `+` or `-`, left-to-right.
 *   - A code may be prefixed with a short statement alias and a dot (e.g.
 *     `BS.TOTAL_LIABILITIES`, `IS.NET_INCOME`) to reference a line item in
 *     ANOTHER statement template for the same period, rather than a sibling
 *     row in the statement the formula itself belongs to. An unprefixed
 *     code always means "this statement." See STATEMENT_PREFIXES in
 *     financialGridColumnBuilder.ts for the alias -> Statement_Type__c
 *     mapping and how cross-statement references are actually resolved.
 *   - At most one top-level `/`, splitting the whole formula into a
 *     numerator chain and a denominator chain (each itself a +/- chain of
 *     optionally-prefixed codes) — e.g. `BS.TOTAL_LIABILITIES / BS.EQUITY`
 *     or `IS.NET_INCOME + IS.DandA / BS.LT_DEBT` (numerator
 *     `IS.NET_INCOME + IS.DandA`, denominator `BS.LT_DEBT`). This is enough
 *     to express a ratio (DSCR, Current Ratio, Debt-to-Equity, ...) without
 *     a full expression grammar — nested/chained division, parentheses, and
 *     `*` remain unsupported and throw, by design.
 *
 * Pure function: no AG Grid, no Salesforce, no store access. The caller
 * supplies a lookup of code -> current value for "this statement" plus,
 * when the formula references another statement, a `resolveCrossStatement`
 * callback (statement prefix, code) -> value, so the caller controls how a
 * cross-statement reference is actually resolved (including recursing into
 * that other statement's own calculated rows) without this module knowing
 * anything about statements, templates, or the draft store.
 */

export type FormulaToken = { code: string; sign: 1 | -1; statementPrefix: string | null };

export interface ParsedFormula {
	numerator: FormulaToken[];
	/** null when the formula has no `/` — the whole formula is just the numerator chain. */
	denominator: FormulaToken[] | null;
}

const PLAIN_CODE_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const PREFIX_PATTERN = /^[A-Za-z][A-Za-z0-9]*$/;

/** Splits one bare token ("CODE" or "PREFIX.CODE") into its statement prefix (if any) and code, validating both segments. */
function parseCodeToken(token: string, originalFormula: string): { statementPrefix: string | null; code: string } {
	const dotIndex = token.indexOf(".");
	if (dotIndex === -1) {
		if (!PLAIN_CODE_PATTERN.test(token)) {
			throw new Error(`Formula "${originalFormula}" contains an invalid token "${token}".`);
		}
		return { statementPrefix: null, code: token };
	}

	const prefix = token.slice(0, dotIndex);
	const code = token.slice(dotIndex + 1);
	if (code.includes(".") || !PREFIX_PATTERN.test(prefix) || !PLAIN_CODE_PATTERN.test(code)) {
		throw new Error(`Formula "${originalFormula}" contains an invalid token "${token}".`);
	}
	return { statementPrefix: prefix, code };
}

/** Parses one +/- chain ("CODE1 + CODE2 - CODE3", each code optionally "PREFIX.CODE") into signed tokens. */
function parseChain(chainText: string, originalFormula: string): FormulaToken[] {
	const trimmed = chainText.trim();
	if (trimmed === "") {
		throw new Error(`Formula "${originalFormula}" contains no line item codes.`);
	}

	const parts = trimmed.split(/\s*([+-])\s*/).filter((p) => p !== "");
	const tokens: FormulaToken[] = [];
	let pendingSign: 1 | -1 = 1;

	for (const part of parts) {
		if (part === "+") {
			pendingSign = 1;
			continue;
		}
		if (part === "-") {
			pendingSign = -1;
			continue;
		}
		const { statementPrefix, code } = parseCodeToken(part, originalFormula);
		tokens.push({ code, sign: pendingSign, statementPrefix });
		pendingSign = 1;
	}

	if (tokens.length === 0) {
		throw new Error(`Formula "${originalFormula}" contains no line item codes.`);
	}

	return tokens;
}

/**
 * Parses a Formula__c string into a numerator chain and an optional
 * denominator chain. Throws on anything outside the supported grammar
 * (parentheses, `*`, more than one `/`, a malformed statement prefix) so a
 * malformed Formula__c value fails loudly at the point it's used, rather
 * than silently miscalculating.
 */
export function parseFormula(formula: string): ParsedFormula {
	const trimmed = formula.trim();
	if (trimmed === "") {
		throw new Error("Formula is empty.");
	}
	if (/[()*]/.test(trimmed)) {
		throw new Error(
			`Formula "${formula}" uses unsupported syntax — only +, -, a single /, and (optionally statement-prefixed) line item codes are allowed.`,
		);
	}

	const slashSegments = trimmed.split("/");
	if (slashSegments.length > 2) {
		throw new Error(`Formula "${formula}" uses unsupported syntax — at most one "/" (numerator / denominator) is allowed.`);
	}

	const numerator = parseChain(slashSegments[0], formula);
	const denominator = slashSegments.length === 2 ? parseChain(slashSegments[1], formula) : null;

	return { numerator, denominator };
}

function sumChain(
	tokens: FormulaToken[],
	valuesByCode: Map<string, number | null>,
	resolveCrossStatement?: (statementPrefix: string, code: string) => number | null,
): number {
	return tokens.reduce((sum, token) => {
		const value = token.statementPrefix ? resolveCrossStatement?.(token.statementPrefix, token.code) ?? null : valuesByCode.get(token.code) ?? null;
		return sum + token.sign * (value ?? 0);
	}, 0);
}

/**
 * Evaluates a formula against a map of code -> current numeric value for
 * "this statement" (`valuesByCode`) and, when the formula references
 * another statement via a `PREFIX.` token, a `resolveCrossStatement`
 * callback. A referenced code with no value (not yet entered, or
 * genuinely missing — e.g. an unrecognized prefix, or a statement that
 * isn't loaded for this subject) is treated as 0, so a calculated row
 * always renders a number rather than blank/NaN while a user is
 * mid-entry — matching ordinary spreadsheet behavior.
 *
 * A formula with a `/` divides the numerator chain's sum by the
 * denominator chain's sum. A zero denominator returns `null` rather than
 * NaN/Infinity — safe division is a hard requirement for ratio rows (DSCR,
 * Current Ratio, Debt-to-Equity, ...), which can easily see a zero
 * denominator (e.g. no debt, no liabilities yet) during normal data entry.
 */
export function evaluateFormula(
	formula: string,
	valuesByCode: Map<string, number | null>,
	resolveCrossStatement?: (statementPrefix: string, code: string) => number | null,
): number | null {
	const parsed = parseFormula(formula);
	const numerator = sumChain(parsed.numerator, valuesByCode, resolveCrossStatement);

	if (parsed.denominator === null) {
		return numerator;
	}

	const denominator = sumChain(parsed.denominator, valuesByCode, resolveCrossStatement);
	if (denominator === 0) {
		return null;
	}

	return numerator / denominator;
}
