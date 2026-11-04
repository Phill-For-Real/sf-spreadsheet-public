import { useEffect, useState } from "react";
import type { FieldMetadata } from "../../types/record";
import type { RecordRepository } from "../../types/recordRepository";
import { useDraftStore } from "../../editing/draftStore";
import { SpreadsheetGrid, type SpreadsheetRowData } from "../../components/SpreadsheetGrid/SpreadsheetGrid";
import { getCaseRepository } from "../../data/repositories/createCaseRepository";
import { useAutosave } from "../../hooks/useAutosave";
import { CASE_ASSIGNEES } from "../../mocks/mockCaseData";

export interface WorkloadRow {
	ownerName: string;
	ownerId: string;
	total: number;
	critical: number;
	high: number;
	medium: number;
	low: number;
}

export function computeWorkloadByOwner(
	cases: { recordId: string; ownerId: string; priority: string }[],
	assigneeMap: Map<string, string>,
): WorkloadRow[] {
	const workload = new Map<string, { total: number; critical: number; high: number; medium: number; low: number }>();

	for (const caseRec of cases) {
		if (!caseRec.ownerId) continue;

		const priority = (caseRec.priority || "").toLowerCase();
		if (!workload.has(caseRec.ownerId)) {
			workload.set(caseRec.ownerId, { total: 0, critical: 0, high: 0, medium: 0, low: 0 });
		}

		const entry = workload.get(caseRec.ownerId)!;
		entry.total += 1;
		if (priority === "critical") entry.critical += 1;
		else if (priority === "high") entry.high += 1;
		else if (priority === "medium") entry.medium += 1;
		else if (priority === "low") entry.low += 1;
	}

	const rows: WorkloadRow[] = Array.from(workload.entries()).map(([ownerId, counts]) => ({
		ownerId,
		ownerName: assigneeMap.get(ownerId) || ownerId,
		...counts,
	}));

	return rows.sort((a, b) => a.ownerName.localeCompare(b.ownerName));
}

export function SupportQueueLoadBalancerPage() {
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [repository, setRepository] = useState<RecordRepository | null>(null);
	const [rowData, setRowData] = useState<SpreadsheetRowData[]>([]);
	const [fieldMetadata, setFieldMetadata] = useState<FieldMetadata[]>([]);
	const [workload, setWorkload] = useState<WorkloadRow[]>([]);

	const draftCount = useDraftStore((s) => s.draftCount());
	const drafts = useDraftStore((s) => s.drafts);

	const { status: autosaveStatus, message: autosaveMessage } = useAutosave({
		draftCount,
		save: async () => {
			if (!repository) return { successes: [], failures: [] };

			const caseRepository = repository;
			const changes = Array.from(drafts.values()).reduce(
				(acc, draft) => {
					const existing = acc.find((c) => c.recordId === draft.key.recordId);
					if (existing) {
						existing.fields[draft.key.fieldApiName] = draft.newValue;
					} else {
						acc.push({
							recordId: draft.key.recordId,
							fields: { [draft.key.fieldApiName]: draft.newValue },
						});
					}
					return acc;
				},
				[] as { recordId: string; fields: Record<string, unknown> }[],
			);

			if (changes.length === 0) return { successes: [], failures: [] };

			const result = await caseRepository.updateRecords(changes);
			if (result.successes.length > 0) {
				useDraftStore.getState().markSaved(result.successes, result.refreshedRecords);
			}
			return {
				successes: result.successes,
				failures: result.failures,
			};
		},
	});

	// Load Cases on mount
	useEffect(() => {
		const loadCases = async () => {
			try {
				setLoading(true);
				useDraftStore.getState().discardAll();

				const caseRepo = getCaseRepository([
					{ id: "001MOCK000000001AAA", name: "Demo Account" },
				]);
				setRepository(caseRepo);

				const metadata = await caseRepo.getFieldMetadata(["CaseNumber", "Subject", "Status", "Priority", "OwnerId"]);
				useDraftStore.getState().setFieldMetadata("Case", metadata);
				setFieldMetadata(metadata);

				const pageResult = await caseRepo.loadPage({
					fields: ["CaseNumber", "Subject", "Status", "Priority", "OwnerId", "Account.Name"],
					first: 100,
				});

				useDraftStore.getState().loadRecords(pageResult.records);
				setRowData(
					pageResult.records.map((r) => ({
						objectApiName: r.key.objectApiName,
						recordId: r.key.recordId,
					})),
				);

				setError(null);
			} catch (err) {
				setError(err instanceof Error ? err.message : "Failed to load cases");
				console.error(err);
			} finally {
				setLoading(false);
			}
		};

		loadCases();
	}, []);

	// Compute workload whenever drafts change. The owner display name comes
	// from each Case's own OwnerId.displayValue — Salesforce's UI API
	// resolves this to the real User/Group name server-side (polymorphic-safe,
	// no relationship traversal needed), and the mock repository sets the
	// same displayValue convention (see caseToLoadedRecord) — so this works
	// in both modes without a separate, hardcoded assignee-name lookup.
	useEffect(() => {
		if (rowData.length === 0) {
			setWorkload([]);
			return;
		}

		const assigneeMap = new Map<string, string>();
		const caseData = rowData.map((row) => {
			const ownerCell = useDraftStore.getState().getCellValue({
				objectApiName: "Case",
				recordId: row.recordId,
				fieldApiName: "OwnerId",
			});
			const priorityCell = useDraftStore.getState().getCellValue({
				objectApiName: "Case",
				recordId: row.recordId,
				fieldApiName: "Priority",
			});
			const ownerId = String(ownerCell.value || "");
			if (ownerId && ownerCell.displayValue) assigneeMap.set(ownerId, ownerCell.displayValue);
			return {
				recordId: row.recordId,
				ownerId,
				priority: String(priorityCell.value || ""),
			};
		});

		setWorkload(computeWorkloadByOwner(caseData, assigneeMap));
	}, [drafts, rowData]);

	if (error) {
		return <div className="p-4 text-red-600">Error: {error}</div>;
	}

	const assigneeOptions = CASE_ASSIGNEES.map((a) => a.id);
	const assigneeMap = new Map(CASE_ASSIGNEES.map((a) => [a.id, a.name]));

	return (
		<div className="flex h-[calc(100vh-4rem)] flex-col gap-4 p-4 bg-gray-50">
			<div className="flex flex-col gap-2">
				<h1 className="text-2xl font-bold">Support Queue Load Balancer</h1>
				<p className="text-gray-600">
					Reassign Cases between agents and queues while monitoring workload distribution.
				</p>
			</div>

			<div className="flex-1 flex flex-col gap-4 min-h-0">
				<div className="flex-1 flex flex-col min-h-0">
					<div className="text-sm font-semibold text-gray-700 mb-2">Cases</div>
					<div className="flex-1 border border-gray-300 rounded bg-white overflow-hidden">
						<SpreadsheetGrid
							rowData={rowData}
							fieldMetadata={fieldMetadata}
							loading={loading}
							rowSelectionEnabled={false}
							columnOptions={{
								overridesByField: {
									OwnerId: {
										cellEditor: "agSelectCellEditor",
										cellEditorParams: { values: assigneeOptions },
										// Must override valueFormatter here, not rely on the
										// generic "reference" one in gridColumnBuilder.tsx:
										// agSelectCellEditor calls a column's valueFormatter
										// per OPTION while building its dropdown list, with no
										// row (`params.data` is undefined) to read a displayValue
										// from — the generic formatter returns "" in that case,
										// which AG Grid treats as a resolved (blank) label,
										// leaving every option in the list empty. This override
										// looks the id up in the fixed mock assignee list
										// instead, which needs no row context; outside the
										// editor (plain cell display) it still renders correctly
										// via the generic reference-column fallback, since this
										// valueFormatter only replaces it where provided.
										valueFormatter: (p) => assigneeMap.get(String(p.value)) ?? String(p.value ?? ""),
									},
								},
							}}
						/>
					</div>
				</div>

				<div className="flex-shrink-0">
					<div className="text-sm font-semibold text-gray-700 mb-2">Workload by Owner</div>
					<div className="border border-gray-300 rounded bg-white overflow-x-auto">
						<table className="w-full text-sm">
							<thead>
								<tr className="border-b bg-gray-100">
									<th className="px-4 py-2 text-left font-semibold">Owner Name</th>
									<th className="px-4 py-2 text-right font-semibold">Total</th>
									<th className="px-4 py-2 text-right font-semibold">Critical</th>
									<th className="px-4 py-2 text-right font-semibold">High</th>
									<th className="px-4 py-2 text-right font-semibold">Medium</th>
									<th className="px-4 py-2 text-right font-semibold">Low</th>
								</tr>
							</thead>
							<tbody>
								{workload.length === 0 ? (
									<tr>
										<td colSpan={6} className="px-4 py-2 text-center text-gray-500">
											No assigned cases
										</td>
									</tr>
								) : (
									workload.map((row) => (
										<tr key={row.ownerId} className="border-b hover:bg-gray-50">
											<td className="px-4 py-2">{row.ownerName}</td>
											<td className="px-4 py-2 text-right font-semibold">{row.total}</td>
											<td className="px-4 py-2 text-right text-red-600 font-semibold">{row.critical}</td>
											<td className="px-4 py-2 text-right text-orange-600 font-semibold">{row.high}</td>
											<td className="px-4 py-2 text-right text-yellow-600">{row.medium}</td>
											<td className="px-4 py-2 text-right text-blue-600">{row.low}</td>
										</tr>
									))
								)}
							</tbody>
						</table>
					</div>
				</div>
			</div>

			{autosaveStatus !== "idle" && (
				<div className="text-sm text-gray-600">
					{autosaveStatus === "pending" && "Changes pending..."}
					{autosaveStatus === "saving" && "Saving..."}
					{autosaveStatus === "success" && <span className="text-green-600">{autosaveMessage}</span>}
					{autosaveStatus === "error" && <span className="text-red-600">{autosaveMessage}</span>}
				</div>
			)}
		</div>
	);
}
