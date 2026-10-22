/**
 * Evaluates a Financial_Line_Item__mdt `Formula__c` string against a
 * period's current values, for live-rendering Subtotal/Total rows as a
 * user edits a cell. Deliberately minimal grammar, matching the schema
 * comment on Formula__c: a sequence of line-item codes joined by `+` or
 * `-`, left-to-right, no parentheses, no multiplication/division. A fuller
 * expression language is an explicit non-goal — this is enough for
 * Gross Profit, Total Assets, Net Income, etc.
 *
 * Pure function: no AG Grid, no Salesforce, no store access. The caller
 * supplies a lookup of code -> current value (draft-or-baseline, however
 * the caller wants to resolve that).
 */

export type FormulaToken = { code: string; sign: 1 | -1 };

/**
 * Parses "CODE1 + CODE2 - CODE3" into [{code: "CODE1", sign: 1}, {code: "CODE2", sign: 1}, {code: "CODE3", sign: -1}].
 * Throws on anything outside the supported grammar (parentheses, `*`, `/`, etc.) so a malformed
 * Formula__c value fails loudly at the point it's used, rather than silently miscalculating.
 */
export function parseFormula(formula: string): FormulaToken[] {
	const trimmed = formula.trim();
	if (trimmed === "") {
		throw new Error("Formula is empty.");
	}
	if (/[()*/]/.test(trimmed)) {
		throw new Error(`Formula "${formula}" uses unsupported syntax — only +, -, and line item codes are allowed.`);
	}

	// Split on + / - while keeping the operator, then pair each code with its sign.
	// A leading code with no operator is treated as "+".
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
		if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(part)) {
			throw new Error(`Formula "${formula}" contains an invalid token "${part}".`);
		}
		tokens.push({ code: part, sign: pendingSign });
		pendingSign = 1;
	}

	if (tokens.length === 0) {
		throw new Error(`Formula "${formula}" contains no line item codes.`);
	}

	return tokens;
}

/**
 * Evaluates a formula against a map of code -> current numeric value. A
 * referenced code with no value (not yet entered) is treated as 0, so a
 * subtotal always renders a number rather than blank/NaN while a user is
 * mid-entry — matching ordinary spreadsheet behavior.
 */
export function evaluateFormula(formula: string, valuesByCode: Map<string, number | null>): number {
	const tokens = parseFormula(formula);
	return tokens.reduce((sum, token) => {
		const value = valuesByCode.get(token.code) ?? 0;
		return sum + token.sign * (value ?? 0);
	}, 0);
}
