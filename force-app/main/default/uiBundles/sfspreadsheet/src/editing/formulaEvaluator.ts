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
 *   - A code may also be prefixed with `PREV_PERIOD()` to reference a line
 *     item from the prior period (e.g. `PREV_PERIOD(CUMUL_DRAW) + NET_DRAW`).
 *     `PREV_PERIOD()` can wrap a cross-statement `PREFIX.CODE` token too
 *     (e.g. `PREV_PERIOD(BS.AR) - BS.AR`, a Cash Flow Statement's working-
 *     capital delta) — the statement prefix travels with the code into
 *     `resolvePrevPeriod(code, statementPrefix)`, which must resolve it
 *     against the SAME other statement `resolveCrossStatement` would, just
 *     for the prior period, not blindly search "this statement"'s own rows
 *     for a code it was never going to find there.
 *   - At most one top-level `/`, splitting the whole formula into a
 *     numerator chain and a denominator chain (each itself a +/- chain of
 *     optionally-prefixed codes) — e.g. `BS.TOTAL_LIABILITIES / BS.EQUITY`
 *     or `IS.NET_INCOME + IS.DandA / BS.LT_DEBT` (numerator
 *     `IS.NET_INCOME + IS.DandA`, denominator `BS.LT_DEBT`). This is enough
 *     to express a ratio (DSCR, Current Ratio, Debt-to-Equity, ...) without
 *     a full expression grammar — nested/chained division and parentheses
 *     (outside PREV_PERIOD()/MIN()/MAX()) remain unsupported and throw, by
 *     design.
 *   - A `*` chain ("CODE1 * CODE2 [* CODE3 ...]", each code optionally
 *     "PREFIX.CODE" or "PREV_PERIOD(CODE)") for a product, e.g.
 *     `AR_ELIG * AR_ADV_RATE` or `EXIT_EBITDA * EXIT_MULTIPLE`. A `*` chain
 *     never mixes with `+`/`-` in the same formula — every real usage in
 *     this codebase is a plain product with no addition/subtraction
 *     alongside it — so a formula is either a +/- chain (optionally with
 *     one top-level `/`) OR a `*` chain, never both. This keeps the grammar
 *     unambiguous without needing real operator precedence.
 *   - Support for MIN(expr1, expr2) and MAX(expr1, expr2) functions,
 *     where expr1 and expr2 are themselves chains or MIN/MAX expressions.
 *   - Support for IRR(expr), a closed-form annualized return:
 *     `expr^(1/N) - 1`, where N is the holding period in years (supplied by
 *     the caller via `resolveHoldingPeriodYears`, since it comes from period
 *     dates, not from any line item code) and `expr` is normally a MOIC-style
 *     multiple (e.g. `IRR(MOIC)`). Unlike MIN/MAX, IRR takes exactly one
 *     argument and, like a `*` chain, only ever appears as the whole formula.
 *
 * Pure function: no AG Grid, no Salesforce, no store access. The caller
 * supplies a lookup of code -> current value for "this statement" plus,
 * when the formula references another statement, a `resolveCrossStatement`
 * callback (statement prefix, code) -> value, so the caller controls how a
 * cross-statement reference is actually resolved (including recursing into
 * that other statement's own calculated rows) without this module knowing
 * anything about statements, templates, or the draft store.
 */

export type FormulaToken = { code: string; sign: 1 | -1; statementPrefix: string | null; isPrevPeriod?: boolean };

export interface ParsedFormula {
	numerator: FormulaToken[];
	/** null when the formula has no `/` — the whole formula is just the numerator chain. */
	denominator: FormulaToken[] | null;
}

const PLAIN_CODE_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
// Must allow underscores — financialGridColumnBuilder.tsx's STATEMENT_PREFIXES
// includes multi-word aliases like "LBO_DS"/"LBO_RW" (e.g. a formula
// referencing "LBO_DS.TOTAL_DEBT_ENDING"), not just single-word ones.
const PREFIX_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;

/** Splits one bare token ("CODE", "PREFIX.CODE", or "PREV_PERIOD(CODE)") into its components, validating all segments. */
function parseCodeToken(token: string, originalFormula: string): { statementPrefix: string | null; code: string; isPrevPeriod: boolean } {
	let isPrevPeriod = false;
	let workingToken = token;

	// Check for PREV_PERIOD() wrapper
	if (workingToken.startsWith("PREV_PERIOD(") && workingToken.endsWith(")")) {
		isPrevPeriod = true;
		workingToken = workingToken.slice(12, -1); // Remove "PREV_PERIOD(" and ")"
	}

	const dotIndex = workingToken.indexOf(".");
	if (dotIndex === -1) {
		if (!PLAIN_CODE_PATTERN.test(workingToken)) {
			throw new Error(`Formula "${originalFormula}" contains an invalid token "${token}".`);
		}
		return { statementPrefix: null, code: workingToken, isPrevPeriod };
	}

	const prefix = workingToken.slice(0, dotIndex);
	const code = workingToken.slice(dotIndex + 1);
	if (code.includes(".") || !PREFIX_PATTERN.test(prefix) || !PLAIN_CODE_PATTERN.test(code)) {
		throw new Error(`Formula "${originalFormula}" contains an invalid token "${token}".`);
	}
	return { statementPrefix: prefix, code, isPrevPeriod };
}

/** Parses one +/- chain ("CODE1 + CODE2 - CODE3", each code optionally "PREFIX.CODE" or "PREV_PERIOD(CODE)") into signed tokens. */
function parseChain(chainText: string, originalFormula: string): FormulaToken[] {
	const trimmed = chainText.trim();
	if (trimmed === "") {
		throw new Error(`Formula "${originalFormula}" contains no line item codes.`);
	}

	// More sophisticated split that respects PREV_PERIOD() boundaries
	const parts: string[] = [];
	let current = "";
	let parenDepth = 0;

	for (let i = 0; i < trimmed.length; i++) {
		const char = trimmed[i];

		if (char === "(") {
			parenDepth++;
			current += char;
		} else if (char === ")") {
			parenDepth--;
			current += char;
		} else if ((char === "+" || char === "-") && parenDepth === 0) {
			if (current.trim()) parts.push(current.trim());
			parts.push(char);
			current = "";
		} else {
			current += char;
		}
	}
	if (current.trim()) parts.push(current.trim());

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
		const { statementPrefix, code, isPrevPeriod } = parseCodeToken(part, originalFormula);
		const token: FormulaToken = { code, sign: pendingSign, statementPrefix };
		if (isPrevPeriod) token.isPrevPeriod = true;
		tokens.push(token);
		pendingSign = 1;
	}

	if (tokens.length === 0) {
		throw new Error(`Formula "${originalFormula}" contains no line item codes.`);
	}

	return tokens;
}

/** True when `chainText` is a pure `A * B [* C ...]` product with no `+`/`-` at the top level (PREV_PERIOD()'s own parens don't count). */
function isProductChain(chainText: string): boolean {
	const trimmed = chainText.trim();
	if (!trimmed.includes("*")) return false;

	let parenDepth = 0;
	for (const char of trimmed) {
		if (char === "(") parenDepth++;
		else if (char === ")") parenDepth--;
		else if ((char === "+" || char === "-") && parenDepth === 0) return false;
	}
	return true;
}

/** Parses one `*` chain ("CODE1 * CODE2 * CODE3", each code optionally "PREFIX.CODE" or "PREV_PERIOD(CODE)") into unsigned tokens — a `*` chain has no notion of sign, every term simply multiplies. Paren-aware the same way parseChain is, so a PREV_PERIOD(...)'s own parens never get mistaken for a split point. */
function parseProductChain(chainText: string, originalFormula: string): FormulaToken[] {
	const trimmed = chainText.trim();
	if (trimmed === "") {
		throw new Error(`Formula "${originalFormula}" contains no line item codes.`);
	}

	const parts: string[] = [];
	let current = "";
	let parenDepth = 0;
	for (const char of trimmed) {
		if (char === "(") {
			parenDepth++;
			current += char;
		} else if (char === ")") {
			parenDepth--;
			current += char;
		} else if (char === "*" && parenDepth === 0) {
			parts.push(current.trim());
			current = "";
		} else {
			current += char;
		}
	}
	parts.push(current.trim());

	if (parts.some((p) => p === "")) {
		throw new Error(`Formula "${originalFormula}" contains no line item codes.`);
	}

	return parts.map((part) => {
		const { statementPrefix, code, isPrevPeriod } = parseCodeToken(part, originalFormula);
		const token: FormulaToken = { code, sign: 1, statementPrefix };
		if (isPrevPeriod) token.isPrevPeriod = true;
		return token;
	});
}

/** Evaluates a parsed `*` chain's tokens as a product (mirrors sumChain's resolution rules, but multiplies instead of summing — a missing/unresolvable code is still treated as 0, matching sumChain, so a product mid-entry renders 0 rather than NaN). */
function productChain(
	tokens: FormulaToken[],
	valuesByCode: Map<string, number | null>,
	resolveCrossStatement?: (statementPrefix: string, code: string) => number | null,
	resolvePrevPeriod?: (code: string, statementPrefix: string | null) => number | null,
): number {
	return tokens.reduce((product, token) => {
		let value: number | null;
		if (token.isPrevPeriod) {
			value = resolvePrevPeriod?.(token.code, token.statementPrefix) ?? null;
		} else if (token.statementPrefix) {
			value = resolveCrossStatement?.(token.statementPrefix, token.code) ?? null;
		} else {
			value = valuesByCode.get(token.code) ?? null;
		}
		return product * (value ?? 0);
	}, 1);
}

/**
 * Parses a Formula__c string into a numerator chain and an optional
 * denominator chain. Throws on anything outside the supported grammar
 * (unsupported parentheses, `*`, more than one `/`, a malformed statement prefix)
 * so a malformed Formula__c value fails loudly at the point it's used, rather
 * than silently miscalculating.
 */
export function parseFormula(formula: string): ParsedFormula {
	const trimmed = formula.trim();
	if (trimmed === "") {
		throw new Error("Formula is empty.");
	}

	// An IRR(...)/MIN(...)/MAX(...) call or a pure `*` product chain is
	// parsed separately (see evaluateFormula/evaluateExpression) —
	// parseFormula's own +/- chain grammar never sees any of these, since
	// none ever mixes inline with +/- terms (see this file's header comment).
	if (/^IRR\s*\(/i.test(trimmed)) {
		throw new Error(
			`Formula "${formula}" is an IRR() call — call evaluateFormula directly rather than parseFormula for this formula shape.`,
		);
	}
	if (/^(MIN|MAX)\s*\(/i.test(trimmed)) {
		throw new Error(
			`Formula "${formula}" is a MIN()/MAX() call — call evaluateFormula directly rather than parseFormula for this formula shape.`,
		);
	}
	if (isProductChain(trimmed)) {
		throw new Error(
			`Formula "${formula}" is a "*" product chain — call evaluateFormula directly rather than parseFormula for this formula shape.`,
		);
	}

	// Allow parentheses only within PREV_PERIOD() syntax
	if (/[()]/g.test(trimmed)) {
		// Validate that parentheses are only used for PREV_PERIOD
		const prevPeriodMatches = trimmed.match(/PREV_PERIOD\([A-Za-z_][A-Za-z0-9_.]*\)/g) || [];
		let temp = trimmed;
		for (const match of prevPeriodMatches) {
			temp = temp.replace(match, "");
		}
		if (/[()*]/.test(temp) || /[*]/.test(trimmed)) {
			throw new Error(
				`Formula "${formula}" uses unsupported syntax — only +, -, PREV_PERIOD(...), a single /, MIN(), MAX(), and (optionally statement-prefixed) line item codes are allowed.`,
			);
		}
	} else if (/[*]/.test(trimmed)) {
		throw new Error(
			`Formula "${formula}" uses unsupported syntax — only +, -, PREV_PERIOD(...), a single /, MIN(), MAX(), and (optionally statement-prefixed) line item codes are allowed.`,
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
	resolvePrevPeriod?: (code: string, statementPrefix: string | null) => number | null,
): number {
	return tokens.reduce((sum, token) => {
		let value: number | null;
		if (token.isPrevPeriod) {
			value = resolvePrevPeriod?.(token.code, token.statementPrefix) ?? null;
		} else if (token.statementPrefix) {
			value = resolveCrossStatement?.(token.statementPrefix, token.code) ?? null;
		} else {
			value = valuesByCode.get(token.code) ?? null;
		}
		return sum + token.sign * (value ?? 0);
	}, 0);
}

/**
 * Recursively evaluates an expression that may contain MIN/MAX functions
 * or simple +/- chains.
 */
function evaluateExpression(
	expr: string,
	valuesByCode: Map<string, number | null>,
	resolveCrossStatement?: (statementPrefix: string, code: string) => number | null,
	resolvePrevPeriod?: (code: string, statementPrefix: string | null) => number | null,
): number {
	const trimmed = expr.trim();

	// Try to match MIN(arg1, arg2)
	const minMatch = trimmed.match(/^MIN\s*\(\s*(.*?)\s*,\s*(.*?)\s*\)$/i);
	if (minMatch) {
		const val1 = evaluateExpression(minMatch[1], valuesByCode, resolveCrossStatement, resolvePrevPeriod);
		const val2 = evaluateExpression(minMatch[2], valuesByCode, resolveCrossStatement, resolvePrevPeriod);
		return Math.min(val1, val2);
	}

	// Try to match MAX(arg1, arg2)
	const maxMatch = trimmed.match(/^MAX\s*\(\s*(.*?)\s*,\s*(.*?)\s*\)$/i);
	if (maxMatch) {
		const val1 = evaluateExpression(maxMatch[1], valuesByCode, resolveCrossStatement, resolvePrevPeriod);
		const val2 = evaluateExpression(maxMatch[2], valuesByCode, resolveCrossStatement, resolvePrevPeriod);
		return Math.max(val1, val2);
	}

	// A pure "*" product chain (e.g. MIN(INV_ELIG * INV_ADV_RATE, INV_CAP)'s
	// first argument) — checked before the +/- chain fallback since a
	// product chain contains no +/- for parseChain to split on correctly.
	if (isProductChain(trimmed)) {
		const tokens = parseProductChain(trimmed, expr);
		return productChain(tokens, valuesByCode, resolveCrossStatement, resolvePrevPeriod);
	}

	// Otherwise, treat as a simple +/- chain
	const tokens = parseChain(trimmed, expr);
	return sumChain(tokens, valuesByCode, resolveCrossStatement, resolvePrevPeriod);
}

/**
 * Evaluates a formula against a map of code -> current numeric value for
 * "this statement" (`valuesByCode`) and, when the formula references
 * another statement via a `PREFIX.` token, a `resolveCrossStatement`
 * callback. When the formula references a prior period via `PREV_PERIOD(CODE)`,
 * a `resolvePrevPeriod` callback is used. A referenced code with no value (not
 * yet entered, or genuinely missing — e.g. an unrecognized prefix, or a
 * statement that isn't loaded for this subject) is treated as 0, so a
 * calculated row always renders a number rather than blank/NaN while a user is
 * mid-entry — matching ordinary spreadsheet behavior.
 *
 * A formula with a `/` divides the numerator expression's value by the
 * denominator expression's value. A zero denominator returns `null` rather than
 * NaN/Infinity — safe division is a hard requirement for ratio rows (DSCR,
 * Current Ratio, Debt-to-Equity, ...), which can easily see a zero
 * denominator (e.g. no debt, no liabilities yet) during normal data entry.
 *
 * `resolveHoldingPeriodYears`, when supplied, gives `IRR(expr)` the number
 * of years (N) to annualize over — see this file's header comment. Omitted
 * for every formula that doesn't use IRR(), same as the other optional
 * resolver callbacks.
 */
export function evaluateFormula(
	formula: string,
	valuesByCode: Map<string, number | null>,
	resolveCrossStatement?: (statementPrefix: string, code: string) => number | null,
	resolvePrevPeriod?: (code: string, statementPrefix: string | null) => number | null,
	resolveHoldingPeriodYears?: () => number | null,
): number | null {
	const trimmed = formula.trim();
	if (trimmed === "") {
		throw new Error("Formula is empty.");
	}

	// IRR(expr) only ever appears as the WHOLE formula (see header comment)
	// — resolved before anything else since it needs the holding-period
	// callback and returns null outright when N can't be determined, rather
	// than falling into any of the chain-based paths below.
	const irrMatch = trimmed.match(/^IRR\s*\(\s*(.*)\s*\)$/i);
	if (irrMatch) {
		const years = resolveHoldingPeriodYears?.() ?? null;
		if (years === null || years <= 0) return null;
		const multiple = evaluateExpression(irrMatch[1], valuesByCode, resolveCrossStatement, resolvePrevPeriod);
		if (multiple < 0) return null;
		return Math.pow(multiple, 1 / years) - 1;
	}

	// A MIN()/MAX() call only ever appears as the WHOLE formula, never mixed
	// inline with a +/- chain or an outer "/" (see this file's header
	// comment and every Financial_Line_Item__mdt formula that uses one) —
	// so it's handled as its own top-level case, short-circuiting the
	// token-based parseFormula/sumChain path below (which rejects MIN/MAX).
	if (/^(MIN|MAX)\s*\(/i.test(trimmed)) {
		return evaluateExpression(trimmed, valuesByCode, resolveCrossStatement, resolvePrevPeriod);
	}

	// A pure "*" product chain (e.g. "AR_ELIG * AR_ADV_RATE") is likewise
	// its own top-level case — see this file's header comment for why a
	// formula is either a +/- chain (optionally with one "/") or a "*"
	// chain, never both.
	if (isProductChain(trimmed)) {
		const tokens = parseProductChain(trimmed, formula);
		return productChain(tokens, valuesByCode, resolveCrossStatement, resolvePrevPeriod);
	}

	const parsed = parseFormula(formula);
	const numerator = sumChain(parsed.numerator, valuesByCode, resolveCrossStatement, resolvePrevPeriod);

	if (parsed.denominator === null) {
		return numerator;
	}

	const denominator = sumChain(parsed.denominator, valuesByCode, resolveCrossStatement, resolvePrevPeriod);
	if (denominator === 0) {
		return null;
	}

	return numerator / denominator;
}
