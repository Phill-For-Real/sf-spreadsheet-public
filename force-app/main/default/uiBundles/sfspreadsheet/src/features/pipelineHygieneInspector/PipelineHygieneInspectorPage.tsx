import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Redo2, Undo2, CalendarCheck } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { StatusBar } from "../../components/StatusBar/StatusBar";
import { SpreadsheetGrid, type SpreadsheetRowData } from "../../components/SpreadsheetGrid/SpreadsheetGrid";
import { buildRuleFlagsColumn } from "../../components/SpreadsheetGrid/gridColumnBuilder";
import { MockModeBanner } from "../../components/layout/MockModeBanner";
import { isMockModeActive } from "../../data/repositories/createRepository";
import { getOpportunityRepository } from "../../data/repositories/createOpportunityRepository";
import { useDraftStore } from "../../editing/draftStore";
import { useAutosave } from "../../hooks/useAutosave";
import { evaluateRules } from "../../editing/rowRules";
import {
	PIPELINE_HYGIENE_RULES,
	type PipelineHygieneRow,
} from "../../editing/pipelineHygieneRules";
import { applyBulkEdit } from "../../editing/commands";
import type { FieldKey, FieldMetadata, LoadedRecord } from "../../types/record";
import type { RecordChange } from "../../types/recordRepository";

const OPPORTUNITY_OBJECT = "Opportunity";

/**
 * Converts a LoadedRecord to a PipelineHygieneRow using current draft values
 * where available, falling back to loaded values.
 */
function buildRuleRow(
	record: LoadedRecord,
	getCellValue: (key: FieldKey) => { value: unknown },
): PipelineHygieneRow {
	return {
		objectApiName: OPPORTUNITY_OBJECT,
		recordId: record.key.recordId,
		nextStep: getCellValue({
			objectApiName: OPPORTUNITY_OBJECT,
			recordId: record.key.recordId,
			fieldApiName: "NextStep",
		}).value as string | null | undefined,
		stageName: getCellValue({
			objectApiName: OPPORTUNITY_OBJECT,
			recordId: record.key.recordId,
			fieldApiName: "StageName",
		}).value as string | null | undefined,
		closeDate: getCellValue({
			objectApiName: OPPORTUNITY_OBJECT,
			recordId: record.key.recordId,
			fieldApiName: "CloseDate",
		}).value as string | null | undefined,
		lastModifiedDate: record.lastModifiedDate,
	};
}

export default function PipelineHygieneInspectorPage() {
	const [records, setRecords] = useState<LoadedRecord[]>([]);
	const [fieldMetadata, setFieldMetadata] = useState<FieldMetadata[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [selectedRows, setSelectedRows] = useState<SpreadsheetRowData[]>([]);

	const repository = useMemo(() => getOpportunityRepository(), []);
	const mockMode = isMockModeActive();

	// Re-evaluate violations whenever drafts change. Only this selector
	// subscription should trigger a re-render — every other store access in
	// this component goes through the stable useDraftStore.getState() static
	// accessor instead of the bare hook, so those calls never themselves
	// cause (or depend on) a re-render.
	const drafts = useDraftStore((s) => s.drafts);
	const violationsByRecordId = useMemo(() => {
		const { getCellValue } = useDraftStore.getState();
		const ruleRows = records.map((record) => buildRuleRow(record, getCellValue));
		return evaluateRules(ruleRows, PIPELINE_HYGIENE_RULES, (row) => row.recordId);
	}, [records, drafts]);

	// Load Opportunity data on mount
	useEffect(() => {
		let isMounted = true;
		setLoading(true);
		setError(null);

		(async () => {
			try {
				// Clear drafts from previous sessions
				useDraftStore.getState().discardAll();

				// Load Opportunities and metadata
				const [pageResult, metadata] = await Promise.all([
					repository.loadPage({
						fields: ["Name", "NextStep", "StageName", "CloseDate", "Amount", "Probability"],
						first: 100,
					}),
					repository.getFieldMetadata(["Name", "NextStep", "StageName", "CloseDate", "Amount", "Probability"]),
				]);

				if (!isMounted) return;

				setRecords(pageResult.records);
				setFieldMetadata(metadata);

				// Load into draft store
				useDraftStore.getState().loadRecords(pageResult.records);
				useDraftStore.getState().setFieldMetadata(OPPORTUNITY_OBJECT, metadata);
			} catch (err) {
				if (isMounted) {
					setError(
						err instanceof Error ? err.message : "Failed to load Opportunities",
					);
				}
			} finally {
				if (isMounted) {
					setLoading(false);
				}
			}
		})();

		return () => {
			isMounted = false;
		};
	}, [repository]);

	// Build grid row data
	const rowData: SpreadsheetRowData[] = useMemo(
		() =>
			records.map((record) => ({
				objectApiName: OPPORTUNITY_OBJECT,
				recordId: record.key.recordId,
			})),
		[records],
	);

	// Resolve violations for a given grid row
	const getViolationsForRow = useCallback(
		(row: SpreadsheetRowData) => violationsByRecordId.get(row.recordId) ?? [],
		[violationsByRecordId],
	);

	// Autosave hook
	const saveChanges = useCallback(async () => {
		const state = useDraftStore.getState();
		const drafts = Array.from(state.drafts.values());

		if (drafts.length === 0) {
			return { successes: [], failures: [] };
		}

		// Group drafts by recordId
		const changesByRecordId = new Map<string, RecordChange>();
		for (const draft of drafts) {
			const existing = changesByRecordId.get(draft.key.recordId) || {
				recordId: draft.key.recordId,
				fields: {},
				baselineLastModifiedDate: records.find(
					(r) => r.key.recordId === draft.key.recordId,
				)?.lastModifiedDate,
			};
			existing.fields[draft.key.fieldApiName] = draft.newValue;
			changesByRecordId.set(draft.key.recordId, existing);
		}

		const changes = Array.from(changesByRecordId.values());

		try {
			const result = await repository.updateRecords(changes);
			if (result.successes.length > 0) {
				state.markSaved(result.successes, result.refreshedRecords);
			}
			return {
				successes: result.successes,
				failures: result.failures,
			};
		} catch (err) {
			return {
				successes: [],
				failures: records.map((r) => ({
					recordId: r.key.recordId,
					message: err instanceof Error ? err.message : "Save failed",
				})),
			};
		}
	}, [records, repository]);

	const modifiedRecordCount = useDraftStore(
		useCallback((state) => state.modifiedRecordCount(), []),
	);
	const { status: saveStatus, message: saveMessage } = useAutosave({
		draftCount: modifiedRecordCount,
		save: saveChanges,
	});

	// Push close dates handler
	const handlePushCloseDates = useCallback(() => {
		const edits: { key: FieldKey; value: unknown }[] = [];
		const today = new Date();
		const futureDate = new Date(today);
		futureDate.setDate(futureDate.getDate() + 30);
		const futureIsoDate = futureDate.toISOString().split("T")[0];

		for (const selectedRow of selectedRows) {
			const violations = violationsByRecordId.get(selectedRow.recordId) ?? [];

			// Only push for rows with stale close date violation
			const hasStaleCloseDate = violations.some(
				(v) => v.ruleId === "stale-close-date",
			);
			if (!hasStaleCloseDate) continue;

			edits.push({
				key: {
					objectApiName: OPPORTUNITY_OBJECT,
					recordId: selectedRow.recordId,
					fieldApiName: "CloseDate",
				},
				value: futureIsoDate,
			});
		}

		if (edits.length > 0) {
			applyBulkEdit(edits, "Push close dates");
		}
	}, [selectedRows, violationsByRecordId]);

	// Undo/redo handlers
	const canUndo = useDraftStore((s) => s.canUndo());
	const canRedo = useDraftStore((s) => s.canRedo());
	const handleUndo = useCallback(() => useDraftStore.getState().undo(), []);
	const handleRedo = useCallback(() => useDraftStore.getState().redo(), []);

	return (
		<div className="flex h-[calc(100vh-4rem)] flex-col bg-white">
			{mockMode && <MockModeBanner />}

			{/* Header */}
			<div className="border-b border-gray-200 p-4">
				<div className="flex items-center justify-between">
					<div className="flex items-center gap-2">
						<h1 className="text-2xl font-bold text-gray-900">
							Pipeline Hygiene Inspector
						</h1>
					</div>
				</div>
				<p className="text-sm text-gray-600 mt-1">
					Find stale Opportunities, missing next steps, and data quality issues
				</p>
			</div>

			{/* Toolbar */}
			<div className="border-b border-gray-200 bg-gray-50 p-3 flex items-center gap-2">
				<Button
					variant="outline"
					size="sm"
					onClick={handleUndo}
					disabled={!canUndo}
					title="Undo (Cmd+Z)"
				>
					<Undo2 className="w-4 h-4" />
				</Button>
				<Button
					variant="outline"
					size="sm"
					onClick={handleRedo}
					disabled={!canRedo}
					title="Redo (Cmd+Shift+Z)"
				>
					<Redo2 className="w-4 h-4" />
				</Button>

				<div className="border-l border-gray-300 h-6" />

				<Button
					variant="outline"
					size="sm"
					onClick={handlePushCloseDates}
					disabled={selectedRows.length === 0}
					className="gap-2"
					title="Push stale close dates to Today + 30 days for selected rows"
				>
					<CalendarCheck className="w-4 h-4" />
					Push Close Dates to Today+30
				</Button>

				<div className="flex-1" />

				{saveStatus !== "idle" && (
					<div className="flex items-center gap-2 text-sm">
						{saveStatus === "pending" && (
							<>
								<div className="w-2 h-2 bg-yellow-500 rounded-full" />
								<span className="text-gray-600">Pending...</span>
							</>
						)}
						{saveStatus === "saving" && (
							<>
								<div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
								<span className="text-gray-600">Saving...</span>
							</>
						)}
						{saveStatus === "success" && (
							<>
								<div className="w-2 h-2 bg-green-500 rounded-full" />
								<span className="text-green-700">{saveMessage}</span>
							</>
						)}
						{saveStatus === "error" && (
							<>
								<div className="w-2 h-2 bg-red-500 rounded-full" />
								<span className="text-red-700">{saveMessage}</span>
							</>
						)}
					</div>
				)}
			</div>

			{/* Error state */}
			{error && (
				<Alert variant="destructive" className="m-4">
					<AlertCircle className="h-4 w-4" />
					<AlertTitle>Error loading Opportunities</AlertTitle>
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			)}

			{/* Grid */}
			<div className="flex-1 overflow-hidden">
				<SpreadsheetGrid
					rowData={rowData}
					fieldMetadata={fieldMetadata}
					loading={loading}
					columnOptions={{
						extraColumns: [buildRuleFlagsColumn(getViolationsForRow)],
					}}
					onSelectionChanged={setSelectedRows}
				/>
			</div>

			{/* Status bar */}
			<StatusBar
				loadedCount={records.length}
				selectedCellCount={selectedRows.length}
				modifiedRecordCount={modifiedRecordCount}
				errorCount={useDraftStore((s) => s.errorCount())}
				lastRefreshedAt={null}
				saveStatus={saveStatus}
				saveMessage={saveMessage}
			/>
		</div>
	);
}
