import { describe, expect, it } from "vitest";
import { buildSectionAncestorMap, computeVisibleRows, isCollapsibleRow } from "../components/FinancialStatementGrid/lineItemHierarchy";
import { BALANCE_SHEET_TEMPLATE, INCOME_STATEMENT_TEMPLATE, PERSONAL_FINANCIAL_STATEMENT_TEMPLATE } from "../mocks/mockLineItemTemplates";
import type { LineItemTemplateRow } from "../types/financialSpread";

function sorted(rows: LineItemTemplateRow[]): LineItemTemplateRow[] {
	return [...rows].sort((a, b) => a.sortOrder - b.sortOrder);
}

describe("lineItemHierarchy: isCollapsibleRow", () => {
	it("is true only for SectionHeader rows", () => {
		expect(isCollapsibleRow({ ...INCOME_STATEMENT_TEMPLATE[0] })).toBe(true); // IS_REVENUE_HEADER
		expect(isCollapsibleRow(INCOME_STATEMENT_TEMPLATE.find((r) => r.code === "NET_REVENUE")!)).toBe(false);
		expect(isCollapsibleRow(INCOME_STATEMENT_TEMPLATE.find((r) => r.code === "GROSS_PROFIT")!)).toBe(false);
	});
});

describe("lineItemHierarchy: buildSectionAncestorMap", () => {
	it("maps every LineItem under a single-level SectionHeader to that header (Income Statement: Revenue section)", () => {
		const map = buildSectionAncestorMap(sorted(INCOME_STATEMENT_TEMPLATE));

		// Revenue section: header at indent 0, NET_REVENUE/COGS at indent 1.
		expect(map.get("IS_REVENUE_HEADER")).toBeNull();
		expect(map.get("NET_REVENUE")).toBe("IS_REVENUE_HEADER");
		expect(map.get("COGS")).toBe("IS_REVENUE_HEADER");
	});

	it("keys a Subtotal/Total row to the section it closes even though it sits back at indent 0", () => {
		const map = buildSectionAncestorMap(sorted(INCOME_STATEMENT_TEMPLATE));

		// GROSS_PROFIT (Subtotal, indent 0) closes the Revenue section.
		expect(map.get("GROSS_PROFIT")).toBe("IS_REVENUE_HEADER");
	});

	it("does not leak a LineItem after a Subtotal has closed its section into the next section", () => {
		const map = buildSectionAncestorMap(sorted(INCOME_STATEMENT_TEMPLATE));

		// OPEX/DandA come after GROSS_PROFIT closed the Revenue section, and
		// there's no new SectionHeader before them in this template — so they
		// have no ancestor section at all (top-level, indent 1, but orphaned).
		expect(map.get("OPEX")).toBeNull();
		expect(map.get("DandA")).toBeNull();
		// NET_INCOME (Total, indent 0) likewise has no open section to close.
		expect(map.get("NET_INCOME")).toBeNull();
	});

	it("handles two sibling sections (Balance Sheet: Assets, then Liabilities) without cross-contamination", () => {
		const map = buildSectionAncestorMap(sorted(BALANCE_SHEET_TEMPLATE));

		expect(map.get("BS_ASSETS_HEADER")).toBeNull();
		expect(map.get("CASH")).toBe("BS_ASSETS_HEADER");
		expect(map.get("AR")).toBe("BS_ASSETS_HEADER");
		expect(map.get("INVENTORY")).toBe("BS_ASSETS_HEADER");
		expect(map.get("FIXED_ASSETS")).toBe("BS_ASSETS_HEADER");
		expect(map.get("TOTAL_ASSETS")).toBe("BS_ASSETS_HEADER");

		expect(map.get("BS_LIABILITIES_HEADER")).toBeNull();
		expect(map.get("AP")).toBe("BS_LIABILITIES_HEADER");
		expect(map.get("LT_DEBT")).toBe("BS_LIABILITIES_HEADER");
		expect(map.get("TOTAL_LIABILITIES")).toBe("BS_LIABILITIES_HEADER");

		// EQUITY and the final Total Liabilities and Equity row come after the
		// Liabilities section closed, with no new header — orphaned, like OPEX above.
		expect(map.get("EQUITY")).toBeNull();
		expect(map.get("TOTAL_LIAB_EQUITY")).toBeNull();
	});

	it("handles the Personal Financial Statement template's Assets/Liabilities sections the same way", () => {
		const map = buildSectionAncestorMap(sorted(PERSONAL_FINANCIAL_STATEMENT_TEMPLATE));

		expect(map.get("PFS_CASH")).toBe("PFS_ASSETS_HEADER");
		expect(map.get("PFS_REAL_ESTATE")).toBe("PFS_ASSETS_HEADER");
		expect(map.get("PFS_INVESTMENTS")).toBe("PFS_ASSETS_HEADER");
		expect(map.get("PFS_TOTAL_ASSETS")).toBe("PFS_ASSETS_HEADER");

		expect(map.get("PFS_MORTGAGES")).toBe("PFS_LIABILITIES_HEADER");
		expect(map.get("PFS_OTHER_LIAB")).toBe("PFS_LIABILITIES_HEADER");
		expect(map.get("PFS_TOTAL_LIAB")).toBe("PFS_LIABILITIES_HEADER");

		// PFS_NET_WORTH (Total, indent 0) comes after the Liabilities section closed.
		expect(map.get("PFS_NET_WORTH")).toBeNull();
	});

	it("nests a deeper-indented LineItem under the nearest enclosing header when indent levels skip (e.g. indent 2 under an indent-0 header with no indent-1 header in between)", () => {
		const rows: LineItemTemplateRow[] = [
			{ statementType: "Test", code: "HDR", label: "Section", sortOrder: 10, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
			{ statementType: "Test", code: "DEEP_ITEM", label: "Deep Item", sortOrder: 20, indentLevel: 2, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
			{ statementType: "Test", code: "SUB", label: "Subtotal", sortOrder: 30, indentLevel: 0, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "DEEP_ITEM" },
		];
		const map = buildSectionAncestorMap(sorted(rows));
		expect(map.get("DEEP_ITEM")).toBe("HDR");
		expect(map.get("SUB")).toBe("HDR");
	});

	it("supports a nested SectionHeader inside another SectionHeader (sub-section)", () => {
		const rows: LineItemTemplateRow[] = [
			{ statementType: "Test", code: "PARENT_HDR", label: "Operating Expenses", sortOrder: 10, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
			{ statementType: "Test", code: "CHILD_HDR", label: "Payroll", sortOrder: 20, indentLevel: 1, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
			{ statementType: "Test", code: "SALARIES", label: "Salaries", sortOrder: 30, indentLevel: 2, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
			{ statementType: "Test", code: "BENEFITS", label: "Benefits", sortOrder: 40, indentLevel: 2, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
			{ statementType: "Test", code: "RENT", label: "Rent", sortOrder: 50, indentLevel: 1, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
		];
		const map = buildSectionAncestorMap(sorted(rows));

		expect(map.get("PARENT_HDR")).toBeNull();
		expect(map.get("CHILD_HDR")).toBe("PARENT_HDR");
		expect(map.get("SALARIES")).toBe("CHILD_HDR");
		expect(map.get("BENEFITS")).toBe("CHILD_HDR");
		// RENT comes after the Payroll sub-section's last row, at indent 1
		// (same level as CHILD_HDR), so it's a sibling of CHILD_HDR under PARENT_HDR.
		expect(map.get("RENT")).toBe("PARENT_HDR");
	});
});

describe("lineItemHierarchy: computeVisibleRows", () => {
	it("returns every row unchanged when nothing is collapsed", () => {
		const rows = sorted(INCOME_STATEMENT_TEMPLATE);
		const visible = computeVisibleRows(rows, new Set());
		expect(visible).toEqual(rows);
	});

	it("hides a collapsed section's LineItem rows but keeps its Subtotal visible", () => {
		const rows = sorted(INCOME_STATEMENT_TEMPLATE);
		const visible = computeVisibleRows(rows, new Set(["IS_REVENUE_HEADER"]));
		const visibleCodes = visible.map((r) => r.code);

		// Header stays visible (so it can be re-expanded), children hidden, Subtotal (Gross Profit) stays visible.
		expect(visibleCodes).toContain("IS_REVENUE_HEADER");
		expect(visibleCodes).not.toContain("NET_REVENUE");
		expect(visibleCodes).not.toContain("COGS");
		expect(visibleCodes).toContain("GROSS_PROFIT");
		// Rows outside the collapsed section are untouched.
		expect(visibleCodes).toContain("OPEX");
		expect(visibleCodes).toContain("DandA");
		expect(visibleCodes).toContain("NET_INCOME");
	});

	it("collapsing the Balance Sheet's Liabilities section hides AP/LT_DEBT but keeps Total Liabilities visible, and leaves the Assets section untouched", () => {
		const rows = sorted(BALANCE_SHEET_TEMPLATE);
		const visible = computeVisibleRows(rows, new Set(["BS_LIABILITIES_HEADER"]));
		const visibleCodes = visible.map((r) => r.code);

		expect(visibleCodes).toContain("BS_ASSETS_HEADER");
		expect(visibleCodes).toContain("CASH");
		expect(visibleCodes).toContain("TOTAL_ASSETS");

		expect(visibleCodes).toContain("BS_LIABILITIES_HEADER");
		expect(visibleCodes).not.toContain("AP");
		expect(visibleCodes).not.toContain("LT_DEBT");
		expect(visibleCodes).toContain("TOTAL_LIABILITIES");

		// EQUITY/TOTAL_LIAB_EQUITY have no ancestor section in this template, so they're unaffected.
		expect(visibleCodes).toContain("EQUITY");
		expect(visibleCodes).toContain("TOTAL_LIAB_EQUITY");
	});

	it("collapsing two sections at once hides both sections' children independently", () => {
		const rows = sorted(BALANCE_SHEET_TEMPLATE);
		const visible = computeVisibleRows(rows, new Set(["BS_ASSETS_HEADER", "BS_LIABILITIES_HEADER"]));
		const visibleCodes = visible.map((r) => r.code);

		expect(visibleCodes).not.toContain("CASH");
		expect(visibleCodes).not.toContain("AR");
		expect(visibleCodes).not.toContain("INVENTORY");
		expect(visibleCodes).not.toContain("FIXED_ASSETS");
		expect(visibleCodes).not.toContain("AP");
		expect(visibleCodes).not.toContain("LT_DEBT");

		// Both subtotals stay visible.
		expect(visibleCodes).toContain("TOTAL_ASSETS");
		expect(visibleCodes).toContain("TOTAL_LIABILITIES");
		// Headers stay visible so they can be re-expanded.
		expect(visibleCodes).toContain("BS_ASSETS_HEADER");
		expect(visibleCodes).toContain("BS_LIABILITIES_HEADER");
	});

	it("expanding a previously collapsed section (empty set again) restores every row", () => {
		const rows = sorted(INCOME_STATEMENT_TEMPLATE);
		const collapsed = computeVisibleRows(rows, new Set(["IS_REVENUE_HEADER"]));
		expect(collapsed.length).toBeLessThan(rows.length);

		const expanded = computeVisibleRows(rows, new Set());
		expect(expanded).toEqual(rows);
	});

	it("hides a nested sub-section's rows when the OUTER section is collapsed, including the inner section's own subtotal-equivalent rows", () => {
		const nestedRows: LineItemTemplateRow[] = [
			{ statementType: "Test", code: "PARENT_HDR", label: "Operating Expenses", sortOrder: 10, indentLevel: 0, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
			{ statementType: "Test", code: "CHILD_HDR", label: "Payroll", sortOrder: 20, indentLevel: 1, rowType: "SectionHeader", isCalculated: false, isEditable: false, formula: null },
			{ statementType: "Test", code: "SALARIES", label: "Salaries", sortOrder: 30, indentLevel: 2, rowType: "LineItem", isCalculated: false, isEditable: true, formula: null },
			{ statementType: "Test", code: "PAYROLL_SUBTOTAL", label: "Total Payroll", sortOrder: 35, indentLevel: 1, rowType: "Subtotal", isCalculated: true, isEditable: false, formula: "SALARIES" },
			{ statementType: "Test", code: "OPEX_TOTAL", label: "Total Operating Expenses", sortOrder: 40, indentLevel: 0, rowType: "Total", isCalculated: true, isEditable: false, formula: "PAYROLL_SUBTOTAL" },
		];

		const collapsedOuter = computeVisibleRows(sorted(nestedRows), new Set(["PARENT_HDR"]));
		const outerCodes = collapsedOuter.map((r) => r.code);
		// Collapsing the outer section hides everything inside it, including the inner header and its own subtotal.
		expect(outerCodes).toEqual(["PARENT_HDR", "OPEX_TOTAL"]);

		const collapsedInner = computeVisibleRows(sorted(nestedRows), new Set(["CHILD_HDR"]));
		const innerCodes = collapsedInner.map((r) => r.code);
		// Collapsing only the inner section hides just SALARIES; the inner subtotal and everything outside stay visible.
		expect(innerCodes).toEqual(["PARENT_HDR", "CHILD_HDR", "PAYROLL_SUBTOTAL", "OPEX_TOTAL"]);
	});
});
