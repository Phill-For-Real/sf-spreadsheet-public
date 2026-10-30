import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AgGridReact } from "ag-grid-react";
import type { ColDef, GridApi, GridReadyEvent } from "ag-grid-community";
import { Button } from "../../components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogDescription,
	DialogFooter,
} from "../../components/ui/dialog";
import { Switch } from "../../components/ui/switch";
import { Label } from "../../components/ui/label";
import { ensureGridModulesRegistered } from "../../components/SpreadsheetGrid/gridSetup";
import { spreadsheetGridTheme } from "../../components/SpreadsheetGrid/gridTheme";
import { ProgressBarCell } from "./ProgressBarCell";
import { fetchUnifiedJobs, abortJob, type UnifiedJobRecord } from "../../data/asyncJobService";

ensureGridModulesRegistered();

const POLLING_INTERVAL_MS = 10000; // 10 seconds

export default function AsyncApexCommandCenterPage() {
	const [rowData, setRowData] = useState<UnifiedJobRecord[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [liveRefreshEnabled, setLiveRefreshEnabled] = useState(false);
	const [aborting, setAborting] = useState(false);
	const [jobPendingAbort, setJobPendingAbort] = useState<UnifiedJobRecord | null>(null);

	const gridApiRef = useRef<GridApi<UnifiedJobRecord> | null>(null);
	const pollingIntervalRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

	// Load jobs on component mount
	useEffect(() => {
		const loadJobs = async () => {
			try {
				setLoading(true);
				setError(null);
				const jobs = await fetchUnifiedJobs();
				setRowData(jobs);
			} catch (err) {
				setError(err instanceof Error ? err.message : "Failed to load jobs");
				setRowData([]);
			} finally {
				setLoading(false);
			}
		};

		void loadJobs();
	}, []);

	// Set up polling interval for live refresh
	useEffect(() => {
		if (!liveRefreshEnabled) {
			// Clear any existing interval if turning off
			if (pollingIntervalRef.current !== undefined) {
				clearInterval(pollingIntervalRef.current);
				pollingIntervalRef.current = undefined;
			}
			return;
		}

		// Start polling if turning on
		const poll = async () => {
			try {
				const jobs = await fetchUnifiedJobs();
				setRowData(jobs);
			} catch (err) {
				// Silently ignore polling errors — don't show error state on every poll
				console.error("Live refresh failed:", err);
			}
		};

		// Poll immediately on first enable
		void poll();

		// Then set up the interval
		pollingIntervalRef.current = setInterval(() => {
			void poll();
		}, POLLING_INTERVAL_MS);

		// Cleanup: clear interval when toggling off or on unmount
		return () => {
			if (pollingIntervalRef.current !== undefined) {
				clearInterval(pollingIntervalRef.current);
				pollingIntervalRef.current = undefined;
			}
		};
	}, [liveRefreshEnabled]);

	// Cleanup interval on unmount (double safety)
	useEffect(() => {
		return () => {
			if (pollingIntervalRef.current !== undefined) {
				clearInterval(pollingIntervalRef.current);
				pollingIntervalRef.current = undefined;
			}
		};
	}, []);

	const handleAbortClick = useCallback((job: UnifiedJobRecord) => {
		if (job.abortable) {
			setJobPendingAbort(job);
		}
	}, []);

	const handleConfirmAbort = useCallback(async () => {
		if (!jobPendingAbort) return;

		try {
			setAborting(true);
			await abortJob(jobPendingAbort.id, jobPendingAbort.jobType);

			// Refresh the grid data immediately after successful abort
			try {
				const updatedJobs = await fetchUnifiedJobs();
				setRowData(updatedJobs);
			} catch (err) {
				console.error("Failed to refresh after abort:", err);
				// Still close the dialog even if refresh fails
			}

			setJobPendingAbort(null);
		} catch (err) {
			const message = err instanceof Error ? err.message : "Failed to abort job";
			console.error("Abort failed:", message);
			alert(`Failed to abort job: ${message}`);
		} finally {
			setAborting(false);
		}
	}, [jobPendingAbort]);

	const ActionCell = useCallback(
		(params: { data?: UnifiedJobRecord }) => {
			const job = params.data;
			if (!job) return null;

			return (
				<Button
					variant={job.abortable ? "destructive" : "outline"}
					size="sm"
					disabled={!job.abortable}
					onClick={() => handleAbortClick(job)}
				>
					Abort
				</Button>
			);
		},
		[handleAbortClick],
	);

	const columnDefs: ColDef<UnifiedJobRecord>[] = useMemo(
		() => [
			{ field: "jobType", headerName: "Job Type", width: 120, filter: true },
			{ field: "jobName", headerName: "Job Name", width: 150, filter: true },
			{ field: "status", headerName: "Status", width: 120, filter: true },
			{ field: "createdDate", headerName: "Submitted Date", width: 160 },
			{ field: "createdByName", headerName: "Submitted By", width: 150 },
			{ field: "totalJobItems", headerName: "Total Batches", width: 120, type: "numericColumn" },
			{ field: "jobItemsProcessed", headerName: "Batches Processed", width: 150, type: "numericColumn" },
			{ field: "numberOfErrors", headerName: "Errors", width: 100, type: "numericColumn" },
			{
				headerName: "Progress",
				width: 200,
				cellRenderer: ProgressBarCell,
				sortable: false,
				filter: false,
			},
			{
				headerName: "Action",
				width: 100,
				cellRenderer: ActionCell,
				sortable: false,
				filter: false,
			},
		],
		[ActionCell],
	);

	const handleGridReady = useCallback((event: GridReadyEvent<UnifiedJobRecord>) => {
		gridApiRef.current = event.api;
	}, []);

	return (
		<div className="flex h-[calc(100vh-4rem)] flex-col bg-white">
			{/* Toolbar */}
			<div className="border-b border-gray-200 bg-gray-50 px-4 py-3">
				<div className="flex items-center justify-between">
					<h1 className="text-lg font-semibold">Async Apex Command Center</h1>
					<div className="flex items-center gap-4">
						<div className="flex items-center gap-2">
							<Switch
								id="live-refresh"
								checked={liveRefreshEnabled}
								onCheckedChange={setLiveRefreshEnabled}
								disabled={loading}
							/>
							<Label htmlFor="live-refresh" className="text-sm">
								Live Refresh
							</Label>
						</div>
						<Button variant="outline" size="sm" onClick={() => {
							void (async () => {
								try {
									setLoading(true);
									const jobs = await fetchUnifiedJobs();
									setRowData(jobs);
									setError(null);
								} catch (err) {
									setError(err instanceof Error ? err.message : "Failed to refresh");
								} finally {
									setLoading(false);
								}
							})();
						}}>
							Refresh
						</Button>
					</div>
				</div>
				{error && <div className="mt-2 text-sm text-red-600">{error}</div>}
			</div>

			{/* Grid */}
			<div className="flex-1 overflow-hidden">
				{loading && rowData.length === 0 ? (
					<div className="flex items-center justify-center p-8">
						<p className="text-gray-500">Loading jobs...</p>
					</div>
				) : (
					<div className="h-full w-full">
						<AgGridReact<UnifiedJobRecord>
							rowData={rowData}
							columnDefs={columnDefs}
							theme={spreadsheetGridTheme}
							onGridReady={handleGridReady}
							pagination
							paginationPageSize={25}
						/>
					</div>
				)}
			</div>

			{/* Abort Confirmation Dialog */}
			<Dialog open={jobPendingAbort !== null} onOpenChange={(open) => !open && setJobPendingAbort(null)}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Abort Job</DialogTitle>
						<DialogDescription>
							This will immediately abort the job "{jobPendingAbort?.jobName}" (ID: {jobPendingAbort?.id}). This action
							cannot be undone.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" onClick={() => setJobPendingAbort(null)} disabled={aborting}>
							Cancel
						</Button>
						<Button
							variant="destructive"
							onClick={() => void handleConfirmAbort()}
							disabled={aborting}
						>
							{aborting ? "Aborting..." : "Abort"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
