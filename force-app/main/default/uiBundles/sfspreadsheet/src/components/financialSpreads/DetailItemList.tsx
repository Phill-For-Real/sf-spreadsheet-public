import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import type { ColDef } from "ag-grid-community";
import type { CustomCellRendererProps } from "ag-grid-react";
import { SpreadsheetGrid, type SpreadsheetRowData } from "../SpreadsheetGrid/SpreadsheetGrid";
import { useDraftStore } from "../../editing/draftStore";
import { useAutosave, type AutosaveOutcome } from "../../hooks/useAutosave";
import { getFinancialSpreadRepository } from "../../data/repositories/createFinancialSpreadRepository";
import { buildDetailItemSavePlan, saveDetailItemChanges, DETAIL_ITEM_OBJECT } from "../../editing/detailItemSaveCoordinator";
import type { DetailType, FinancialDetailItem } from "../../types/financialSpread";
import type { FieldMetadata } from "../../types/record";

/**
 * Per-`detailType` column set for the generic `Financial_Detail_Item__c`
 * object. `HNW_Holding` gets only Name/Amount — the object's `Detail_1__c`/
 * `Detail_2__c`/`Detail_3__c` fields exist on the schema but have no
 * meaningful interpretation for a holdings list (there is no real "Sub-
 * Type"/"Location"/"Acquired" concept here, just 3 generic text fields
 * that were being surfaced anyway) — so they're not rendered as columns at
 * all for this type, not merely relabeled. `Rent_Roll_Tenant` keeps all 5:
 * Suite/Sq Ft/Lease End are genuinely meaningful for a rent roll. Lease End
 * stays a plain text column, not a date picker — `Detail_3__c` is a Text
 * field on the object, not a Date field, so a date editor would silently
 * imply a stricter format than the schema actually enforces.
 */
const FIELD_METADATA_BY_DETAIL_TYPE: Record<DetailType, FieldMetadata[]> = {
	HNW_Holding: [
		{ objectApiName: DETAIL_ITEM_OBJECT, fieldApiName: "Item_Name__c", label: "Name", dataType: "string", updateable: true, calculated: false, required: true, length: 255 },
		{ objectApiName: DETAIL_ITEM_OBJECT, fieldApiName: "Amount__c", label: "Amount", dataType: "currency", updateable: true, calculated: false, required: true },
	],
	Rent_Roll_Tenant: [
		{ objectApiName: DETAIL_ITEM_OBJECT, fieldApiName: "Item_Name__c", label: "Name", dataType: "string", updateable: true, calculated: false, required: true, length: 255 },
		{ objectApiName: DETAIL_ITEM_OBJECT, fieldApiName: "Amount__c", label: "Amount", dataType: "currency", updateable: true, calculated: false, required: true },
		{ objectApiName: DETAIL_ITEM_OBJECT, fieldApiName: "Detail_1__c", label: "Suite", dataType: "string", updateable: true, calculated: false, required: false, length: 80 },
		{ objectApiName: DETAIL_ITEM_OBJECT, fieldApiName: "Detail_2__c", label: "Sq Ft", dataType: "string", updateable: true, calculated: false, required: false, length: 80 },
		{ objectApiName: DETAIL_ITEM_OBJECT, fieldApiName: "Detail_3__c", label: "Lease End", dataType: "string", updateable: true, calculated: false, required: false, length: 80 },
	],
};

const ITEM_NOUN_BY_DETAIL_TYPE: Record<DetailType, string> = {
	Rent_Roll_Tenant: "Tenant",
	HNW_Holding: "Holding",
};

function formatCurrency(value: number): string {
	return value.toLocaleString(undefined, { style: "currency", currency: "USD" });
}

/** The delete button for one row — hidden on the trailing synthetic (not-yet-created) row, since there's nothing to delete yet. */
function DeleteCellRenderer(props: CustomCellRendererProps<SpreadsheetRowData> & { syntheticId: string; onDelete: (detailItemId: string) => void }) {
	const recordId = props.data?.recordId;
	if (!recordId || recordId === props.syntheticId) return null;

	return (
		<button
			type="button"
			className="rounded p-0.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
			aria-label="Delete row"
			title="Delete row"
			onClick={() => props.onDelete(recordId)}
		>
			<Trash2 className="size-3.5" />
		</button>
	);
}

interface DetailItemListProps {
	/** The period a brand-new (not-yet-created) row saves against -- typically the latest/current period, since items from ALL periods are now shown together in one combined table. */
	targetPeriodId: string;
	/** Resolves a period id to its display label (e.g. "FY2026") for the read-only Year column. */
	getPeriodLabel: (periodId: string) => string;
	detailType: DetailType;
	targetLineItemCode: string;
	items: FinancialDetailItem[];
	/** Permanently deletes a real (already-saved) row — the caller is responsible for also clearing that record's own drafts, since this component only reports the intent. */
	onDelete: (detailItemId: string) => void | Promise<void>;
	/**
	 * Fires after any autosave tick that successfully saved at least one
	 * item — both a brand-new row's Create and an existing row's Update.
	 * The caller must upsert every item in the array into its own list
	 * state by `detailItemId` (this component never reloads the page to
	 * pick up a save). Reporting Updates here too (not just Creates) is
	 * required, not optional: this component's own baseline-seeding effect
	 * re-reads `items` on every change, and would silently revert an
	 * Update's saved value back to the stale pre-save amount the next time
	 * it re-fires if the caller's `items` state were never advanced.
	 */
	onItemsSaved: (items: FinancialDetailItem[]) => void;
}

/**
 * Itemized add/edit/delete grid for a spread's Rent Roll tenants or HNW
 * holdings, combined across every period into one table (with a read-only
 * "Year" column identifying which period each row belongs to) rather than
 * one table per period — the UI counterpart to
 * `LineItemTemplateRow.isDetailAggregated` (see financialGridColumnBuilder.tsx's
 * `evaluateRowForPeriod`): the aggregate summary row (e.g. REV_GPR) is
 * read-only in the main grid and can only be changed by adding/editing/
 * removing rows here, for whichever period each row belongs to.
 *
 * Reuses `SpreadsheetGrid` directly rather than a bespoke grid component —
 * `Financial_Detail_Item__c` rows fit its `{objectApiName, recordId}` row
 * shape exactly, so every cell gets the same draft-store-backed editing,
 * dirty/error highlighting, and currency/text cell editors every other grid
 * in this app already has, for free. `rowSelectionEnabled={false}`: there's
 * no bulk action here, same reasoning as Forecast Adjustment Studio.
 *
 * The trailing row (`syntheticId`, a `crypto.randomUUID()`) is a
 * not-yet-created placeholder: typing into its cells writes ordinary drafts
 * through the normal `setCellValue` path (seeded with an empty baseline so
 * `getCellValue` has something to read, mirroring how
 * `FinancialStatementWorkbench.loadAll()` seeds one synthetic baseline
 * record per period). Once BOTH Item_Name__c and Amount__c have a value,
 * the next autosave tick creates the real record and reports it via
 * `onItemsSaved`, same as any other successful Update.
 *
 * The next synthetic id is minted and seeded the moment a Create request is
 * about to go out — NOT after it succeeds. If the swap happened only on
 * success, a keystroke typed into the still-blank-looking row while the
 * Create is in flight would land on the about-to-be-retired id and then be
 * silently deleted when that id's drafts are cleared afterward (invisible
 * data loss). Minting at request-start means there is always exactly one
 * safe-to-type-into blank row id, and it's never one with a request
 * in flight against it.
 */
export function DetailItemList({ targetPeriodId, getPeriodLabel, detailType, targetLineItemCode, items, onDelete, onItemsSaved }: DetailItemListProps) {
	const repository = useMemo(() => getFinancialSpreadRepository(), []);
	const fieldMetadata = FIELD_METADATA_BY_DETAIL_TYPE[detailType];
	const itemNoun = ITEM_NOUN_BY_DETAIL_TYPE[detailType];

	const [syntheticId, setSyntheticId] = useState<string>(() => crypto.randomUUID());
	// Kept in a ref alongside the state above: the autosave tick that mints
	// the NEXT id (see this component's header comment) must know the id it
	// is retiring at the exact moment it fires, not whatever the closure
	// over `syntheticId` captured when the debounce timer was last armed.
	// Written from an effect (never during render, which React's own rules
	// disallow for refs) — same pattern useAutosave.ts itself uses for its
	// own "always read the latest value from inside a timer callback" ref.
	const syntheticIdRef = useRef(syntheticId);
	useEffect(() => {
		syntheticIdRef.current = syntheticId;
	}, [syntheticId]);

	const realItemIds = useMemo(() => items.map((item) => item.detailItemId), [items]);

	// Tracks which real item ids have already had a baseline seeded, so a
	// given id is only ever seeded ONCE — the first render where it appears.
	// Seeding is NOT safe to repeat on every `items` change: after a
	// successful save, `saveDetailItemChanges`'s `applySuccessfulUpdate`
	// advances draftStore's baseline directly (ahead of whatever the
	// `items` prop still says, since nothing re-renders synchronously with
	// that network response). If this effect re-seeded an already-known id
	// from `items` again before the parent's own state has caught up (its
	// `onItemsSaved` handler runs on a LATER render, not atomically with the
	// save), it would silently overwrite the just-saved value with the
	// stale pre-save one. A brand-new id, by contrast, has never been
	// seeded and must be exactly once — the only time its data can
	// legitimately come from `items` is when it first appears.
	const seededIdsRef = useRef<Set<string>>(new Set());

	// Seed a baseline record for every REAL item the FIRST time it appears
	// so each cell's valueGetter (which reads through getCellValue,
	// draft-over-baseline) has something to fall back to — `items` only
	// arrives as a prop; nothing else loads it into the draft store's
	// `records` map the way FinancialStatementWorkbench.loadAll() does for
	// periods/line-values.
	useEffect(() => {
		const newItems = items.filter((item) => !seededIdsRef.current.has(item.detailItemId));
		if (newItems.length === 0) return;

		useDraftStore.getState().loadRecords(
			newItems.map((item) => ({
				key: { objectApiName: DETAIL_ITEM_OBJECT, recordId: item.detailItemId },
				fields: {
					Item_Name__c: { value: item.itemName, displayValue: item.itemName },
					Amount__c: { value: item.amount, displayValue: String(item.amount) },
					Detail_1__c: { value: item.detail1, displayValue: item.detail1 },
					Detail_2__c: { value: item.detail2, displayValue: item.detail2 },
					Detail_3__c: { value: item.detail3, displayValue: item.detail3 },
				},
			})),
		);
		for (const item of newItems) {
			seededIdsRef.current.add(item.detailItemId);
		}
	}, [items]);

	// Seed an empty baseline for the trailing row so getCellValue has
	// something to fall back to, exactly like the period-seeding precedent
	// in FinancialStatementWorkbench.loadAll().
	useEffect(() => {
		useDraftStore.getState().loadRecords([{ key: { objectApiName: DETAIL_ITEM_OBJECT, recordId: syntheticId }, fields: {} }]);
	}, [syntheticId]);

	const rowData: SpreadsheetRowData[] = useMemo(
		() => [...realItemIds.map((recordId) => ({ objectApiName: DETAIL_ITEM_OBJECT, recordId })), { objectApiName: DETAIL_ITEM_OBJECT, recordId: syntheticId }],
		[realItemIds, syntheticId],
	);

	// Scoped strictly to THIS instance's own owned ids — never a page-wide
	// draft count — since every DetailItemList on the page shares the same
	// objectApiName and would otherwise pick up each other's drafts.
	const ownedDraftCount = useDraftStore((s) => {
		const ownedIds = new Set([...realItemIds, syntheticId]);
		let count = 0;
		for (const draft of s.drafts.values()) {
			if (draft.key.objectApiName === DETAIL_ITEM_OBJECT && ownedIds.has(draft.key.recordId)) count++;
		}
		return count;
	});

	const save = useCallback(async (): Promise<AutosaveOutcome> => {
		const plan = buildDetailItemSavePlan(detailType, targetLineItemCode, realItemIds, syntheticIdRef.current);
		if (plan.updates.length === 0 && !plan.create) {
			return { successes: [], failures: [] };
		}

		// Mint the next id BEFORE awaiting the network call — see this
		// component's header comment for why this must happen at
		// request-start, not at response-success.
		if (plan.create) {
			setSyntheticId(crypto.randomUUID());
		}

		const outcome = await saveDetailItemChanges(repository, targetPeriodId, plan);
		const saved = [...outcome.updated, ...(outcome.created ? [outcome.created] : [])];
		if (saved.length > 0) {
			// Both an Update and a Create must be reported upward: the parent's
			// `items` prop is this component's only source for re-seeding
			// draftStore's baseline (see the `items`-seeding effect above). If an
			// Update's new value were never reflected into that prop, the next
			// time this effect re-runs for any reason it would re-seed the
			// baseline from the now-stale prop value and silently revert the
			// save that `saveDetailItemChanges` already applied directly to the
			// store.
			onItemsSaved(saved);
		}

		return { successes: saved, failures: outcome.failures };
	}, [detailType, targetLineItemCode, realItemIds, targetPeriodId, repository, onItemsSaved]);

	const { status, message } = useAutosave({ draftCount: ownedDraftCount, save });

	const extraColumns: ColDef<SpreadsheetRowData>[] = useMemo(
		() => [
			{
				colId: "__period",
				headerName: "Year",
				editable: false,
				sortable: true,
				filter: false,
				resizable: false,
				width: 90,
				valueGetter: (params) => items.find((i) => i.detailItemId === params.data?.recordId)?.periodId ?? "",
				valueFormatter: (params) => (params.value ? getPeriodLabel(params.value as string) : ""),
			},
			{
				colId: "__delete",
				headerName: "",
				editable: false,
				sortable: false,
				filter: false,
				resizable: false,
				width: 48,
				cellRenderer: DeleteCellRenderer,
				cellRendererParams: { syntheticId, onDelete },
			},
		],
		[items, getPeriodLabel, syntheticId, onDelete],
	);

	return (
		<div className="space-y-2 rounded-md border border-gray-200 bg-gray-50 p-3">
			<div className="flex items-center justify-between">
				<span className="text-xs font-medium text-gray-700">
					{itemNoun}s ({items.length}) — Total: {formatCurrency(items.reduce((sum, item) => sum + item.amount, 0))}
				</span>
				{status !== "idle" && <span className="text-xs text-muted-foreground">{message ?? (status === "saving" ? "Saving…" : "Unsaved changes…")}</span>}
			</div>
			<div className="h-56 overflow-hidden rounded border border-gray-200 bg-white">
				<SpreadsheetGrid rowData={rowData} fieldMetadata={fieldMetadata} loading={false} columnOptions={{ extraColumns }} rowSelectionEnabled={false} />
			</div>
		</div>
	);
}
