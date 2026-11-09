import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDraftStore } from "../editing/draftStore";
import {
	buildDetailItemSavePlan,
	saveDetailItemChanges,
	DETAIL_ITEM_OBJECT,
} from "../editing/detailItemSaveCoordinator";
import { MockFinancialSpreadRepository } from "../data/repositories/MockFinancialSpreadRepository";
import type { Period, SpreadSummary } from "../types/financialSpread";

function resetState() {
	useDraftStore.setState({
		records: new Map(),
		fieldMetadata: new Map(),
		drafts: new Map(),
		rowStatus: new Map(),
		undoStack: [],
		redoStack: [],
	});
}

async function createTestPeriod(repository: MockFinancialSpreadRepository): Promise<{ spread: SpreadSummary; period: Period }> {
	const spread = await repository.createSpread(
		{ objectApiName: "Location", recordId: "a0uMOCK000000010AAA" },
		{ label: "Test CRE Spread", statementCategory: "CRE_NOI" },
	);
	const period = await repository.createPeriod(spread.spreadId, { label: "2026", endDate: "2026-12-31", periodType: "Historical", sequence: 1 });
	return { spread, period };
}

function setDetailItemCell(recordId: string, fieldApiName: string, value: unknown) {
	useDraftStore.getState().setFieldMetadata(DETAIL_ITEM_OBJECT, [
		{ objectApiName: DETAIL_ITEM_OBJECT, fieldApiName, label: fieldApiName, dataType: fieldApiName === "Amount__c" ? "currency" : "string", updateable: true, calculated: false, required: false },
	]);
	useDraftStore.getState().setCellValue({ objectApiName: DETAIL_ITEM_OBJECT, recordId, fieldApiName }, value);
}

describe("detailItemSaveCoordinator: buildDetailItemSavePlan", () => {
	beforeEach(resetState);

	it("builds no update and no create when nothing is dirty", () => {
		const plan = buildDetailItemSavePlan("Rent_Roll_Tenant", "REV_GPR", ["real-1"], "synthetic-1");
		expect(plan.updates).toHaveLength(0);
		expect(plan.create).toBeNull();
	});

	it("builds one update entry batching every dirty field for a real id", () => {
		setDetailItemCell("real-1", "Item_Name__c", "Acme Retail");
		setDetailItemCell("real-1", "Amount__c", 150_000);

		const plan = buildDetailItemSavePlan("Rent_Roll_Tenant", "REV_GPR", ["real-1"], "synthetic-1");

		expect(plan.updates).toHaveLength(1);
		expect(plan.updates[0].detailItemId).toBe("real-1");
		expect(plan.updates[0].input).toEqual({ itemName: "Acme Retail", amount: 150_000 });
	});

	it("does not attempt a create until both Item_Name__c and Amount__c are present on the synthetic id", () => {
		setDetailItemCell("synthetic-1", "Item_Name__c", "New Tenant");
		// Amount__c still unset.

		const plan = buildDetailItemSavePlan("Rent_Roll_Tenant", "REV_GPR", [], "synthetic-1");

		expect(plan.create).toBeNull();
	});

	it("builds a create entry once both required fields are present and valid on the synthetic id", () => {
		setDetailItemCell("synthetic-1", "Item_Name__c", "New Tenant");
		setDetailItemCell("synthetic-1", "Amount__c", 50_000);

		const plan = buildDetailItemSavePlan("Rent_Roll_Tenant", "REV_GPR", [], "synthetic-1");

		expect(plan.create).toEqual({
			syntheticId: "synthetic-1",
			input: {
				detailType: "Rent_Roll_Tenant",
				targetLineItemCode: "REV_GPR",
				itemName: "New Tenant",
				amount: 50_000,
				detail1: null,
				detail2: null,
				detail3: null,
			},
		});
	});

	it("ignores drafts belonging to a different DetailItemList instance's record ids entirely", () => {
		setDetailItemCell("other-lists-real-id", "Amount__c", 999);

		const plan = buildDetailItemSavePlan("Rent_Roll_Tenant", "REV_GPR", ["real-1"], "synthetic-1");

		expect(plan.updates).toHaveLength(0);
	});

	it("blocks the create and reports the colliding sibling when the synthetic row's name matches an already-loaded sibling, case/whitespace-insensitively", () => {
		setDetailItemCell("real-1", "Item_Name__c", "Acme Retail");
		setDetailItemCell("synthetic-1", "Item_Name__c", "  acme retail  ");
		setDetailItemCell("synthetic-1", "Amount__c", 50_000);

		const plan = buildDetailItemSavePlan("Rent_Roll_Tenant", "REV_GPR", ["real-1"], "synthetic-1");

		expect(plan.create).toBeNull();
		expect(plan.duplicateOfSiblingId).toBe("real-1");
	});

	it("does not block the create when names differ", () => {
		setDetailItemCell("real-1", "Item_Name__c", "Acme Retail");
		setDetailItemCell("synthetic-1", "Item_Name__c", "Beta Corp");
		setDetailItemCell("synthetic-1", "Amount__c", 50_000);

		const plan = buildDetailItemSavePlan("Rent_Roll_Tenant", "REV_GPR", ["real-1"], "synthetic-1");

		expect(plan.create).not.toBeNull();
		expect(plan.duplicateOfSiblingId).toBeNull();
	});

	it("does not flag a duplicate when the sibling has no loaded Item_Name__c draft to compare against", () => {
		setDetailItemCell("synthetic-1", "Item_Name__c", "New Tenant");
		setDetailItemCell("synthetic-1", "Amount__c", 50_000);

		const plan = buildDetailItemSavePlan("Rent_Roll_Tenant", "REV_GPR", ["real-1"], "synthetic-1");

		expect(plan.duplicateOfSiblingId).toBeNull();
		expect(plan.create).not.toBeNull();
	});

	it("skips a real id whose draft has a validation error, same as the financial-line-value coordinator's blockedCells rule", () => {
		useDraftStore.getState().setFieldMetadata(DETAIL_ITEM_OBJECT, [
			{ objectApiName: DETAIL_ITEM_OBJECT, fieldApiName: "Item_Name__c", label: "Name", dataType: "string", updateable: true, calculated: false, required: true },
		]);
		useDraftStore.getState().setCellValue({ objectApiName: DETAIL_ITEM_OBJECT, recordId: "real-1", fieldApiName: "Item_Name__c" }, "");

		const plan = buildDetailItemSavePlan("Rent_Roll_Tenant", "REV_GPR", ["real-1"], "synthetic-1");

		expect(plan.updates).toHaveLength(0);
	});
});

describe("detailItemSaveCoordinator: saveDetailItemChanges", () => {
	let repository: MockFinancialSpreadRepository;

	beforeEach(() => {
		resetState();
		repository = new MockFinancialSpreadRepository();
	});

	it("a successful update clears the draft and merges the saved fields into the baseline", async () => {
		const { period } = await createTestPeriod(repository);
		const created = await repository.createDetailItem(period.periodId, { detailType: "Rent_Roll_Tenant", targetLineItemCode: "REV_GPR", itemName: "Old Name", amount: 100_000 });

		setDetailItemCell(created.detailItemId, "Amount__c", 150_000);
		const plan = buildDetailItemSavePlan("Rent_Roll_Tenant", "REV_GPR", [created.detailItemId], "synthetic-1");

		const outcome = await saveDetailItemChanges(repository, period.periodId, plan);

		expect(outcome.updated).toHaveLength(1);
		expect(outcome.failures).toHaveLength(0);
		expect(outcome.created).toBeNull();

		const cell = useDraftStore.getState().getCellValue({ objectApiName: DETAIL_ITEM_OBJECT, recordId: created.detailItemId, fieldApiName: "Amount__c" });
		expect(cell.isDirty).toBe(false);
		expect(cell.value).toBe(150_000);
	});

	it("a failed update leaves its draft intact and sets a per-row failure status", async () => {
		const { period } = await createTestPeriod(repository);
		const created = await repository.createDetailItem(period.periodId, { detailType: "Rent_Roll_Tenant", targetLineItemCode: "REV_GPR", itemName: "Old Name", amount: 100_000 });
		vi.spyOn(repository, "updateDetailItem").mockRejectedValueOnce(new Error("Server rejected the update."));

		setDetailItemCell(created.detailItemId, "Amount__c", 150_000);
		const plan = buildDetailItemSavePlan("Rent_Roll_Tenant", "REV_GPR", [created.detailItemId], "synthetic-1");

		const outcome = await saveDetailItemChanges(repository, period.periodId, plan);

		expect(outcome.updated).toHaveLength(0);
		expect(outcome.failures).toEqual([{ detailItemId: created.detailItemId, message: "Server rejected the update." }]);

		const cell = useDraftStore.getState().getCellValue({ objectApiName: DETAIL_ITEM_OBJECT, recordId: created.detailItemId, fieldApiName: "Amount__c" });
		expect(cell.isDirty).toBe(true);
		expect(cell.value).toBe(150_000);

		const rowStatus = useDraftStore.getState().rowStatus.get(`${DETAIL_ITEM_OBJECT}:${created.detailItemId}`);
		expect(rowStatus).toEqual({ status: "error", message: "Server rejected the update." });
	});

	it("a successful create clears the synthetic row's own drafts and reports the new real item", async () => {
		const { period } = await createTestPeriod(repository);

		setDetailItemCell("synthetic-1", "Item_Name__c", "New Tenant");
		setDetailItemCell("synthetic-1", "Amount__c", 50_000);
		const plan = buildDetailItemSavePlan("Rent_Roll_Tenant", "REV_GPR", [], "synthetic-1");

		const outcome = await saveDetailItemChanges(repository, period.periodId, plan);

		expect(outcome.created).not.toBeNull();
		expect(outcome.created?.itemName).toBe("New Tenant");
		expect(outcome.created?.amount).toBe(50_000);
		expect(outcome.failures).toHaveLength(0);

		expect(useDraftStore.getState().draftCount()).toBe(0);
	});

	it("a failed create leaves the synthetic row's drafts intact and sets a per-row failure status keyed by the synthetic id", async () => {
		const { period } = await createTestPeriod(repository);
		vi.spyOn(repository, "createDetailItem").mockRejectedValueOnce(new Error("Server rejected the create."));

		setDetailItemCell("synthetic-1", "Item_Name__c", "New Tenant");
		setDetailItemCell("synthetic-1", "Amount__c", 50_000);
		const plan = buildDetailItemSavePlan("Rent_Roll_Tenant", "REV_GPR", [], "synthetic-1");

		const outcome = await saveDetailItemChanges(repository, period.periodId, plan);

		expect(outcome.created).toBeNull();
		expect(outcome.failures).toEqual([{ detailItemId: "synthetic-1", message: "Server rejected the create." }]);
		expect(useDraftStore.getState().draftCount()).toBe(2);

		const rowStatus = useDraftStore.getState().rowStatus.get(`${DETAIL_ITEM_OBJECT}:synthetic-1`);
		expect(rowStatus).toEqual({ status: "error", message: "Server rejected the create." });
	});

	it("a mixed tick runs one real update and one ready create together in the same pass", async () => {
		const { period } = await createTestPeriod(repository);
		const existing = await repository.createDetailItem(period.periodId, { detailType: "Rent_Roll_Tenant", targetLineItemCode: "REV_GPR", itemName: "Existing", amount: 10_000 });

		setDetailItemCell(existing.detailItemId, "Amount__c", 20_000);
		setDetailItemCell("synthetic-1", "Item_Name__c", "New Tenant");
		setDetailItemCell("synthetic-1", "Amount__c", 50_000);
		const plan = buildDetailItemSavePlan("Rent_Roll_Tenant", "REV_GPR", [existing.detailItemId], "synthetic-1");

		const outcome = await saveDetailItemChanges(repository, period.periodId, plan);

		expect(outcome.updated).toHaveLength(1);
		expect(outcome.created).not.toBeNull();
		expect(outcome.failures).toHaveLength(0);
	});
});
