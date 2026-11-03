import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { SpreadsheetGrid, type SpreadsheetRowData } from "../../components/SpreadsheetGrid/SpreadsheetGrid";
import { MockModeBanner } from "../../components/layout/MockModeBanner";
import { useDraftStore } from "../../editing/draftStore";
import { useAutosave } from "../../hooks/useAutosave";
import { isMockModeActive } from "../../data/repositories/createRepository";
import { getOpportunityRepository } from "../../data/repositories/createOpportunityRepository";
import type { FieldMetadata, LoadedRecord } from "../../types/record";
import type { RecordChange } from "../../types/recordRepository";

/**
 * Computes projected revenue (sum of Amount * Probability/100) for a set of
 * Opportunities, reading field values either from the original records or from
 * the draft store. Exported as a standalone function for testability.
 */
export function computeProjectedRevenue(records: LoadedRecord[], useDrafts: boolean): number {
	const store = useDraftStore.getState();
	let total = 0;
	for (const record of records) {
		let amount: unknown;
		let probability: unknown;

		if (useDrafts) {
			amount = store.getCellValue({ objectApiName: "Opportunity", recordId: record.key.recordId, fieldApiName: "Amount" }).value;
			probability = store.getCellValue({ objectApiName: "Opportunity", recordId: record.key.recordId, fieldApiName: "Probability" }).value;
		} else {
			amount = record.fields.Amount?.value;
			probability = record.fields.Probability?.value;
		}

		const amountNum = Number(amount) || 0;
		const probabilityNum = Number(probability) || 0;
		total += (amountNum * probabilityNum) / 100;
	}
	return total;
}

export function ForecastAdjustmentStudioPage() {
	const [records, setRecords] = useState<LoadedRecord[]>([]);
	const [fieldMetadata, setFieldMetadata] = useState<FieldMetadata[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const draftCount = useDraftStore((s) => s.draftCount());
	const mockMode = isMockModeActive();
	useDraftStore((s) => s.drafts);

	// Load Opportunities and field metadata on mount
	useEffect(() => {
		async function loadData() {
			setLoading(true);
			setError(null);
			try {
				const repo = getOpportunityRepository();

				// Clear any stray drafts from a previous visit
				useDraftStore.getState().discardAll();

				// Load opportunities and metadata in parallel
				const [pageResult, metadata] = await Promise.all([
					repo.loadPage({
						fields: ["Name", "Account.Name", "StageName", "Amount", "CloseDate", "Probability", "NextStep", "Owner.Name"],
						first: 100,
					}),
					repo.getFieldMetadata(["Name", "StageName", "Amount", "CloseDate", "Probability", "NextStep"]),
				]);

				// Store records and metadata in draft store and component state
				useDraftStore.getState().loadRecords(pageResult.records);
				useDraftStore.getState().setFieldMetadata("Opportunity", metadata);
				setRecords(pageResult.records);
				setFieldMetadata(metadata);
			} catch (err) {
				setError(err instanceof Error ? err.message : "Failed to load data");
			} finally {
				setLoading(false);
			}
		}

		loadData();
	}, []);

	// Build row data for the grid
	const rowData: SpreadsheetRowData[] = useMemo(
		() => records.map((r) => ({ objectApiName: "Opportunity", recordId: r.key.recordId })),
		[records],
	);

	// Compute projected revenue (committed and draft)
	const committedRevenue = useMemo(() => computeProjectedRevenue(records, false), [records]);
	const draftRevenue = useMemo(() => computeProjectedRevenue(records, true), [records]);

	// Save function for autosave
	const save = useCallback(async () => {
		const store = useDraftStore.getState();
		const draftsMap = store.drafts;

		if (draftsMap.size === 0) {
			return { successes: [], failures: [] };
		}

		// Group drafts by recordId to build RecordChange[]
		const changesByRecordId = new Map<string, RecordChange>();
		for (const draft of draftsMap.values()) {
			if (!changesByRecordId.has(draft.key.recordId)) {
				changesByRecordId.set(draft.key.recordId, {
					recordId: draft.key.recordId,
					fields: {},
				});
			}
			const change = changesByRecordId.get(draft.key.recordId)!;
			change.fields[draft.key.fieldApiName] = draft.newValue;
		}

		// Include lastModifiedDate from loaded records for concurrency detection
		for (const [recordId, change] of changesByRecordId.entries()) {
			const record = records.find((r) => r.key.recordId === recordId);
			if (record?.lastModifiedDate) {
				change.baselineLastModifiedDate = record.lastModifiedDate;
			}
		}

		const changes = Array.from(changesByRecordId.values());

		try {
			const repo = getOpportunityRepository();
			const result = await repo.updateRecords(changes);

			// Mark successful saves
			if (result.successes.length > 0) {
				store.markSaved(result.successes, result.refreshedRecords);
				// Update our records state with refreshed data
				const updatedRecords = records.map((r) => {
					const refreshed = result.refreshedRecords.find((rr) => rr.key.recordId === r.key.recordId);
					return refreshed || r;
				});
				setRecords(updatedRecords);
			}

			return {
				successes: result.successes,
				failures: result.failures,
			};
		} catch (err) {
			return {
				successes: [],
				failures: [{ recordId: "unknown", message: err instanceof Error ? err.message : "Save failed" }],
			};
		}
	}, [records]);

	const autosaveResult = useAutosave({ draftCount, save });

	return (
		<div className="flex h-[calc(100vh-4rem)] flex-col overflow-hidden">
			{mockMode && <MockModeBanner />}

			<div className="flex-1 flex flex-col overflow-hidden px-4 py-4">
				{/* Header and Summary */}
				<div className="mb-4">
					<h1 className="text-2xl font-bold mb-6">Forecast Adjustment Studio</h1>

					{/* Revenue Summary Cards */}
					<div className="grid grid-cols-2 gap-4 mb-6">
						<div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
							<div className="text-sm font-medium text-blue-900">Projected Revenue (Committed)</div>
							<div className="text-2xl font-bold text-blue-600 mt-2">
								{new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(committedRevenue)}
							</div>
							<div className="text-xs text-blue-700 mt-1">Original saved values</div>
						</div>
						<div className="bg-green-50 border border-green-200 rounded-lg p-4">
							<div className="text-sm font-medium text-green-900">Projected Revenue (Draft)</div>
							<div className="text-2xl font-bold text-green-600 mt-2">
								{new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(draftRevenue)}
							</div>
							<div className="text-xs text-green-700 mt-1">Including unsaved edits</div>
						</div>
					</div>

					{/* Impact summary */}
					{draftRevenue !== committedRevenue && (
						<div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4">
							<div className="text-sm text-amber-900">
								Impact: <span className="font-semibold">{new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(draftRevenue - committedRevenue)}</span>
							</div>
						</div>
					)}

					{/* Status bar */}
					{autosaveResult.status !== "idle" && (
						<div className={`flex items-center gap-2 text-sm py-2 px-3 rounded-md mb-4 ${autosaveResult.status === "saving" ? "bg-blue-50 text-blue-700" : autosaveResult.status === "success" ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
							{autosaveResult.status === "saving" && <Loader2 className="w-4 h-4 animate-spin" />}
							{autosaveResult.message}
						</div>
					)}

					{/* Error alert */}
					{error && (
						<Alert variant="destructive" className="mb-4">
							<AlertCircle className="h-4 w-4" />
							<AlertTitle>Error</AlertTitle>
							<AlertDescription>{error}</AlertDescription>
						</Alert>
					)}
				</div>

				{/* Grid */}
				{loading ? (
					<div className="flex items-center justify-center h-full">
						<div className="flex flex-col items-center gap-3">
							<Loader2 className="w-8 h-8 animate-spin text-gray-400" />
							<p className="text-gray-500">Loading Opportunities...</p>
						</div>
					</div>
				) : (
					<div className="flex-1 overflow-hidden">
						<SpreadsheetGrid rowData={rowData} fieldMetadata={fieldMetadata} loading={false} rowSelectionEnabled={false} />
					</div>
				)}
			</div>
		</div>
	);
}
