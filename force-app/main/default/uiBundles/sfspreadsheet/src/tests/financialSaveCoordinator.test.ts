import { beforeEach, describe, expect, it } from "vitest";
import { useDraftStore } from "../editing/draftStore";
import { financialLineValueRegistry } from "../editing/financialLineValueRegistry";
import { buildFinancialSavePlan, saveFinancialChanges, FINANCIAL_LINE_VALUE_OBJECT } from "../editing/financialSaveCoordinator";
import { MockFinancialSpreadRepository } from "../data/repositories/MockFinancialSpreadRepository";
import type { FieldMetadata } from "../types/record";

const NET_REVENUE_METADATA: FieldMetadata = {
	objectApiName: FINANCIAL_LINE_VALUE_OBJECT,
	fieldApiName: "NET_REVENUE",
	label: "Net Revenue",
	dataType: "currency",
	updateable: true,
	calculated: false,
	required: false,
};

const COGS_METADATA: FieldMetadata = {
	objectApiName: FINANCIAL_LINE_VALUE_OBJECT,
	fieldApiName: "COGS",
	label: "Cost of Goods Sold",
	dataType: "currency",
	updateable: true,
	calculated: false,
	required: false,
};

function resetState() {
	useDraftStore.setState({
		records: new Map(),
		fieldMetadata: new Map(),
		drafts: new Map(),
		rowStatus: new Map(),
		undoStack: [],
		redoStack: [],
	});
	useDraftStore.getState().setFieldMetadata(FINANCIAL_LINE_VALUE_OBJECT, [NET_REVENUE_METADATA, COGS_METADATA]);
	financialLineValueRegistry.clear();
}

describe("financialSaveCoordinator: buildFinancialSavePlan", () => {
	beforeEach(resetState);

	it("builds one LineValueChange per edited cell, resolving an existing line value ID from the registry", () => {
		financialLineValueRegistry.set("period-1", "NET_REVENUE", "existing-lv-id");
		useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-1", fieldApiName: "NET_REVENUE" }, 5000);

		const plan = buildFinancialSavePlan();

		expect(plan.changes).toHaveLength(1);
		expect(plan.changes[0]).toEqual({
			periodId: "period-1",
			lineItemCode: "NET_REVENUE",
			existingLineValueId: "existing-lv-id",
			newValue: 5000,
		});
	});

	it("omits existingLineValueId for a cell with no prior value, so the repository knows to Create", () => {
		useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-1", fieldApiName: "COGS" }, 2000);

		const plan = buildFinancialSavePlan();

		expect(plan.changes[0].existingLineValueId).toBeUndefined();
	});

	it("excludes cells with a validation error from the plan and reports them as blocked", () => {
		const requiredMetadata: FieldMetadata = { ...NET_REVENUE_METADATA, dataType: "number" };
		useDraftStore.getState().setFieldMetadata(FINANCIAL_LINE_VALUE_OBJECT, [requiredMetadata]);
		useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-1", fieldApiName: "NET_REVENUE" }, "not-a-number");

		const plan = buildFinancialSavePlan();

		expect(plan.changes).toHaveLength(0);
		expect(plan.blockedCells).toEqual([{ periodId: "period-1", lineItemCode: "NET_REVENUE" }]);
	});

	it("only includes drafts whose objectApiName matches the financial-grid convention, ignoring unrelated flat-grid drafts", () => {
		useDraftStore.getState().setCellValue({ objectApiName: "Opportunity", recordId: "006001", fieldApiName: "Name" }, "Some Deal");
		useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-1", fieldApiName: "NET_REVENUE" }, 5000);

		const plan = buildFinancialSavePlan();

		expect(plan.changes).toHaveLength(1);
		expect(plan.changes[0].lineItemCode).toBe("NET_REVENUE");
	});
});

describe("financialSaveCoordinator: saveFinancialChanges", () => {
	let repository: MockFinancialSpreadRepository;

	beforeEach(() => {
		resetState();
		repository = new MockFinancialSpreadRepository({ accountCount: 1 });
	});

	it("a successful save clears the confirmed draft and registers the new line value ID for future updates", async () => {
		useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-1", fieldApiName: "NET_REVENUE" }, 5000);

		const outcome = await saveFinancialChanges(repository);

		expect(outcome.successes).toHaveLength(1);
		expect(outcome.failures).toHaveLength(0);
		expect(useDraftStore.getState().draftCount()).toBe(0);
		expect(financialLineValueRegistry.get("period-1", "NET_REVENUE")).toBe(outcome.successes[0].lineValueId);

		// Regression test: clearing the draft must not lose the value — the
		// cell should keep showing 5000 from the now-advanced baseline, not
		// fall back to an empty pre-save baseline.
		const cell = useDraftStore.getState().getCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-1", fieldApiName: "NET_REVENUE" });
		expect(cell.value).toBe(5000);
		expect(cell.isDirty).toBe(false);
	});

	it("a failed save preserves the draft so the user can correct and retry", async () => {
		repository.setFailingPairs([{ periodId: "period-1", lineItemCode: "NET_REVENUE" }]);
		useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-1", fieldApiName: "NET_REVENUE" }, 5000);

		const outcome = await saveFinancialChanges(repository);

		expect(outcome.failures).toHaveLength(1);
		expect(useDraftStore.getState().draftCount()).toBe(1);
	});

	it("partial failure preserves only the failed cell's draft, clearing the successful one even though both are nominally on the same 'record' (period)", async () => {
		repository.setFailingPairs([{ periodId: "period-1", lineItemCode: "COGS" }]);
		useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-1", fieldApiName: "NET_REVENUE" }, 5000);
		useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-1", fieldApiName: "COGS" }, 2000);

		const outcome = await saveFinancialChanges(repository);

		expect(outcome.successes).toHaveLength(1);
		expect(outcome.failures).toHaveLength(1);
		expect(useDraftStore.getState().draftCount()).toBe(1);

		const savedCell = useDraftStore.getState().getCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-1", fieldApiName: "NET_REVENUE" });
		expect(savedCell.isDirty).toBe(false);
		expect(savedCell.value).toBe(5000);

		expect(
			useDraftStore.getState().getCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-1", fieldApiName: "COGS" }).isDirty,
		).toBe(true);
	});

	it("saving an existing cell again performs an Update (reuses the registered ID) rather than creating a duplicate", async () => {
		useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-1", fieldApiName: "NET_REVENUE" }, 5000);
		const firstOutcome = await saveFinancialChanges(repository);
		const firstId = firstOutcome.successes[0].lineValueId;

		useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-1", fieldApiName: "NET_REVENUE" }, 7500);
		const secondOutcome = await saveFinancialChanges(repository);

		expect(secondOutcome.successes[0].lineValueId).toBe(firstId);
	});
});
