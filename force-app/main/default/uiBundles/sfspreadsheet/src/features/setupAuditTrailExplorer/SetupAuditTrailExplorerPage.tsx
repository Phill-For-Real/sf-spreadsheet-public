import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import type { ColDef, GridApi } from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { ensureGridModulesRegistered } from "../../components/SpreadsheetGrid/gridSetup";
import { spreadsheetGridTheme } from "../../components/SpreadsheetGrid/gridTheme";
import { getSetupAuditTrail, type SetupAuditTrailRecord } from "../../data/setupAuditTrailService";

// Register AG Grid modules once
ensureGridModulesRegistered();

/**
 * SetupAuditTrailExplorerPage displays a searchable, filterable grid of Setup
 * Audit Trail entries. This is a read-only governance/audit page that shows
 * historical setup changes made to the Salesforce org.
 */
export default function SetupAuditTrailExplorerPage() {
	const [rows, setRows] = useState<SetupAuditTrailRecord[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [searchTerm, setSearchTerm] = useState("");
	const gridApiRef = useRef<GridApi | null>(null);

	// Column definitions for the audit trail grid
	const columnDefs: ColDef<SetupAuditTrailRecord>[] = useMemo(
		() => [
			{
				field: "createdDate",
				headerName: "Date",
				width: 180,
				sort: "desc", // Default sort descending
				filter: true,
				valueFormatter: (params) => {
					if (!params.value) return "";
					try {
						return new Date(params.value).toLocaleString();
					} catch {
						return params.value;
					}
				},
			},
			{
				field: "createdByName",
				headerName: "User",
				width: 150,
				filter: true,
				valueFormatter: (params) => params.value || "(System)",
			},
			{
				field: "action",
				headerName: "Action",
				width: 150,
				filter: true,
			},
			{
				field: "section",
				headerName: "Section",
				width: 150,
				filter: true,
			},
			{
				field: "display",
				headerName: "Description",
				flex: 1,
				minWidth: 250,
				filter: true,
				wrapText: true,
				autoHeight: false,
			},
		],
		[],
	);

	// Load audit trail data on mount
	useEffect(() => {
		let isMounted = true;

		(async () => {
			try {
				const data = await getSetupAuditTrail();
				if (isMounted) {
					setRows(data);
					setLoading(false);
				}
			} catch (err) {
				if (isMounted) {
					setError(
						err instanceof Error
							? err.message
							: "Failed to load Setup Audit Trail",
					);
					setLoading(false);
				}
			}
		})();

		return () => {
			isMounted = false;
		};
	}, []);

	// Handle grid ready to capture the API
	const handleGridReady = useCallback((event: { api: GridApi }) => {
		gridApiRef.current = event.api;
	}, []);

	// Handle search input changes - use AG Grid 36.x Quick Filter API
	const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
		const value = e.target.value;
		setSearchTerm(value);
		if (gridApiRef.current) {
			gridApiRef.current.setGridOption("quickFilterText", value);
		}
	}, []);

	return (
		<div className="flex h-[calc(100vh-4rem)] flex-col bg-white">
			{/* Header */}
			<div className="border-b border-gray-200 p-4">
				<div className="flex items-center justify-between">
					<div>
						<h1 className="text-2xl font-bold text-gray-900">
							Setup Audit Trail Explorer
						</h1>
						<p className="text-sm text-gray-600 mt-1">
							Search and filter setup changes across your Salesforce org
						</p>
					</div>
				</div>
			</div>

			{/* Search toolbar */}
			<div className="border-b border-gray-200 bg-gray-50 p-3">
				<input
					type="text"
					placeholder="Search all columns..."
					value={searchTerm}
					onChange={handleSearchChange}
					className="px-3 py-2 border border-gray-300 rounded-md text-sm w-64 focus:outline-none focus:ring-2 focus:ring-blue-500"
				/>
			</div>

			{/* Error state */}
			{error && (
				<Alert variant="destructive" className="m-4">
					<AlertCircle className="h-4 w-4" />
					<AlertTitle>Error loading Setup Audit Trail</AlertTitle>
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			)}

			{/* Grid container */}
			<div className="flex-1 overflow-hidden">
				{loading ? (
					<div className="flex items-center justify-center h-full">
						<div className="text-gray-500">Loading Setup Audit Trail...</div>
					</div>
				) : (
					<AgGridReact
						columnDefs={columnDefs}
						rowData={rows}
						theme={spreadsheetGridTheme}
						onGridReady={handleGridReady}
						pagination={false}
						quickFilterMatcher={(quickFilterParts, rowQuickFilterAggregateText) => {
							// This allows AG Grid's Quick Filter to search across all text fields
							return quickFilterParts.every((part) =>
								rowQuickFilterAggregateText.indexOf(part) >= 0,
							);
						}}
						defaultColDef={{
							sortable: true,
							resizable: true,
						}}
					/>
				)}
			</div>
		</div>
	);
}
