import { beforeEach, describe, expect, it } from "vitest";
import { useDraftStore } from "../editing/draftStore";
import { financialLineValueRegistry } from "../editing/financialLineValueRegistry";
import { buildFinancialSavePlan, saveFinancialChanges, FINANCIAL_LINE_VALUE_OBJECT } from "../editing/financialSaveCoordinator";
import { computeAllProjectedValues, type ProjectionAssumptions } from "../editing/projectionEngine";
import { MockFinancialSpreadRepository } from "../data/repositories/MockFinancialSpreadRepository";
import type { FieldMetadata } from "../types/record";
import type { Period } from "../types/financialSpread";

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

	it("FS-26/NF-019: a successful Create resolves its pending-Create marker, so it is never later reported as a retry", async () => {
		useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-1", fieldApiName: "NET_REVENUE" }, 5000);

		expect(financialLineValueRegistry.hasPendingCreate("period-1", "NET_REVENUE")).toBe(false);

		await saveFinancialChanges(repository);

		expect(financialLineValueRegistry.hasPendingCreate("period-1", "NET_REVENUE")).toBe(false);
		expect(financialLineValueRegistry.get("period-1", "NET_REVENUE")).toBeDefined();
	});

	it("FS-26/NF-019: a FAILED Create also resolves its pending-Create marker (the failure is a definite answer, not a lost response) so a corrected retry is not mis-flagged", async () => {
		repository.setFailingPairs([{ periodId: "period-1", lineItemCode: "NET_REVENUE" }]);
		useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-1", fieldApiName: "NET_REVENUE" }, 5000);

		await saveFinancialChanges(repository);

		expect(financialLineValueRegistry.hasPendingCreate("period-1", "NET_REVENUE")).toBe(false);
	});

	it("FS-26/NF-019: a Create interrupted before the repository call resolves (simulated lost response) leaves the cell flagged as having a pending Create, and the next save plan built for that same still-dirty cell reports it as a retry", async () => {
		useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-1", fieldApiName: "NET_REVENUE" }, 5000);

		// Simulate exactly what `saveFinancialChanges` does before awaiting the
		// network call, then simulate the response being lost (no `set`/
		// `resolveCreate` ever runs) — the real-world case this guards against.
		financialLineValueRegistry.beginCreate("period-1", "NET_REVENUE");

		const plan = buildFinancialSavePlan();

		expect(plan.retriedCreateCells).toEqual([{ periodId: "period-1", lineItemCode: "NET_REVENUE" }]);
	});

	it("FS-26/NF-019: a cell with no prior Create attempt is never flagged as a retry", () => {
		useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-1", fieldApiName: "NET_REVENUE" }, 5000);

		const plan = buildFinancialSavePlan();

		expect(plan.retriedCreateCells).toEqual([]);
	});
});

describe("financialSaveCoordinator: projected values save exactly like manually entered data", () => {
	let repository: MockFinancialSpreadRepository;

	beforeEach(() => {
		resetState();
		repository = new MockFinancialSpreadRepository({ accountCount: 1 });
	});

	it("a projected cell's value, once written via setCellValue (the same path the live-recompute hook uses), is included in the save plan as an ordinary LineValueChange", () => {
		const historical: Period = { periodId: "period-hist", spreadId: "spread-1", label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1, scenario: "Base" as const };
		const projected: Period = { periodId: "period-proj", spreadId: "spread-1", label: "FY2025", endDate: "2025-12-31", periodType: "Projected", sequence: 2, scenario: "Base" as const };
		const assumptions: ProjectionAssumptions = { revenueGrowthPercent: 10, cogsPercentOfRevenue: 60, opexGrowthPercent: 5 };

		// Simulate the live-recompute hook's write path directly (no React
		// rendering needed to prove the save coordinator treats this cell like
		// any other draft) — see hooks/useProjectionRecompute.ts. Both fixture
		// periods above are scenario "Base", so the assumptions map needs only
		// that one key (A12/NF-038's scenario-scoped call shape).
		const getActualValue = () => 1_480_000;
		const projectedValues = computeAllProjectedValues([historical, projected], new Set(["NET_REVENUE"]), { Base: assumptions }, getActualValue);
		const revenueValue = projectedValues.find((v) => v.lineItemCode === "NET_REVENUE")?.value as number;

		useDraftStore.getState().setCellValue(
			{ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: projected.periodId, fieldApiName: "NET_REVENUE" },
			revenueValue,
		);

		const plan = buildFinancialSavePlan();
		expect(plan.changes).toHaveLength(1);
		expect(plan.changes[0]).toMatchObject({ periodId: projected.periodId, lineItemCode: "NET_REVENUE", newValue: revenueValue });
	});

	it("saveFinancialChanges persists a projected value through the normal repository save path with no special-casing", async () => {
		useDraftStore.getState().setCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-proj", fieldApiName: "NET_REVENUE" }, 1_628_000);

		const outcome = await saveFinancialChanges(repository);

		expect(outcome.successes).toHaveLength(1);
		expect(outcome.successes[0]).toMatchObject({ periodId: "period-proj", lineItemCode: "NET_REVENUE" });
		expect(useDraftStore.getState().draftCount()).toBe(0);

		const cell = useDraftStore.getState().getCellValue({ objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: "period-proj", fieldApiName: "NET_REVENUE" });
		expect(cell.value).toBe(1_628_000);
		expect(cell.isDirty).toBe(false);
	});
});
