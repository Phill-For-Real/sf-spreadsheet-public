import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GridApi } from "ag-grid-community";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import type { FieldMetadata } from "../../types/record";
import type { RecordChange, RecordRepository } from "../../types/recordRepository";
import { useDraftStore } from "../../editing/draftStore";
import { getAccountRepository } from "../../data/repositories/createAccountRepository";
import { getOpportunityRepository } from "../../data/repositories/createOpportunityRepository";
import { getCaseRepository } from "../../data/repositories/createCaseRepository";
import { isMockModeActive } from "../../data/repositories/createRepository";
import { searchAssignees, type AssigneeOption } from "../../data/pickers/assigneePicker";
import { searchMockAssignees } from "../../data/pickers/mockAssigneePicker";
import { SpreadsheetGrid, type SpreadsheetRowData } from "../../components/SpreadsheetGrid/SpreadsheetGrid";
import type { BuildColumnDefsOptions } from "../../components/SpreadsheetGrid/gridColumnBuilder";

/**
 * Splits a flat `proposedOwners` map (keyed by `${objectApiName}:${recordId}`)
 * into one `RecordChange[]` per object type, since each object's changes have
 * to go through its own repository's `updateRecords`. Exported standalone for
 * testability, mirroring `computeWorkloadByOwner` in
 * SupportQueueLoadBalancerPage.tsx.
 */
export function groupProposedOwnersByObject(proposedOwners: Map<string, string>): Record<string, RecordChange[]> {
	const changesByObject: Record<string, RecordChange[]> = { Account: [], Opportunity: [], Case: [] };
	for (const [key, ownerId] of proposedOwners.entries()) {
		const [objectApiName, recordId] = key.split(":");
		changesByObject[objectApiName]?.push({ recordId, fields: { OwnerId: ownerId } });
	}
	return changesByObject;
}

/**
 * Page component for Bulk Record Ownership Manager.
 * Loads Account, Opportunity, and Case records in one mixed grid, allows staging
 * ownership changes, previews the before/after owner distribution, and — once
 * the user confirms — writes the staged OwnerId changes to Salesforce for real.
 */
export function BulkRecordOwnershipManagerPage() {
	const gridApiRef = useRef<GridApi<SpreadsheetRowData> | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [rowData, setRowData] = useState<SpreadsheetRowData[]>([]);
	const [fieldMetadata, setFieldMetadataState] = useState<FieldMetadata[]>([]);
	const [selectedRows, setSelectedRows] = useState<SpreadsheetRowData[]>([]);

	// The owner search box's live text and its resolved selection — staging a
	// change always uses the resolved AssigneeOption (a real User/Group Id),
	// never the raw typed text, so a bogus owner can never reach Salesforce.
	const [targetOwnerSearchTerm, setTargetOwnerSearchTerm] = useState("");
	const [targetOwnerResults, setTargetOwnerResults] = useState<AssigneeOption[]>([]);
	const [targetOwner, setTargetOwner] = useState<AssigneeOption | null>(null);

	// proposedOwners is keyed by `${objectApiName}:${recordId}` -> the proposed
	// owner's real Id. proposedOwnerNames mirrors it with the display name, for
	// the grid column and Distribution Preview to render without re-resolving.
	const [proposedOwners, setProposedOwners] = useState<Map<string, string>>(new Map());
	const [proposedOwnerNames, setProposedOwnerNames] = useState<Map<string, string>>(new Map());

	const [confirmOpen, setConfirmOpen] = useState(false);
	const [applying, setApplying] = useState(false);
	const [applyResultMessage, setApplyResultMessage] = useState<string | null>(null);

	// Repository instances, kept from load time and reused for applying —
	// never re-fetched via the factory at apply time (mirrors
	// CustomerOnboardingTrackerPage's accountRepository/taskRepository
	// pattern), since in mock mode re-calling getCaseRepository() with a
	// fresh/empty parents list would construct a brand new repository
	// instance instead of reusing this one.
	const [accountRepository, setAccountRepository] = useState<RecordRepository | null>(null);
	const [opportunityRepository, setOpportunityRepository] = useState<RecordRepository | null>(null);
	const [caseRepository, setCaseRepository] = useState<RecordRepository | null>(null);

	const mockMode = isMockModeActive();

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
				setAccountRepository(accountRepo);
				const accountsPage = await accountRepo.loadPage({
					fields: ["Name", "Industry", "Type", "Phone", "Website", "OwnerId", "Owner.Name"],
					first: 50,
				});
				const accountMetadata = await accountRepo.getFieldMetadata(["Name", "Industry", "Type", "Phone", "Website", "OwnerId"]);
				useDraftStore.getState().loadRecords(accountsPage.records);
				useDraftStore.getState().setFieldMetadata("Account", accountMetadata);

				// Load Opportunities
				const opportunityRepo = getOpportunityRepository();
				setOpportunityRepository(opportunityRepo);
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
				setCaseRepository(caseRepo);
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

	// Search for a target owner (User or Group) as the user types — the same
	// debounce-free "search on every keystroke" pattern FinancialSpreadListPage
	// uses for its subject search, since dataset sizes here are small enough
	// that a debounce isn't needed.
	useEffect(() => {
		let cancelled = false;
		if (targetOwnerSearchTerm.trim() === "") {
			setTargetOwnerResults([]);
			return;
		}
		const run = async () => {
			const results = mockMode ? searchMockAssignees(targetOwnerSearchTerm) : await searchAssignees(targetOwnerSearchTerm);
			if (!cancelled) setTargetOwnerResults(results);
		};
		void run();
		return () => {
			cancelled = true;
		};
	}, [targetOwnerSearchTerm, mockMode]);

	const handleSelectTargetOwner = useCallback((option: AssigneeOption) => {
		setTargetOwner(option);
		setTargetOwnerResults([]);
		setTargetOwnerSearchTerm(option.name);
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
		if (!targetOwner) {
			return;
		}

		const newProposed = new Map(proposedOwners);
		const newProposedNames = new Map(proposedOwnerNames);
		for (const row of selectedRows) {
			const key = `${row.objectApiName}:${row.recordId}`;
			newProposed.set(key, targetOwner.id);
			newProposedNames.set(key, targetOwner.name);
		}
		setProposedOwners(newProposed);
		setProposedOwnerNames(newProposedNames);
		setApplyResultMessage(null);

		// Force grid refresh to pick up the new proposed owner values
		gridApiRef.current?.refreshCells({ force: true });
	}, [selectedRows, targetOwner, proposedOwners, proposedOwnerNames]);

	// Write every staged ownership change to Salesforce for real, grouped by
	// object type since each object's RecordChange[] has to go through its
	// own repository's updateRecords — mirrors CustomerOnboardingTrackerPage's
	// multi-repository handleSave.
	const handleApplyOwnershipChanges = useCallback(async () => {
		if (proposedOwners.size === 0 || !accountRepository || !opportunityRepository || !caseRepository) return;

		setApplying(true);
		setApplyResultMessage(null);

		const changesByObject = groupProposedOwnersByObject(proposedOwners);

		const repositoriesByObject: Record<string, RecordRepository> = {
			Account: accountRepository,
			Opportunity: opportunityRepository,
			Case: caseRepository,
		};

		const results = await Promise.all(
			Object.entries(changesByObject)
				.filter(([, changes]) => changes.length > 0)
				.map(async ([objectApiName, changes]) => ({
					objectApiName,
					result: await repositoriesByObject[objectApiName].updateRecords(changes),
				})),
		);

		let totalSuccesses = 0;
		let totalFailures = 0;
		const succeededKeys = new Set<string>();

		for (const { objectApiName, result } of results) {
			totalSuccesses += result.successes.length;
			totalFailures += result.failures.length;

			if (result.successes.length > 0) {
				useDraftStore.getState().markSaved(result.successes, result.refreshedRecords);
				for (const key of result.successes) {
					succeededKeys.add(`${key.objectApiName}:${key.recordId}`);
				}
			}
			for (const failure of result.failures) {
				useDraftStore.getState().setRowStatus({ objectApiName, recordId: failure.recordId }, { status: "error", message: failure.message });
			}
		}

		// Clear staging only for the rows that actually succeeded — a failed
		// row stays staged with its proposed owner still shown, so the user
		// can see what failed and retry.
		if (succeededKeys.size > 0) {
			setProposedOwners((prev) => {
				const next = new Map(prev);
				for (const key of succeededKeys) next.delete(key);
				return next;
			});
			setProposedOwnerNames((prev) => {
				const next = new Map(prev);
				for (const key of succeededKeys) next.delete(key);
				return next;
			});
		}

		setApplyResultMessage(
			totalFailures === 0
				? `Applied ${totalSuccesses} ownership change${totalSuccesses === 1 ? "" : "s"}.`
				: `Applied ${totalSuccesses} change${totalSuccesses === 1 ? "" : "s"}; ${totalFailures} failed.`,
		);
		setApplying(false);
		setConfirmOpen(false);
		gridApiRef.current?.refreshCells({ force: true });
	}, [proposedOwners, accountRepository, opportunityRepository, caseRepository]);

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

			// Prefer OwnerId's own displayValue (Salesforce resolves it to the
			// real User/Group name server-side, polymorphic-safe) over the
			// dotted "Owner.Name" relationship field: Case's repository never
			// fetches "Owner.Name" at all (only OwnerId with its displayValue),
			// so relying on "Owner.Name" first silently fell back to the raw Id
			// for every Case row.
			const currentOwner = (ownerIdValue.displayValue || ownerNameValue.displayValue || ownerIdValue.value || "Unassigned") as string;
			beforeMap.set(currentOwner, (beforeMap.get(currentOwner) || 0) + 1);

			const key = `${row.objectApiName}:${row.recordId}`;
			const proposedOwnerName = proposedOwnerNames.get(key);
			const finalOwner = proposedOwnerName || currentOwner;
			afterMap.set(finalOwner, (afterMap.get(finalOwner) || 0) + 1);
		}

		return { before: beforeMap, after: afterMap };
	}, [rowData, proposedOwnerNames]);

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
						return proposedOwnerNames.get(key) || "";
					},
				},
			],
		}),
		[proposedOwnerNames],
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
						<strong>Important:</strong> Staging an ownership change here is safe to explore — nothing is written until
						you click "Apply Ownership Changes." That action writes the staged owner to Salesforce immediately for every
						staged record, including any sharing rule cascades this org triggers on a real ownership change.
					</p>
				</div>

				{/* Toolbar */}
				<div className="flex gap-2 items-end mb-4">
					<div className="flex-1 relative">
						<label className="block text-sm font-medium text-gray-700 mb-1">Target Owner</label>
						<input
							type="text"
							value={targetOwnerSearchTerm}
							onChange={(e) => {
								setTargetOwnerSearchTerm(e.target.value);
								setTargetOwner(null);
							}}
							placeholder="Search for a user or queue…"
							className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
						/>
						{targetOwnerResults.length > 0 && (
							<ul className="absolute z-10 mt-1 w-full divide-y rounded-md border bg-white shadow-md">
								{targetOwnerResults.map((option) => (
									<li key={option.id}>
										<button
											type="button"
											className="w-full px-3 py-2 text-left text-sm hover:bg-gray-100"
											onClick={() => handleSelectTargetOwner(option)}
										>
											{option.name}
											<span className="ml-2 text-xs text-gray-500">{option.isQueue ? "Queue" : option.kind}</span>
										</button>
									</li>
								))}
							</ul>
						)}
					</div>
					<button
						onClick={handleStageOwnershipChange}
						disabled={selectedRows.length === 0 || !targetOwner || loading}
						className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
					>
						Stage Ownership Change for Selected
					</button>
					<Button onClick={() => setConfirmOpen(true)} disabled={proposedOwners.size === 0 || applying} variant="destructive">
						Apply Ownership Changes ({proposedOwners.size})
					</Button>
				</div>

				<p className="text-sm text-gray-600">
					{selectedRows.length > 0
						? `${selectedRows.length} record${selectedRows.length !== 1 ? "s" : ""} selected`
						: "Select rows to stage an ownership change"}
					{applyResultMessage && <span className="ml-3 font-medium text-gray-900">{applyResultMessage}</span>}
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

			<Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Apply ownership changes</DialogTitle>
						<DialogDescription>
							This writes a new owner to {proposedOwners.size} record{proposedOwners.size === 1 ? "" : "s"} in
							Salesforce right now. This can trigger sharing rule cascades in this org. This cannot be undone from
							here.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={applying}>
							Cancel
						</Button>
						<Button variant="destructive" onClick={() => void handleApplyOwnershipChanges()} disabled={applying}>
							{applying ? "Applying…" : "Apply Ownership Changes"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
