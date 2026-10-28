import { useEffect, useMemo, useState } from "react";
import type { ColDef } from "ag-grid-community";
import { AlertCircle, Loader } from "lucide-react";
import { MockModeBanner } from "../../components/layout/MockModeBanner";
import { SpreadsheetGrid, type SpreadsheetRowData } from "../../components/SpreadsheetGrid/SpreadsheetGrid";
import { useDraftStore } from "../../editing/draftStore";
import { computeRenewalWindow, type RenewalWindow } from "../../editing/renewalWindow";
import { useAutosave } from "../../hooks/useAutosave";
import { isMockModeActive } from "../../data/repositories/createRepository";
import { getAccountRepository } from "../../data/repositories/createAccountRepository";
import { getContractRepository } from "../../data/repositories/createContractRepository";
import type { RecordChange } from "../../types/recordRepository";
import type { FieldMetadata, FieldKey } from "../../types/record";

const OBJECT_API_NAME = "Contract";

/**
 * Renewal Forecast summary: one row per window with live count of Contracts in that window.
 */
interface RenewalForecastRow {
	window: RenewalWindow;
	count: number;
}

/**
 * Contract and Renewal Review page: displays Contracts in a grid with a Renewal Forecast
 * panel above it. The grid shows Status and EndDate as editable columns, plus a read-only
 * "Renewal Window" column computed live from draft EndDate values.
 */
export default function ContractRenewalReviewPage() {
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [fieldMetadata, setFieldMetadata] = useState<FieldMetadata[]>([]);
	const [accounts, setAccounts] = useState<{ id: string; name: string }[]>([]);
	const [renewalForecast, setRenewalForecast] = useState<RenewalForecastRow[]>([]);

	const draftCount = useDraftStore((s) => s.draftCount());
	const drafts = useDraftStore((s) => s.drafts);
	const records = useDraftStore((s) => s.records);
	const mockMode = isMockModeActive();

	// Initialize page: load Accounts, then Contracts and metadata
	useEffect(() => {
		(async () => {
			try {
				setLoading(true);
				setError(null);

				// Discard any prior drafts/edits
				useDraftStore.getState().discardAll();

				// Load Accounts to use as parent refs for Contracts
				const accountRepo = getAccountRepository();
				const accountPage = await accountRepo.loadPage({
					fields: ["Id", "Name"],
					first: 500,
				});
				const accountList = accountPage.records.map((r) => ({
					id: r.key.recordId,
					name: (r.fields.Name?.value as string) || "Unnamed Account",
				}));
				setAccounts(accountList);

				// Load Contracts using those real Account IDs
				const contractRepo = getContractRepository(accountList);
				const contractMetadata = await contractRepo.getFieldMetadata(["Status", "EndDate", "OwnerId", "LastModifiedDate"]);
				setFieldMetadata(contractMetadata);

				const contractPage = await contractRepo.loadPage({
					fields: ["Account.Name", "Status", "EndDate", "OwnerId", "LastModifiedDate"],
					first: 500,
				});

				useDraftStore.getState().loadRecords(contractPage.records);
				useDraftStore.getState().setFieldMetadata(OBJECT_API_NAME, contractMetadata);
			} catch (err) {
				const message = err instanceof Error ? err.message : String(err);
				setError(message);
				console.error("Failed to load contracts:", err);
			} finally {
				setLoading(false);
			}
		})();
	}, []);

	// Compute renewal forecast using useMemo to avoid setState in effect
	const renewalForecastMemo: RenewalForecastRow[] = useMemo(() => {
		const recordState = useDraftStore.getState().records;
		const windows: Record<RenewalWindow, number> = {
			Expired: 0,
			"0-30 days": 0,
			"31-90 days": 0,
			"91+ days": 0,
			"No End Date": 0,
		};

		for (const record of recordState.values()) {
			if (record.key.objectApiName !== OBJECT_API_NAME) continue;

			// Read the live EndDate value from draft store (or original if no draft)
			const key: FieldKey = {
				objectApiName: OBJECT_API_NAME,
				recordId: record.key.recordId,
				fieldApiName: "EndDate",
			};
			const cell = useDraftStore.getState().getCellValue(key);
			const endDate = (cell.value as string | null) ?? null;
			const window = computeRenewalWindow(endDate);
			windows[window]++;
		}

		const forecast: RenewalForecastRow[] = [
			{ window: "Expired", count: windows.Expired },
			{ window: "0-30 days", count: windows["0-30 days"] },
			{ window: "31-90 days", count: windows["31-90 days"] },
			{ window: "91+ days", count: windows["91+ days"] },
			{ window: "No End Date", count: windows["No End Date"] },
		];
		return forecast;
	}, [drafts, records]);

	// Set the state for rendering only if it changed
	useEffect(() => {
		setRenewalForecast(renewalForecastMemo);
	}, [renewalForecastMemo]);

	// Build extra "Renewal Window" column
	const extraColumns: ColDef<SpreadsheetRowData>[] = useMemo(
		() => [
			{
				colId: "renewal-window",
				headerName: "Renewal Window",
				editable: false,
				sortable: false,
				resizable: true,
				minWidth: 120,
				cellClass: "spreadsheet-cell--readonly",
				valueGetter: (params) => {
					if (params.data?.objectApiName !== OBJECT_API_NAME) return null;
					const key: FieldKey = {
						objectApiName: OBJECT_API_NAME,
						recordId: params.data.recordId,
						fieldApiName: "EndDate",
					};
					const cell = useDraftStore.getState().getCellValue(key);
					const endDate = (cell.value as string | null) ?? null;
					return computeRenewalWindow(endDate);
				},
			},
		],
		[]
	);

	// Autosave: build RecordChange[] from dirty drafts grouped by recordId
	const saveChanges = async () => {
		const changes: RecordChange[] = [];
		const recordIds = new Set<string>();

		for (const [, draft] of useDraftStore.getState().drafts.entries()) {
			recordIds.add(draft.key.recordId);
		}

		for (const recordId of recordIds) {
			const drafts = useDraftStore.getState().getRecordDrafts({ objectApiName: OBJECT_API_NAME, recordId });
			const fields: Record<string, unknown> = {};
			for (const draft of drafts) {
				fields[draft.key.fieldApiName] = draft.newValue;
			}
			changes.push({
				recordId,
				fields,
				baselineLastModifiedDate: records.get(`${OBJECT_API_NAME}:${recordId}`)?.lastModifiedDate,
			});
		}

		if (changes.length === 0) {
			return { successes: [], failures: [] };
		}

		const repo = getContractRepository(accounts);
		const result = await repo.updateRecords(changes);

		if (result.successes.length > 0) {
			useDraftStore.getState().markSaved(result.successes, result.refreshedRecords);
		}
		if (result.failures.length > 0) {
			for (const failure of result.failures) {
				useDraftStore.getState().setRowStatus(
					{ objectApiName: OBJECT_API_NAME, recordId: failure.recordId },
					{ status: "error", message: failure.message }
				);
			}
		}

		return {
			successes: result.successes,
			failures: result.failures,
		};
	};

	const autosave = useAutosave({
		draftCount,
		save: saveChanges,
	});

	const rowData: SpreadsheetRowData[] = useMemo(
		() =>
			Array.from(records.values())
				.filter((r) => r.key.objectApiName === OBJECT_API_NAME)
				.map((r) => ({ objectApiName: r.key.objectApiName, recordId: r.key.recordId })),
		[records]
	);

	return (
		<div className="flex h-[calc(100vh-4rem)] flex-col bg-gray-50">
			{mockMode && <MockModeBanner />}

			<div className="flex-1 overflow-auto p-4">
				<div className="max-w-full">
					{/* Page header */}
					<div className="mb-6">
						<h1 className="text-3xl font-bold text-gray-900">Contract and Renewal Review</h1>
						<p className="text-gray-600 mt-2">Review upcoming Contract renewals and manage renewal windows.</p>
					</div>

					{/* Autosave status indicator */}
					{autosave.status !== "idle" && (
						<div className="mb-4 p-3 rounded-lg bg-blue-50 border border-blue-200 text-sm text-blue-700">
							{autosave.status === "pending" && "Changes pending..."}
							{autosave.status === "saving" && "Saving changes..."}
							{autosave.status === "success" && autosave.message}
							{autosave.status === "error" && (
								<div className="flex items-center gap-2 text-red-700">
									<AlertCircle className="w-4 h-4" />
									{autosave.message}
								</div>
							)}
						</div>
					)}

					{/* Loading state */}
					{loading && (
						<div className="flex items-center justify-center h-64 bg-white rounded-lg border border-gray-200">
							<div className="flex flex-col items-center gap-3">
								<Loader className="w-8 h-8 text-blue-600 animate-spin" />
								<p className="text-gray-600">Loading contracts...</p>
							</div>
						</div>
					)}

					{/* Error state */}
					{error && (
						<div className="mb-4 p-4 rounded-lg bg-red-50 border border-red-200">
							<div className="flex items-center gap-3 text-red-700">
								<AlertCircle className="w-5 h-5 flex-shrink-0" />
								<div>
									<p className="font-semibold">Failed to load contracts</p>
									<p className="text-sm mt-1">{error}</p>
								</div>
							</div>
						</div>
					)}

					{/* Renewal Forecast summary panel */}
					{!loading && !error && renewalForecast.length > 0 && (
						<div className="mb-6 p-4 bg-white rounded-lg border border-gray-200 shadow-sm">
							<h2 className="text-lg font-semibold text-gray-900 mb-4">Renewal Forecast</h2>
							<div className="grid grid-cols-5 gap-4">
								{renewalForecast.map((row) => (
									<div key={row.window} className="flex flex-col">
										<p className="text-sm text-gray-600 mb-1">{row.window}</p>
										<p className="text-2xl font-bold text-gray-900">{row.count}</p>
									</div>
								))}
							</div>
						</div>
					)}

					{/* Grid */}
					{!loading && !error && (
						<div className="h-[600px] bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
							<SpreadsheetGrid
								rowData={rowData}
								fieldMetadata={fieldMetadata}
								loading={loading}
								columnOptions={{
									extraColumns,
									overridesByField: {
										EndDate: { resizable: true },
										Status: { resizable: true },
									},
								}}
							/>
						</div>
					)}
				</div>
			</div>
		</div>
	);
}
