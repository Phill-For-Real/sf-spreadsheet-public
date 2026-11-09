import { describe, expect, it } from "vitest";
import { explainValue } from "../editing/explainValue";
import {
	INCOME_STATEMENT_TEMPLATE,
	KEY_RATIOS_TEMPLATE,
	CRE_CONSTRUCTION_DRAWDOWN_TEMPLATE,
	PERSONAL_FINANCIAL_STATEMENT_TEMPLATE,
} from "../mocks/mockLineItemTemplates";
import type { LineItemTemplateRow } from "../types/financialSpread";

function findRow(template: LineItemTemplateRow[], code: string): LineItemTemplateRow {
	const row = template.find((r) => r.code === code);
	if (!row) throw new Error(`No template row for ${code}`);
	return row;
}

describe("explainValue", () => {
	it("explains a SectionHeader row with no dependencies, regardless of any formula it might carry", () => {
		const header = findRow(INCOME_STATEMENT_TEMPLATE, "IS_REVENUE_HEADER");
		const result = explainValue(header, "IncomeStatement");
		expect(result.kind).toBe("SectionHeader");
		expect(result.dependencies).toEqual([]);
		expect(result.formula).toBeNull();
	});

	it("explains a plain editable LineItem as having no dependencies", () => {
		const netRevenue = findRow(INCOME_STATEMENT_TEMPLATE, "NET_REVENUE");
		const result = explainValue(netRevenue, "IncomeStatement");
		expect(result.kind).toBe("EditableLineItem");
		expect(result.dependencies).toEqual([]);
	});

	it("extracts same-statement dependencies from a plain +/- chain formula", () => {
		// NET_INCOME's formula is PROFIT_BEFORE_TAX - INCOME_TAX as of A07's
		// FS-03 fix (separating tax from profit, not the single-subtraction
		// shape this test originally assumed) — asserted against the live
		// template, not a hardcoded formula string, so this test tracks
		// whatever A07 actually shipped rather than re-asserting stale intent.
		const netIncome = findRow(INCOME_STATEMENT_TEMPLATE, "NET_INCOME");
		const result = explainValue(netIncome, "IncomeStatement");
		expect(result.kind).toBe("CalculatedFormula");
		expect(result.formula).toBe(netIncome.formula);
		expect(result.dependencies.length).toBeGreaterThan(0);
		expect(result.dependencies.every((d) => d.statementPrefix === null)).toBe(true);
	});

	it("resolves cross-statement dependencies with their raw statement prefix, for a ratio formula with a / divider", () => {
		// DSCR's formula is IS.NET_INCOME + IS.DandA / BS.DEBT_SERVICE as of
		// A07's FS-01 fix (a real period debt-service denominator, not the
		// original BS.LT_DEBT raw balance) — same "assert against the live
		// template" approach as the test above.
		const dscr = findRow(KEY_RATIOS_TEMPLATE, "DSCR");
		const result = explainValue(dscr, "KeyRatios");
		expect(result.kind).toBe("CalculatedFormula");
		expect(result.dependencies.some((d) => d.code === "NET_INCOME" && d.statementPrefix === "IS")).toBe(true);
		expect(result.dependencies.some((d) => d.statementPrefix === "BS")).toBe(true);
	});

	it("marks a PREV_PERIOD(...)-wrapped dependency as isPrevPeriod, for a roll-forward formula", () => {
		// Uses RETAIN_HOLD, not CUMUL_DRAW, as the roll-forward example: CUMUL_DRAW's
		// own PREV_PERIOD(CUMUL_DRAW) + NET_DRAW formula was removed by the FS-16 fix
		// (see constructionDrawdown.ts) — its live template row now has formula: null,
		// since its value comes from a Construction_Draw_Item__c aggregation, not a
		// formula string at all. RETAIN_HOLD's own formula doesn't use PREV_PERIOD, so
		// this test borrows CF_CHG_AR's bare PREV_PERIOD(CODE) shape instead, built
		// in-line, to keep covering the same real engine behavior this test always
		// existed to check (a bare, unprefixed PREV_PERIOD token marks isPrevPeriod
		// correctly) without depending on a template row whose shape changed for an
		// unrelated reason.
		const rollForwardRow = {
			statementType: "CRE_Construction_Drawdown",
			code: "SYNTHETIC_ROLL_FORWARD",
			label: "Synthetic Roll-Forward (test fixture)",
			sortOrder: 0,
			indentLevel: 0,
			rowType: "Total" as const,
			isCalculated: true,
			isEditable: false,
			formula: "PREV_PERIOD(SYNTHETIC_ROLL_FORWARD) + NET_DRAW",
		};
		const result = explainValue(rollForwardRow, "CRE_Construction_Drawdown");
		expect(result.dependencies.some((d) => d.code === "SYNTHETIC_ROLL_FORWARD" && d.isPrevPeriod === true)).toBe(true);
		expect(result.dependencies.some((d) => d.code === "NET_DRAW" && d.isPrevPeriod === false)).toBe(true);
	});

	it("marks CUMUL_DRAW itself as DetailAggregated-shaped (no formula, no dependencies) now that FS-16's fix removed its formula string — the live template row, not a synthetic fixture", () => {
		const cumulDraw = findRow(CRE_CONSTRUCTION_DRAWDOWN_TEMPLATE, "CUMUL_DRAW");
		expect(cumulDraw.formula).toBeNull();
		const result = explainValue(cumulDraw, "CRE_Construction_Drawdown");
		// isDetailAggregated is deliberately NOT set on this row (see
		// mockLineItemTemplates.ts's comment on CUMUL_DRAW — that flag means
		// something specific, Financial_Detail_Item__c aggregation, which this
		// isn't), so explainValue falls through to its EditableLineItem branch —
		// an accurate, if not yet fully descriptive, kind for "no formula, no
		// current wiring" until a dedicated kind/UI treatment is built for this
		// new aggregation source.
		expect(result.kind).toBe("EditableLineItem");
		expect(result.dependencies).toEqual([]);
	});

	it("marks a detail-aggregated row as its own kind with no dependency tokens (it sums child records, not a formula)", () => {
		const realEstate = findRow(PERSONAL_FINANCIAL_STATEMENT_TEMPLATE, "PFS_REAL_ESTATE");
		expect(realEstate.isDetailAggregated).toBe(true);
		const result = explainValue(realEstate, "PersonalFinancialStatement");
		expect(result.kind).toBe("DetailAggregated");
		expect(result.dependencies).toEqual([]);
	});

	it("never throws on a malformed formula — reports zero dependencies rather than crashing the panel", () => {
		const malformed: LineItemTemplateRow = {
			statementType: "IncomeStatement",
			code: "BROKEN",
			label: "Broken Row",
			sortOrder: 999,
			indentLevel: 0,
			rowType: "Subtotal",
			isCalculated: true,
			isEditable: false,
			formula: "A * B + C", // mixed */+ — rejected by the real grammar
		};
		expect(() => explainValue(malformed, "IncomeStatement")).not.toThrow();
		const result = explainValue(malformed, "IncomeStatement");
		expect(result.kind).toBe("CalculatedFormula");
		expect(result.dependencies).toEqual([]);
	});

	it("does not fabricate valueStatus, formulaVersion, or evidence when the caller supplies none", () => {
		const netIncome = findRow(INCOME_STATEMENT_TEMPLATE, "NET_INCOME");
		const result = explainValue(netIncome, "IncomeStatement");
		expect(result.valueStatus).toBeUndefined();
		expect(result.formulaVersion).toBeUndefined();
		expect(result.evidence).toBeUndefined();
	});
});
