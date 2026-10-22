import { beforeEach, describe, expect, it } from "vitest";
import { useDraftStore } from "../editing/draftStore";
import { saveChanges } from "../editing/saveCoordinator";
import { MockRecordRepository } from "../data/repositories/MockRecordRepository";
import { ACCOUNT_FIELD_METADATA } from "../mocks/mockFieldMetadata";

describe("saveCoordinator: Salesforce persistence", () => {
	let repository: MockRecordRepository;

	beforeEach(async () => {
		repository = new MockRecordRepository({ accountCount: 5, opportunityCount: 0 });
		useDraftStore.setState({
			records: new Map(),
			fieldMetadata: new Map(),
			drafts: new Map(),
			rowStatus: new Map(),
			undoStack: [],
			redoStack: [],
		});
		const page = await repository.loadPage({ objectApiName: "Account", fields: [], first: 5 });
		useDraftStore.getState().loadRecords(page.records);
		useDraftStore.getState().setFieldMetadata("Account", ACCOUNT_FIELD_METADATA);
	});

	it("a successful save clears the confirmed drafts and advances the baseline", async () => {
		const records = Array.from(useDraftStore.getState().records.values());
		const targetId = records[0].key.recordId;

		useDraftStore.getState().setCellValue({ objectApiName: "Account", recordId: targetId, fieldApiName: "Name" }, "Renamed Account");
		expect(useDraftStore.getState().draftCount()).toBe(1);

		const outcome = await saveChanges(repository);

		expect(outcome.successes).toHaveLength(1);
		expect(outcome.failures).toHaveLength(0);
		expect(useDraftStore.getState().draftCount()).toBe(0);
		expect(
			useDraftStore.getState().getCellValue({ objectApiName: "Account", recordId: targetId, fieldApiName: "Name" }).value,
		).toBe("Renamed Account");
	});

	it("a failed save preserves the draft so the user can correct and retry", async () => {
		const records = Array.from(useDraftStore.getState().records.values());
		const targetId = records[0].key.recordId;
		repository.setFailingRecordIds([targetId]);

		useDraftStore.getState().setCellValue({ objectApiName: "Account", recordId: targetId, fieldApiName: "Name" }, "Should Fail");

		const outcome = await saveChanges(repository);

		expect(outcome.failures).toHaveLength(1);
		expect(outcome.successes).toHaveLength(0);
		expect(useDraftStore.getState().draftCount()).toBe(1);
		expect(
			useDraftStore.getState().getCellValue({ objectApiName: "Account", recordId: targetId, fieldApiName: "Name" }).value,
		).toBe("Should Fail");
	});

	it("partial failure preserves only the failed record's changes and clears the successful one", async () => {
		const records = Array.from(useDraftStore.getState().records.values());
		const [goodId, badId] = [records[0].key.recordId, records[1].key.recordId];
		repository.setFailingRecordIds([badId]);

		useDraftStore.getState().setCellValue({ objectApiName: "Account", recordId: goodId, fieldApiName: "Name" }, "Good Update");
		useDraftStore.getState().setCellValue({ objectApiName: "Account", recordId: badId, fieldApiName: "Name" }, "Bad Update");

		const outcome = await saveChanges(repository);

		expect(outcome.successes).toHaveLength(1);
		expect(outcome.failures).toHaveLength(1);
		expect(useDraftStore.getState().draftCount()).toBe(1);
		expect(
			useDraftStore.getState().getCellValue({ objectApiName: "Account", recordId: goodId, fieldApiName: "Name" }).isDirty,
		).toBe(false);
		expect(
			useDraftStore.getState().getCellValue({ objectApiName: "Account", recordId: badId, fieldApiName: "Name" }).isDirty,
		).toBe(true);
	});

	it("records with validation errors are blocked from the save plan entirely", async () => {
		const records = Array.from(useDraftStore.getState().records.values());
		const targetId = records[0].key.recordId;

		// Name is required; clearing it to empty should produce a validation error.
		useDraftStore.getState().setCellValue({ objectApiName: "Account", recordId: targetId, fieldApiName: "Name" }, "");

		const outcome = await saveChanges(repository);

		expect(outcome.successes).toHaveLength(0);
		expect(outcome.failures).toHaveLength(0);
		expect(outcome.blockedRecordKeys).toHaveLength(1);
		// The invalid draft is still present — never discarded just because it was blocked.
		expect(useDraftStore.getState().draftCount()).toBe(1);
	});

	it("duplicate edits to the same record across multiple fields merge into a single RecordChange", async () => {
		const records = Array.from(useDraftStore.getState().records.values());
		const targetId = records[0].key.recordId;

		useDraftStore.getState().setCellValue({ objectApiName: "Account", recordId: targetId, fieldApiName: "Name" }, "Merged Name");
		useDraftStore.getState().setCellValue({ objectApiName: "Account", recordId: targetId, fieldApiName: "Phone" }, "+1-555-000-0000");

		const outcome = await saveChanges(repository);

		expect(outcome.successes).toHaveLength(1);
		expect(
			useDraftStore.getState().getCellValue({ objectApiName: "Account", recordId: targetId, fieldApiName: "Phone" }).value,
		).toBe("+1-555-000-0000");
	});
});
