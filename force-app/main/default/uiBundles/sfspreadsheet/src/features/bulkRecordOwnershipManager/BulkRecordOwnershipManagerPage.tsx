import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GridApi } from "ag-grid-community";
import type { FieldMetadata } from "../../types/record";
import { useDraftStore } from "../../editing/draftStore";
import { getAccountRepository } from "../../data/repositories/createAccountRepository";
import { getOpportunityRepository } from "../../data/repositories/createOpportunityRepository";
import { getCaseRepository } from "../../data/repositories/createCaseRepository";
import { SpreadsheetGrid, type SpreadsheetRowData } from "../../components/SpreadsheetGrid/SpreadsheetGrid";
import type { BuildColumnDefsOptions } from "../../components/SpreadsheetGrid/gridColumnBuilder";

/**
 * Page component for Bulk Record Ownership Manager.
 * Loads Account, Opportunity, and Case records in one mixed grid, allows staging
 * ownership changes, and displays distribution previews (before/after).
 */
export function BulkRecordOwnershipManagerPage() {
	const gridApiRef = useRef<GridApi<SpreadsheetRowData> | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [rowData, setRowData] = useState<SpreadsheetRowData[]>([]);
	const [fieldMetadata, setFieldMetadataState] = useState<FieldMetadata[]>([]);
	const [selectedRows, setSelectedRows] = useState<SpreadsheetRowData[]>([]);
	const [targetOwner, setTargetOwner] = useState("");
	const [proposedOwners, setProposedOwners] = useState<Map<string, string>>(new Map());

	// Load all three record types on mount
	useEffect(() => {
		const loadData = async () => {
			try {
				setLoading(true);
				setError(null);

				// Discard any previous drafts
				useDraftStore.getState().discardAll();

				// Load Accounts
				const accountRepo = getAccountRepository();
				const accountsPage = await accountRepo.loadPage({
					fields: ["Name", "Industry", "Type", "Phone", "Website", "OwnerId", "Owner.Name"],
					first: 50,
				});
				const accountMetadata = await accountRepo.getFieldMetadata(["Name", "Industry", "Type", "Phone", "Website", "OwnerId"]);
				useDraftStore.getState().loadRecords(accountsPage.records);
				useDraftStore.getState().setFieldMetadata("Account", accountMetadata);

				// Load Opportunities
				const opportunityRepo = getOpportunityRepository();
				const opportunitiesPage = await opportunityRepo.loadPage({
					fields: ["Name", "Account.Name", "StageName", "Amount", "CloseDate", "Probability", "NextStep", "OwnerId", "Owner.Name"],
					first: 50,
				});
				const opportunityMetadata = await opportunityRepo.getFieldMetadata(["Name", "StageName", "Amount", "CloseDate", "Probability", "NextStep", "OwnerId"]);
				useDraftStore.getState().loadRecords(opportunitiesPage.records);
				useDraftStore.getState().setFieldMetadata("Opportunity", opportunityMetadata);

				// Load Cases (requires account IDs)
				const accountIds = accountsPage.records.map((r) => ({
					id: r.key.recordId,
					name: r.fields["Name"]?.value as string,
				}));
				const caseRepo = getCaseRepository(accountIds);
				const casesPage = await caseRepo.loadPage({
					fields: ["CaseNumber", "Subject", "Account.Name", "Status", "Priority", "Origin", "OwnerId", "Owner.Name"],
					first: 50,
				});
				const caseMetadata = await caseRepo.getFieldMetadata(["CaseNumber", "Subject", "Status", "Priority", "Origin", "OwnerId"]);
				useDraftStore.getState().loadRecords(casesPage.records);
				useDraftStore.getState().setFieldMetadata("Case", caseMetadata);

				// Build combined row data
				const allRows: SpreadsheetRowData[] = [
					...accountsPage.records.map((r) => ({ objectApiName: "Account", recordId: r.key.recordId })),
					...opportunitiesPage.records.map((r) => ({ objectApiName: "Opportunity", recordId: r.key.recordId })),
					...casesPage.records.map((r) => ({ objectApiName: "Case", recordId: r.key.recordId })),
				];
				setRowData(allRows);

				// Combine all field metadata
				const allMetadata = [...accountMetadata, ...opportunityMetadata, ...caseMetadata];
				setFieldMetadataState(allMetadata);
			} catch (err) {
				console.error("Error loading data:", err);
				setError(err instanceof Error ? err.message : "Failed to load data");
			} finally {
				setLoading(false);
			}
		};

		loadData();
	}, []);

	// Handle grid selection changes
	const handleSelectionChanged = useCallback((selected: SpreadsheetRowData[]) => {
		setSelectedRows(selected);
	}, []);

	// Handle grid ready
	const handleGridReady = useCallback((api: GridApi<SpreadsheetRowData>) => {
		gridApiRef.current = api;
	}, []);

	// Stage ownership change for selected rows
	const handleStageOwnershipChange = useCallback(() => {
		if (!targetOwner.trim()) {
			return;
		}

		const newProposed = new Map(proposedOwners);
		for (const row of selectedRows) {
			const key = `${row.objectApiName}:${row.recordId}`;
			newProposed.set(key, targetOwner);
		}
		setProposedOwners(newProposed);

		// Force grid refresh to pick up the new proposed owner values
		gridApiRef.current?.refreshCells({ force: true });
	}, [selectedRows, targetOwner, proposedOwners]);

	// Compute owner distribution
	const distribution = useMemo(() => {
		const beforeMap = new Map<string, number>();
		const afterMap = new Map<string, number>();

		for (const row of rowData) {
			const draftStore = useDraftStore.getState();
			const ownerIdValue = draftStore.getCellValue({
				objectApiName: row.objectApiName,
				recordId: row.recordId,
				fieldApiName: "OwnerId",
			});
			const ownerNameValue = draftStore.getCellValue({
				objectApiName: row.objectApiName,
				recordId: row.recordId,
				fieldApiName: "Owner.Name",
			});

			const currentOwner = (ownerNameValue.displayValue || ownerIdValue.value || "Unassigned") as string;
			beforeMap.set(currentOwner, (beforeMap.get(currentOwner) || 0) + 1);

			const key = `${row.objectApiName}:${row.recordId}`;
			const proposedOwner = proposedOwners.get(key);
			const finalOwner = proposedOwner || currentOwner;
			afterMap.set(finalOwner, (afterMap.get(finalOwner) || 0) + 1);
		}

		return { before: beforeMap, after: afterMap };
	}, [rowData, proposedOwners]);

	// Build column options with Proposed Owner column
	const columnOptions: BuildColumnDefsOptions = useMemo(
		() => ({
			extraColumns: [
				{
					colId: "__proposedOwner",
					headerName: "Proposed Owner",
					editable: false,
					sortable: false,
					filter: false,
					resizable: true,
					minWidth: 140,
					valueGetter: (params) => {
						if (!params.data) return "";
						const key = `${params.data.objectApiName}:${params.data.recordId}`;
						return proposedOwners.get(key) || "";
					},
				},
			],
		}),
		[proposedOwners],
	);

	if (error) {
		return (
			<div className="flex items-center justify-center h-full bg-red-50 p-4">
				<div className="text-red-800">
					<h2 className="text-lg font-semibold mb-2">Error loading data</h2>
					<p>{error}</p>
				</div>
			</div>
		);
	}

	return (
		<div className="flex h-[calc(100vh-4rem)] flex-col bg-white">
			{/* Header */}
			<div className="flex-none border-b border-gray-200 p-4">
				<h1 className="text-2xl font-bold mb-4">Bulk Record Ownership Manager</h1>

				{/* Warning banner */}
				<div className="mb-4 p-4 bg-yellow-50 border-l-4 border-yellow-400">
					<p className="text-sm text-yellow-800">
						<strong>Important:</strong> Ownership changes staged here are for planning and review only. No Salesforce
						records are modified. Executing a real ownership change — which can trigger sharing rule cascades — requires an
						approved service or process outside this tool.
					</p>
				</div>

				{/* Toolbar */}
				<div className="flex gap-2 items-end mb-4">
					<div className="flex-1">
						<label className="block text-sm font-medium text-gray-700 mb-1">Target Owner ID/Name</label>
						<input
							type="text"
							value={targetOwner}
							onChange={(e) => setTargetOwner(e.target.value)}
							placeholder="Enter owner ID or name"
							className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
						/>
					</div>
					<button
						onClick={handleStageOwnershipChange}
						disabled={selectedRows.length === 0 || !targetOwner.trim() || loading}
						className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
					>
						Stage Ownership Change for Selected
					</button>
				</div>

				<p className="text-sm text-gray-600">
					{selectedRows.length > 0
						? `${selectedRows.length} record${selectedRows.length !== 1 ? "s" : ""} selected`
						: "Select rows to stage an ownership change"}
				</p>
			</div>

			{/* Grid and Distribution Preview */}
			<div className="flex-1 flex gap-4 overflow-hidden p-4">
				{/* Grid */}
				<div className="flex-1 min-w-0 border border-gray-200 rounded-md overflow-hidden">
					<SpreadsheetGrid
						rowData={rowData}
						fieldMetadata={fieldMetadata}
						loading={loading}
						columnOptions={columnOptions}
						onSelectionChanged={handleSelectionChanged}
						onGridReady={handleGridReady}
					/>
				</div>

				{/* Distribution Preview */}
				<div className="w-72 flex-none flex flex-col gap-4 overflow-y-auto">
					<div className="border border-gray-200 rounded-md p-3">
						<h3 className="text-sm font-semibold text-gray-900 mb-3">Distribution Preview</h3>

						{/* Before */}
						<div className="mb-4">
							<h4 className="text-xs font-semibold text-gray-700 mb-2">Before</h4>
							<div className="space-y-1 text-xs">
								{Array.from(distribution.before.entries()).map(([owner, count]) => (
									<div key={`before-${owner}`} className="flex justify-between">
										<span className="text-gray-600">{owner}:</span>
										<span className="font-medium">{count}</span>
									</div>
								))}
								{distribution.before.size === 0 && <p className="text-gray-400">No records</p>}
							</div>
						</div>

						{/* After */}
						<div className="border-t border-gray-200 pt-4">
							<h4 className="text-xs font-semibold text-gray-700 mb-2">After</h4>
							<div className="space-y-1 text-xs">
								{Array.from(distribution.after.entries()).map(([owner, count]) => (
									<div key={`after-${owner}`} className="flex justify-between">
										<span className="text-gray-600">{owner}:</span>
										<span className="font-medium">{count}</span>
									</div>
								))}
								{distribution.after.size === 0 && <p className="text-gray-400">No records</p>}
							</div>
						</div>
					</div>
				</div>
			</div>
		</div>
	);
}
