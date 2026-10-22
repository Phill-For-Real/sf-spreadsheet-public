import { useCallback, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { AlertCircle } from "lucide-react";
import { SpreadsheetGrid } from "../components/SpreadsheetGrid/SpreadsheetGrid";
import type { SpreadsheetRowData } from "../components/SpreadsheetGrid/gridColumnBuilder";
import { SpreadsheetToolbar } from "../components/SpreadsheetToolbar/SpreadsheetToolbar";
import { StatusBar } from "../components/StatusBar/StatusBar";
import { ValidationSummary } from "../components/ValidationSummary/ValidationSummary";
import { Alert, AlertDescription, AlertTitle } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { useSpreadsheetData } from "../hooks/spreadsheet/useSpreadsheetData";
import { useAutosave } from "../hooks/useAutosave";
import { useDraftStore } from "../editing/draftStore";
import { saveChanges } from "../editing/saveCoordinator";
import { buildCsvExport, downloadCsv } from "../editing/csvExport";
import type { ClipboardFeedback } from "../hooks/spreadsheet/useGridClipboard";
import type { RecordRepository } from "../types/query";

export interface SpreadsheetWorkbenchProps {
	objectApiName: string;
	repository: RecordRepository;
}

/**
 * The reusable spreadsheet view: loads one Salesforce object's records
 * through `RecordRepository`, renders them in the AG Grid-backed editing
 * surface, and wires up toolbar/status bar/save/validation. Both the
 * Opportunities and Accounts pages (`features/opportunities`,
 * `features/accounts`) are thin wrappers around this component so the
 * editing engine, grid, and save flow are implemented exactly once.
 */
export function SpreadsheetWorkbench({ objectApiName, repository }: SpreadsheetWorkbenchProps) {
	const { records, fieldMetadata, loading, loadingMore, error, hasNextPage, totalCount, lastRefreshedAt, loadMore, refresh } =
		useSpreadsheetData(repository, objectApiName);

	const [visibleFields, setVisibleFields] = useState<Set<string> | null>(null);
	const [searchTerm, setSearchTerm] = useState("");
	const [selectedCellCount, setSelectedCellCount] = useState(0);
	const [clipboardFeedback, setClipboardFeedback] = useState<ClipboardFeedback | null>(null);

	const effectiveVisibleFields = useMemo(
		() => visibleFields ?? new Set(fieldMetadata.map((f) => f.fieldApiName)),
		[visibleFields, fieldMetadata],
	);

	const { modifiedRecordCount, errorCount, canUndo, canRedo } = useDraftStore(
		useShallow((s) => ({
			modifiedRecordCount: s.modifiedRecordCount(),
			errorCount: s.errorCount(),
			canUndo: s.canUndo(),
			canRedo: s.canRedo(),
		})),
	);

	const invalidDrafts = useDraftStore(
		useShallow((s) => Array.from(s.drafts.values()).filter((d) => d.validationErrors.length > 0)),
	);

	const rowData: SpreadsheetRowData[] = useMemo(() => {
		const term = searchTerm.trim().toLowerCase();
		const base = records.map((r) => ({ objectApiName: r.key.objectApiName, recordId: r.key.recordId }));
		if (!term) return base;

		const store = useDraftStore.getState();
		return base.filter((row) =>
			fieldMetadata.some((field) => {
				const cell = store.getCellValue({ objectApiName: row.objectApiName, recordId: row.recordId, fieldApiName: field.fieldApiName });
				const text = cell.displayValue ?? (cell.value === null || cell.value === undefined ? "" : String(cell.value));
				return text.toLowerCase().includes(term);
			}),
		);
	}, [records, searchTerm, fieldMetadata]);

	const visibleMetadata = useMemo(
		() => fieldMetadata.filter((f) => effectiveVisibleFields.has(f.fieldApiName)),
		[fieldMetadata, effectiveVisibleFields],
	);

	const handleToggleFieldVisibility = useCallback(
		(fieldApiName: string) => {
			setVisibleFields((prev) => {
				const base = prev ?? new Set(fieldMetadata.map((f) => f.fieldApiName));
				const next = new Set(base);
				if (next.has(fieldApiName)) next.delete(fieldApiName);
				else next.add(fieldApiName);
				return next;
			});
		},
		[fieldMetadata],
	);

	const handleUndo = useCallback(() => useDraftStore.getState().undo(), []);
	const handleRedo = useCallback(() => useDraftStore.getState().redo(), []);
	const handleDiscard = useCallback(() => useDraftStore.getState().discardAll(), []);

	const save = useCallback(() => saveChanges(repository), [repository]);
	const { status: saveStatus, message: saveMessage } = useAutosave({ draftCount: modifiedRecordCount, save });

	const handleExportCsv = useCallback(() => {
		const csv = buildCsvExport(records, visibleMetadata);
		downloadCsv(`${objectApiName}-export-${new Date().toISOString().slice(0, 10)}.csv`, csv);
	}, [records, visibleMetadata, objectApiName]);

	const handleRefresh = useCallback(() => {
		void refresh();
	}, [refresh]);

	return (
		<div className="flex h-full flex-col">
			<SpreadsheetToolbar
				fieldMetadata={fieldMetadata}
				visibleFields={effectiveVisibleFields}
				onToggleFieldVisibility={handleToggleFieldVisibility}
				searchTerm={searchTerm}
				onSearchTermChange={setSearchTerm}
				recordCount={rowData.length}
				modifiedRecordCount={modifiedRecordCount}
				errorCount={errorCount}
				canUndo={canUndo}
				canRedo={canRedo}
				onUndo={handleUndo}
				onRedo={handleRedo}
				onDiscard={handleDiscard}
				onRefresh={handleRefresh}
				onExportCsv={handleExportCsv}
				isRefreshing={loading}
			/>

			{invalidDrafts.length > 0 && (
				<div className="px-3 pt-2">
					<ValidationSummary invalidDrafts={invalidDrafts} />
				</div>
			)}

			{clipboardFeedback && (
				<div className="px-3 pt-2">
					<Alert variant={clipboardFeedback.type === "paste-rejections" ? "default" : "destructive"}>
						<AlertCircle />
						<AlertTitle>{clipboardFeedback.message}</AlertTitle>
						{clipboardFeedback.rejections && (
							<AlertDescription>
								<ul className="mt-1 max-h-32 space-y-0.5 overflow-y-auto">
									{clipboardFeedback.rejections.slice(0, 10).map((r, i) => (
										<li key={i}>
											Row {r.rowIndex + 1}, {r.fieldApiName}: {r.reason}
										</li>
									))}
								</ul>
							</AlertDescription>
						)}
						<Button variant="ghost" size="sm" className="mt-1" onClick={() => setClipboardFeedback(null)}>
							Dismiss
						</Button>
					</Alert>
				</div>
			)}

			{error && (
				<div className="px-3 pt-2">
					<Alert variant="destructive" role="alert">
						<AlertCircle />
						<AlertTitle>Failed to load {objectApiName} records</AlertTitle>
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				</div>
			)}

			<div className="min-h-0 flex-1 px-3 py-2">
				<SpreadsheetGrid
					rowData={rowData}
					fieldMetadata={visibleMetadata}
					loading={loading}
					onSelectionStats={({ selectedCellCount: count }) => setSelectedCellCount(count)}
					onClipboardFeedback={setClipboardFeedback}
				/>
			</div>

			{hasNextPage && (
				<div className="flex justify-center border-t border-gray-100 py-2">
					<Button variant="outline" size="sm" onClick={() => void loadMore()} disabled={loadingMore}>
						{loadingMore ? "Loading more…" : "Load More"}
					</Button>
				</div>
			)}

			<StatusBar
				loadedCount={rowData.length}
				totalCount={totalCount}
				selectedCellCount={selectedCellCount}
				modifiedRecordCount={modifiedRecordCount}
				errorCount={errorCount}
				lastRefreshedAt={lastRefreshedAt}
				saveStatus={saveStatus}
				saveMessage={saveMessage}
			/>
		</div>
	);
}
