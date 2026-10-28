import { useEffect, useState } from "react";
import type { FieldMetadata, RecordKey } from "../../types/record";
import type { RecordChange, RecordRepository, SaveResult } from "../../types/recordRepository";
import { SpreadsheetGrid } from "../../components/SpreadsheetGrid/SpreadsheetGrid";
import type { SpreadsheetRowData } from "../../components/SpreadsheetGrid/gridColumnBuilder";
import { useDraftStore } from "../../editing/draftStore";
import { getAccountRepository } from "../../data/repositories/createAccountRepository";
import { getTaskRepository } from "../../data/repositories/createTaskRepository";
import { useAutosave } from "../../hooks/useAutosave";
import { buildGroupedRows } from "./buildGroupedRows";

/**
 * Customer Onboarding Tracker page: displays Accounts with their related Tasks
 * grouped beneath them, supporting inline editing and autosave.
 */
export function CustomerOnboardingTrackerPage() {
	const [rowData, setRowData] = useState<SpreadsheetRowData[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [accountMetadata, setAccountMetadata] = useState<FieldMetadata[]>([]);
	const [taskMetadata, setTaskMetadata] = useState<FieldMetadata[]>([]);
	const [accountRepository, setAccountRepository] = useState<RecordRepository | null>(null);
	const [taskRepository, setTaskRepository] = useState<RecordRepository | null>(null);

	const draftCount = useDraftStore((s) => s.draftCount());

	// Load data on mount
	useEffect(() => {
		const loadData = async () => {
			try {
				setLoading(true);
				setError(null);
				useDraftStore.getState().discardAll();

				// Load accounts
				const accountRepo = getAccountRepository();
				setAccountRepository(accountRepo);
				const accountPageResult = await accountRepo.loadPage({
					fields: ["Name", "Industry"],
					first: 10,
				});
				const accountMetadataList = await accountRepo.getFieldMetadata(["Name", "Industry"]);
				setAccountMetadata(accountMetadataList);

				// Load task repository with account parents. The instance is kept
				// in state and reused for saving — in mock mode, re-calling
				// getTaskRepository() with a fresh parents list (or none) would
				// construct a brand new MockTaskRepository and regenerate an
				// entirely different random task set rather than reusing this one.
				const parents = accountPageResult.records.map((acct) => ({
					id: acct.key.recordId,
					name: String(acct.fields.Name?.value ?? ""),
				}));

				const taskRepo = getTaskRepository(parents);
				setTaskRepository(taskRepo);
				const taskPageResult = await taskRepo.loadPage({
					fields: [
						"Subject",
						"WhatId",
						"What.Name",
						"Status",
						"ActivityDate",
						"OwnerId",
					],
					first: 50,
				});
				const taskMetadataList = await taskRepo.getFieldMetadata(["Subject", "Status", "ActivityDate", "OwnerId"]);
				setTaskMetadata(taskMetadataList);

				// Load all records into draft store
				const allRecords = [
					...accountPageResult.records,
					...taskPageResult.records,
				];
				useDraftStore.getState().loadRecords(allRecords);
				useDraftStore.getState().setFieldMetadata("Account", accountMetadataList);
				useDraftStore.getState().setFieldMetadata("Task", taskMetadataList);

				// Build grouped rows
				const grouped = buildGroupedRows(
					accountPageResult.records,
					taskPageResult.records,
				);
				setRowData(grouped);
			} catch (err) {
				setError(
					err instanceof Error ? err.message : "Failed to load data",
				);
				console.error("Failed to load data:", err);
			} finally {
				setLoading(false);
			}
		};

		loadData();
	}, []);

	const handleSave = async (): Promise<{ successes: unknown[]; failures: unknown[] }> => {
		const state = useDraftStore.getState();
		const drafts = new Map(state.drafts);

		// Group drafts by object type
		const accountChanges: RecordChange[] = [];
		const taskChanges: RecordChange[] = [];

		const seenRecords = new Set<string>();

		for (const draft of drafts.values()) {
			const recordKey = `${draft.key.objectApiName}:${draft.key.recordId}`;
			if (seenRecords.has(recordKey)) continue;
			seenRecords.add(recordKey);

			const fieldsForRecord: Record<string, unknown> = {};
			for (const [, d] of drafts) {
				if (
					d.key.objectApiName === draft.key.objectApiName &&
					d.key.recordId === draft.key.recordId
				) {
					fieldsForRecord[d.key.fieldApiName] = d.newValue;
				}
			}

			const change: RecordChange = {
				recordId: draft.key.recordId,
				fields: fieldsForRecord,
			};

			if (draft.key.objectApiName === "Account") {
				accountChanges.push(change);
			} else if (draft.key.objectApiName === "Task") {
				taskChanges.push(change);
			}
		}

		// Save both in parallel, reusing the same repository instances obtained
		// at load time (see the loadData effect) rather than calling the
		// factories again here.
		try {
			const results = await Promise.all([
				accountChanges.length > 0 && accountRepository
					? accountRepository.updateRecords(accountChanges)
					: Promise.resolve({
							successes: [],
							failures: [],
							refreshedRecords: [],
						} as SaveResult),
				taskChanges.length > 0 && taskRepository
					? taskRepository.updateRecords(taskChanges)
					: Promise.resolve({
							successes: [],
							failures: [],
							refreshedRecords: [],
						} as SaveResult),
			]);

			const [accountResult, taskResult] = results;

			// Merge results
			const allSuccesses: RecordKey[] = [
				...accountResult.successes,
				...taskResult.successes,
			];
			const allRefreshedRecords = [
				...accountResult.refreshedRecords,
				...taskResult.refreshedRecords,
			];

			// Mark saved
			state.markSaved(allSuccesses, allRefreshedRecords);

			return {
				successes: allSuccesses,
				failures: [...accountResult.failures, ...taskResult.failures],
			};
		} catch (err) {
			console.error("Save error:", err);
			return { successes: [], failures: [err] };
		}
	};

	const autosaveResult = useAutosave({ draftCount, save: handleSave });

	// Build combined column definitions
	const combinedFieldMetadata = [
		...accountMetadata,
		...taskMetadata,
	];

	// Build overrides for overdue task indicator
	const columnOptions = {
		overridesByField: {
			ActivityDate: {
				cellClass: (params: any) => {
					if (params.data?.objectApiName !== "Task") return [];
					const status = useDraftStore.getState().getCellValue({
						objectApiName: "Task",
						recordId: params.data.recordId,
						fieldApiName: "Status",
					});
					const activityDate = params.data;

					if (
						status.value !== "Completed" &&
						activityDate &&
						params.value
					) {
						const dueDate = new Date(params.value);
						const today = new Date();
						today.setHours(0, 0, 0, 0);
						if (dueDate < today) {
							return ["spreadsheet-cell--overdue"];
						}
					}
					return [];
				},
			} as any,
		},
	};

	return (
		<div className="flex h-[calc(100vh-4rem)] flex-col bg-white">
			<div className="border-b border-gray-200 bg-gray-50 px-6 py-4">
				<div className="flex items-center justify-between">
					<div>
						<h1 className="text-2xl font-bold text-gray-900">
							Customer Onboarding Tracker
						</h1>
						<p className="mt-1 text-sm text-gray-600">
							Manage onboarding tasks for your customer accounts
						</p>
					</div>
					<div className="text-right">
						{autosaveResult.message && (
							<p className="text-sm text-gray-600">
								{autosaveResult.message}
							</p>
						)}
						<p className="text-xs text-gray-500">
							Status: {autosaveResult.status}
						</p>
					</div>
				</div>
			</div>

			{error && (
				<div className="bg-red-50 px-6 py-4">
					<p className="text-sm text-red-800">{error}</p>
				</div>
			)}

			{loading && (
				<div className="flex flex-1 items-center justify-center">
					<p className="text-gray-600">Loading...</p>
				</div>
			)}

			{!loading && rowData.length === 0 && (
				<div className="flex flex-1 items-center justify-center">
					<p className="text-gray-600">No accounts or tasks found</p>
				</div>
			)}

			{!loading && rowData.length > 0 && (
				<div className="flex-1 overflow-auto">
					<SpreadsheetGrid
						rowData={rowData}
						fieldMetadata={combinedFieldMetadata}
						loading={loading}
						columnOptions={columnOptions}
					/>
				</div>
			)}
		</div>
	);
}
