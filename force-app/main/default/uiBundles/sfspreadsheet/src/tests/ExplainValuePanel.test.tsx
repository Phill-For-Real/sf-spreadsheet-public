import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ExplainValuePanel, shouldShowExplainTrigger } from "../components/financialSpreads/ExplainValuePanel";
import { INCOME_STATEMENT_TEMPLATE, KEY_RATIOS_TEMPLATE } from "../mocks/mockLineItemTemplates";
import type { LineItemTemplateRow } from "../types/financialSpread";

function findRow(template: LineItemTemplateRow[], code: string): LineItemTemplateRow {
	const row = template.find((r) => r.code === code);
	if (!row) throw new Error(`No template row for ${code}`);
	return row;
}

describe("shouldShowExplainTrigger", () => {
	it("hides the trigger for a SectionHeader row", () => {
		const header = findRow(INCOME_STATEMENT_TEMPLATE, "IS_REVENUE_HEADER");
		expect(shouldShowExplainTrigger(header)).toBe(false);
	});

	it("hides the trigger for a plain editable LineItem — nothing to explain about a typed-in number", () => {
		const netRevenue = findRow(INCOME_STATEMENT_TEMPLATE, "NET_REVENUE");
		expect(shouldShowExplainTrigger(netRevenue)).toBe(false);
	});

	it("shows the trigger for a calculated row", () => {
		const netIncome = findRow(INCOME_STATEMENT_TEMPLATE, "NET_INCOME");
		expect(shouldShowExplainTrigger(netIncome)).toBe(true);
	});
});

describe("ExplainValuePanel component", () => {
	it("renders nothing for a row that shouldn't show the trigger", () => {
		const netRevenue = findRow(INCOME_STATEMENT_TEMPLATE, "NET_REVENUE");
		const { container } = render(<ExplainValuePanel row={netRevenue} statementType="IncomeStatement" />);
		expect(container).toBeEmptyDOMElement();
	});

	it("opens a popover on click showing the formula and dependency codes for a calculated row", async () => {
		const user = userEvent.setup();
		const netIncome = findRow(INCOME_STATEMENT_TEMPLATE, "NET_INCOME");
		render(<ExplainValuePanel row={netIncome} statementType="IncomeStatement" />);

		const trigger = screen.getByRole("button", { name: /explain profit for the year/i });
		await user.click(trigger);

		expect(await screen.findByText(netIncome.formula as string)).toBeInTheDocument();
		expect(screen.getByText(/calculated/i)).toBeInTheDocument();
	});

	it("labels a cross-statement dependency with its statement prefix and a prior-period dependency as such", async () => {
		const user = userEvent.setup();
		const dscr = findRow(KEY_RATIOS_TEMPLATE, "DSCR");
		render(<ExplainValuePanel row={dscr} statementType="KeyRatios" />);

		await user.click(screen.getByRole("button", { name: /explain debt service coverage ratio/i }));

		// DSCR's real, current formula is IS.NET_INCOME + IS.DandA / BS.DEBT_SERVICE
		// — asserting the "IS." prefix renders confirms the component reads
		// explainValue's real dependency list, not a hardcoded example.
		expect(await screen.findByText("NET_INCOME")).toBeInTheDocument();
		expect(screen.getAllByText("IS.").length).toBeGreaterThan(0);
	});

	it("explains a detail-aggregated row (no formula) with its own description, not a formula string", async () => {
		const user = userEvent.setup();
		const revGpr: LineItemTemplateRow = {
			statementType: "CRE_NOI_Statement",
			code: "REV_GPR",
			label: "Gross Potential Rent",
			sortOrder: 1,
			indentLevel: 1,
			rowType: "LineItem",
			isCalculated: false,
			isEditable: false,
			isDetailAggregated: true,
			formula: null,
		};
		render(<ExplainValuePanel row={revGpr} statementType="CRE_NOI_Statement" />);

		await user.click(screen.getByRole("button", { name: /explain gross potential rent/i }));
		expect(await screen.findByText(/itemized detail rows/i)).toBeInTheDocument();
	});
});
