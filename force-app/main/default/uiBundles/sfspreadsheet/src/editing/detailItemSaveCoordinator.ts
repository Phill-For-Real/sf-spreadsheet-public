import type { FinancialDetailItem, FinancialSpreadRepository, NewDetailItemInput, UpdateDetailItemInput } from "../types/financialSpread";
import { useDraftStore } from "./draftStore";
import { recordKeyToString } from "../types/record";

/**
 * The `DetailItemList.tsx` counterpart to `financialSaveCoordinator.ts`, but
 * for a fundamentally different save shape: that coordinator only ever
 * updates an existing cell (or creates a cell under an already-real period);
 * this one must also create a brand-new `Financial_Detail_Item__c` record
 * from a still-unsaved grid row, something no other save coordinator in this
 * app does. See `DetailItemList.tsx`'s header comment for the synthetic-row
 * lifecycle this coordinator drives.
 *
 * One instance of this coordinator (via `useAutosave`) is scoped to exactly
 * one `DetailItemList`'s own owned ids — never a page-wide draft count —
 * because every list on a page shares the same `objectApiName` ("Financial_
 * Detail_Item__c"), so nothing else distinguishes "my drafts" from "some
 * other list's drafts" except the caller explicitly passing in which ids it
 * owns.
 */

export const DETAIL_ITEM_OBJECT = "Financial_Detail_Item__c";

/** The two fields a not-yet-created row must have a present, valid value for before a Create is attempted — see `isReadyToCreate`'s header comment. */
const REQUIRED_FOR_CREATE: readonly string[] = ["Item_Name__c", "Amount__c"];

export interface DetailItemUpdatePlanEntry {
	detailItemId: string;
	input: UpdateDetailItemInput;
}

export interface DetailItemCreatePlanEntry {
	syntheticId: string;
	input: NewDetailItemInput;
}

export interface DetailItemSavePlan {
	updates: DetailItemUpdatePlanEntry[];
	/** Present only when the synthetic row's required fields are all filled in — see `isReadyToCreate`. */
	create: DetailItemCreatePlanEntry | null;
	/** The already-real sibling id the synthetic row's Item_Name__c collides with, if any — see `findDuplicateSiblingName`. When present, `create` is withheld even if `isReadyToCreate` would otherwise allow it, mirroring `financialSaveCoordinator.ts`'s `blockedCells` pattern for a different kind of pre-submit block. */
	duplicateOfSiblingId: string | null;
}

/** Reads one field's current (draft-over-baseline) value for a detail item row. */
function getFieldValue(recordId: string, fieldApiName: string): unknown {
	return useDraftStore.getState().getCellValue({ objectApiName: DETAIL_ITEM_OBJECT, recordId, fieldApiName }).value;
}

/**
 * True once every field `Database.insert`/the GraphQL Create mutation would
 * reject a `Financial_Detail_Item__c` without (`Item_Name__c`, `Amount__c` —
 * both server-side required, confirmed via their field-meta.xml) has a
 * present, valid value. Deliberately a presence check against `getCellValue`
 * directly, NOT a check of `validateFieldValue`'s error list: an untouched
 * cell has no draft at all (see `draftStore.ts`'s `getCellValue` fallback),
 * so it's never validated in the first place and would never show up as "an
 * error" to check for — only "a value that is or isn't there yet."
 */
function isReadyToCreate(syntheticId: string): boolean {
	for (const fieldApiName of REQUIRED_FOR_CREATE) {
		const value = getFieldValue(syntheticId, fieldApiName);
		if (value === null || value === undefined || value === "") return false;
	}
	const amount = Number(getFieldValue(syntheticId, "Amount__c"));
	return !Number.isNaN(amount);
}

/**
 * `Financial_Detail_Item__c` has no server-side uniqueness constraint on
 * (Item_Name__c, Target_Line_Item_Code__c, Financial_Period__c) — confirmed,
 * schema-inventory.md SC-012 — so nothing stops a duplicate tenant/holding
 * row today. Client-side pre-submit guard: compares the synthetic row's own
 * Item_Name__c (case-insensitive, trimmed) against every already-loaded
 * sibling for the same target code — exactly the design
 * docs/financial-spreading/concurrency-contract.md §8 specifies for this
 * same gap (that design was written against this exact function; this is
 * its first concrete implementation, not a second parallel mechanism).
 * Returns the colliding sibling's id, or null if there is no collision.
 */
function findDuplicateSiblingName(syntheticId: string, realItemIds: readonly string[]): string | null {
	const candidateName = getFieldValue(syntheticId, "Item_Name__c");
	if (typeof candidateName !== "string") return null;
	const normalizedCandidate = candidateName.trim().toLowerCase();
	if (normalizedCandidate === "") return null;

	for (const siblingId of realItemIds) {
		const siblingName = getFieldValue(siblingId, "Item_Name__c");
		if (typeof siblingName !== "string") continue;
		if (siblingName.trim().toLowerCase() === normalizedCandidate) return siblingId;
	}
	return null;
}

/**
 * Builds the save plan for one `DetailItemList` instance's own owned record
 * ids (`realItemIds` plus its current `syntheticId`) — drafts on any OTHER
 * detail item id (belonging to a sibling list rendered elsewhere on the same
 * page) are invisible to this call, by construction, since they're simply
 * never asked about.
 */
export function buildDetailItemSavePlan(
	detailType: "Rent_Roll_Tenant" | "HNW_Holding",
	targetLineItemCode: string,
	realItemIds: readonly string[],
	syntheticId: string,
): DetailItemSavePlan {
	const state = useDraftStore.getState();
	const updates: DetailItemUpdatePlanEntry[] = [];

	for (const detailItemId of realItemIds) {
		const recordDrafts = state.getRecordDrafts({ objectApiName: DETAIL_ITEM_OBJECT, recordId: detailItemId });
		if (recordDrafts.length === 0) continue;
		// Skip a record with any field currently failing validation — same
		// "don't attempt a save we already know will be rejected" rule
		// `buildFinancialSavePlan` applies via its `blockedCells` list.
		if (recordDrafts.some((draft) => draft.validationErrors.length > 0)) continue;

		const input: UpdateDetailItemInput = {};
		for (const draft of recordDrafts) {
			switch (draft.key.fieldApiName) {
				case "Item_Name__c":
					input.itemName = draft.newValue == null ? undefined : String(draft.newValue);
					break;
				case "Amount__c":
					input.amount = draft.newValue == null ? undefined : Number(draft.newValue);
					break;
				case "Detail_1__c":
					input.detail1 = draft.newValue == null ? null : String(draft.newValue);
					break;
				case "Detail_2__c":
					input.detail2 = draft.newValue == null ? null : String(draft.newValue);
					break;
				case "Detail_3__c":
					input.detail3 = draft.newValue == null ? null : String(draft.newValue);
					break;
			}
		}
		updates.push({ detailItemId, input });
	}

	const duplicateOfSiblingId = findDuplicateSiblingName(syntheticId, realItemIds);

	let create: DetailItemCreatePlanEntry | null = null;
	if (isReadyToCreate(syntheticId) && !duplicateOfSiblingId) {
		create = {
			syntheticId,
			input: {
				detailType,
				targetLineItemCode,
				itemName: String(getFieldValue(syntheticId, "Item_Name__c")),
				amount: Number(getFieldValue(syntheticId, "Amount__c")),
				detail1: nullableString(getFieldValue(syntheticId, "Detail_1__c")),
				detail2: nullableString(getFieldValue(syntheticId, "Detail_2__c")),
				detail3: nullableString(getFieldValue(syntheticId, "Detail_3__c")),
			},
		};
	}

	return { updates, create, duplicateOfSiblingId };
}

function nullableString(value: unknown): string | null {
	return value == null || value === "" ? null : String(value);
}

export interface DetailItemSaveOutcome {
	/** The real items successfully updated. */
	updated: FinancialDetailItem[];
	/** The real item created this tick, if the synthetic row was ready and its Create succeeded — the caller must splice this into its own list state and mint/seed the next synthetic row. */
	created: FinancialDetailItem | null;
	/** detailItemIds (real ids only — a failed create reports no id) whose save failed, each with the server's error message. */
	failures: { detailItemId: string; message: string }[];
}

/**
 * Executes one autosave tick's plan: every Update and the one pending
 * Create (if ready) run in parallel — they're independent records, so
 * nothing requires sequencing them. On an Update success: clear exactly
 * that record's own drafts and merge the saved fields into its baseline
 * (the same per-field-merge style `financialSaveCoordinator.ts`'s
 * `applySuccessfulFinancialSaves` uses, not `markSaved`'s wholesale record
 * replace — a record's OTHER fields may have drafts of their own from a
 * different in-flight tick). On a Create success: the caller is
 * responsible for discarding the retired synthetic id's own undo/redo
 * history (`discardRecordHistory`) and splicing the real item into its
 * list — this function only performs the network call and the baseline
 * patch for the now-real id's own drafts.
 *
 * Deliberately does NOT clear the page's undo/redo stacks on any success
 * here (contrast `financialSaveCoordinator.ts`'s `applySuccessfulFinancial
 * Saves`, which clears both stacks wholesale on any line-value save) — a
 * detail-item row is too narrow and independent an action to justify
 * discarding unrelated in-progress edits elsewhere on the page just because
 * this one row's autosave tick happened to land at the same moment.
 */
export async function saveDetailItemChanges(
	repository: FinancialSpreadRepository,
	periodId: string,
	plan: DetailItemSavePlan,
): Promise<DetailItemSaveOutcome> {
	const updated: FinancialDetailItem[] = [];
	const failures: DetailItemSaveOutcome["failures"] = [];

	const updatePromises = plan.updates.map(async (entry) => {
		try {
			const result = await repository.updateDetailItem(entry.detailItemId, entry.input);
			updated.push(result);
			applySuccessfulUpdate(entry.detailItemId, result);
		} catch (err) {
			const message = err instanceof Error ? err.message : "Failed to save.";
			failures.push({ detailItemId: entry.detailItemId, message });
			useDraftStore.getState().setRowStatus({ objectApiName: DETAIL_ITEM_OBJECT, recordId: entry.detailItemId }, { status: "error", message });
		}
	});

	let created: FinancialDetailItem | null = null;
	const createPromise = plan.create
		? (async () => {
				try {
					const result = await repository.createDetailItem(periodId, plan.create!.input);
					created = result;
					// The synthetic row's own drafts (now superseded by the real,
					// saved record) are cleared here; the real id's baseline is
					// seeded by the caller once it splices `created` into its
					// list (mirrors how every other real item's baseline arrives
					// via the workbench's own `loadRecords`/`detailItems` state,
					// not from inside this coordinator).
					useDraftStore.getState().discardRecord({ objectApiName: DETAIL_ITEM_OBJECT, recordId: plan.create!.syntheticId });
				} catch (err) {
					const message = err instanceof Error ? err.message : "Failed to create.";
					failures.push({ detailItemId: plan.create!.syntheticId, message });
					useDraftStore.getState().setRowStatus({ objectApiName: DETAIL_ITEM_OBJECT, recordId: plan.create!.syntheticId }, { status: "error", message });
				}
			})()
		: Promise.resolve();

	await Promise.all([...updatePromises, createPromise]);

	return { updated, created, failures };
}

/**
 * Clears a successfully-updated record's own drafts and merges the saved
 * fields into its baseline — per-field, not a wholesale record replace (see
 * this file's header comment on `saveDetailItemChanges` for why).
 */
function applySuccessfulUpdate(detailItemId: string, saved: FinancialDetailItem): void {
	useDraftStore.setState((state) => {
		const drafts = new Map(state.drafts);
		const prefix = `${recordKeyToString({ objectApiName: DETAIL_ITEM_OBJECT, recordId: detailItemId })}:`;
		for (const draftKey of drafts.keys()) {
			if (draftKey.startsWith(prefix)) drafts.delete(draftKey);
		}

		const records = new Map(state.records);
		const recordKey = recordKeyToString({ objectApiName: DETAIL_ITEM_OBJECT, recordId: detailItemId });
		records.set(recordKey, {
			key: { objectApiName: DETAIL_ITEM_OBJECT, recordId: detailItemId },
			fields: {
				Item_Name__c: { value: saved.itemName, displayValue: saved.itemName },
				Amount__c: { value: saved.amount, displayValue: String(saved.amount) },
				Detail_1__c: { value: saved.detail1, displayValue: saved.detail1 },
				Detail_2__c: { value: saved.detail2, displayValue: saved.detail2 },
				Detail_3__c: { value: saved.detail3, displayValue: saved.detail3 },
			},
		});

		const rowStatus = new Map(state.rowStatus);
		rowStatus.delete(recordKey);

		return { drafts, records, rowStatus };
	});
}
