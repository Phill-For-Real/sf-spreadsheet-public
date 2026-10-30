import { useEffect, useState } from "react";
import { AlertCircle, Loader, CheckCircle2, AlertTriangle } from "lucide-react";
import { fetchDuplicateCandidateSets, type DuplicateCandidateSet } from "../../data/duplicateRecordService";
import { mergeDuplicateRecords } from "../../data/duplicateMergeService";
import { getAccountRepository } from "../../data/repositories/createAccountRepository";
import type { LoadedRecord } from "../../types/record";
import DuplicateComparisonCard from "./DuplicateComparisonCard";

interface PageState {
	loading: boolean;
	error: string | null;
	candidateSets: DuplicateCandidateSet[];
	recordsByKey: Map<string, LoadedRecord>;
}

/**
 * Resolves a set's `preferences` (fieldApiName -> the recordId of whichever
 * candidate's value was chosen) into the actual field values to write to
 * the survivor, by looking each chosen recordId up in `recordsByKey`.
 * `preferences` stores a recordId, never the field value itself — writing
 * it directly would put a recordId string into the field. Exported
 * standalone for testability, mirroring
 * `groupProposedOwnersByObject` in BulkRecordOwnershipManagerPage.tsx.
 */
export function resolvePreferredValues(preferences: Record<string, string>, recordsByKey: Map<string, LoadedRecord>): Record<string, unknown> {
	const fields: Record<string, unknown> = {};
	for (const [fieldApiName, chosenRecordId] of Object.entries(preferences)) {
		const chosenRecord = recordsByKey.get(`Account:${chosenRecordId}`);
		fields[fieldApiName] = chosenRecord?.fields[fieldApiName]?.value ?? null;
	}
	return fields;
}

export default function DuplicateRecordResolutionWorkbenchPage() {
	const [state, setState] = useState<PageState>({
		loading: true,
		error: null,
		candidateSets: [],
		recordsByKey: new Map(),
	});

	const [preferences, setPreferences] = useState<Map<string, Record<string, string>>>(new Map());
	// Which candidate's recordId survives, per duplicate set — a user choice,
	// since neither DuplicateRecordSet nor DuplicateRecordItem has an inherent
	// master/survivor field in Salesforce.
	const [survivorBySetId, setSurvivorBySetId] = useState<Map<string, string>>(new Map());
	const [applyingSetId, setApplyingSetId] = useState<string | null>(null);
	const [applyResultBySetId, setApplyResultBySetId] = useState<Map<string, string>>(new Map());
	const [mergingSetId, setMergingSetId] = useState<string | null>(null);
	const [mergeResultBySetId, setMergeResultBySetId] = useState<Map<string, string>>(new Map());
	const [mergedSetIds, setMergedSetIds] = useState<Set<string>>(new Set());

	useEffect(() => {
		const load = async () => {
			try {
				setState((s) => ({ ...s, loading: true, error: null }));

				// Fetch duplicate candidate sets
				const sets = await fetchDuplicateCandidateSets();

				// Collect all unique record IDs
				const allRecordIds = new Set<string>();
				for (const set of sets) {
					for (const recordId of set.itemRecordIds) {
						allRecordIds.add(recordId);
					}
				}

				// Fetch Account records for all candidate IDs
				const newRecordsByKey = new Map<string, LoadedRecord>();
				if (allRecordIds.size > 0) {
					try {
						const repo = getAccountRepository();
						const result = await repo.loadPage({
							fields: ["Name", "Phone", "Website", "Email", "Industry", "Type", "BillingCity", "BillingCountry"],
							filters: [
								{
									fieldApiName: "Id",
									operator: "in",
									value: Array.from(allRecordIds),
								},
							],
							first: 100,
						});

						for (const record of result.records) {
							const key = `${record.key.objectApiName}:${record.key.recordId}`;
							newRecordsByKey.set(key, record);
						}
					} catch (err) {
						console.error("Error fetching Account records:", err);
						// Continue anyway — some records may still have been loaded
					}
				}

				setState({
					loading: false,
					error: null,
					candidateSets: sets,
					recordsByKey: newRecordsByKey,
				});
			} catch (err) {
				console.error("Error loading duplicate record sets:", err);
				setState((s) => ({
					...s,
					loading: false,
					error: err instanceof Error ? err.message : "Unknown error loading duplicate records.",
				}));
			}
		};

		load();
	}, []);

	const handlePreferenceChange = (setId: string, fieldName: string, preferredRecordId: string) => {
		setPreferences((prev) => {
			const newMap = new Map(prev);
			const setPrefs = newMap.get(setId) ?? {};
			setPrefs[fieldName] = preferredRecordId;
			newMap.set(setId, setPrefs);
			return newMap;
		});
	};

	const handleSurvivorChange = (setId: string, recordId: string) => {
		setSurvivorBySetId((prev) => new Map(prev).set(setId, recordId));
	};

	// Writes a set's chosen preferred values to the real surviving Account
	// record. The non-surviving record is never touched — no merge/delete
	// happens here, only a field update on the survivor. `preferences` stores
	// *which record's* value was chosen per field (a recordId), not the value
	// itself — so each entry has to be resolved through `recordsByKey` to the
	// chosen record's actual field value before it's safe to write.
	const handleApply = async (setId: string) => {
		const survivorId = survivorBySetId.get(setId);
		const setPreferences = preferences.get(setId);
		if (!survivorId || !setPreferences || Object.keys(setPreferences).length === 0) return;

		const fields = resolvePreferredValues(setPreferences, state.recordsByKey);

		setApplyingSetId(setId);
		try {
			const repo = getAccountRepository();
			const result = await repo.updateRecords([{ recordId: survivorId, fields }]);

			if (result.failures.length > 0) {
				setApplyResultBySetId((prev) => new Map(prev).set(setId, `Failed: ${result.failures[0].message}`));
				return;
			}

			const refreshed = result.refreshedRecords[0];
			if (refreshed) {
				setState((s) => {
					const next = new Map(s.recordsByKey);
					next.set(`${refreshed.key.objectApiName}:${refreshed.key.recordId}`, refreshed);
					return { ...s, recordsByKey: next };
				});
			}
			setApplyResultBySetId((prev) =>
				new Map(prev).set(setId, `Applied ${Object.keys(setPreferences).length} field value${Object.keys(setPreferences).length === 1 ? "" : "s"} to the surviving record.`),
			);
		} catch (err) {
			setApplyResultBySetId((prev) => new Map(prev).set(setId, `Failed: ${err instanceof Error ? err.message : "Unknown error"}`));
		} finally {
			setApplyingSetId(null);
		}
	};

	// Merges the duplicate record into the survivor, permanently deleting it and reparenting related lists.
	const handleMerge = async (setId: string) => {
		const survivorId = survivorBySetId.get(setId);
		const candidateSet = state.candidateSets.find((s) => s.setId === setId);
		if (!survivorId || !candidateSet) return;

		// Find the other candidate's recordId (the one that isn't the survivor)
		const duplicateId = candidateSet.itemRecordIds.find((id) => id !== survivorId);
		if (!duplicateId) return;

		setMergingSetId(setId);
		try {
			const result = await mergeDuplicateRecords(survivorId, [duplicateId]);

			if (!result.success) {
				setMergeResultBySetId((prev) => new Map(prev).set(setId, `Failed: ${result.message}`));
				return;
			}

			// Mark the set as merged so the UI shows the success state
			setMergedSetIds((prev) => new Set(prev).add(setId));
			setMergeResultBySetId((prev) => new Map(prev).set(setId, "Merged and deleted. The duplicate record has been permanently removed."));
		} catch (err) {
			setMergeResultBySetId((prev) => new Map(prev).set(setId, `Failed: ${err instanceof Error ? err.message : "Unknown error"}`));
		} finally {
			setMergingSetId(null);
		}
	};

	if (state.loading) {
		return (
			<div className="flex items-center justify-center h-screen">
				<div className="flex flex-col items-center gap-3">
					<Loader className="w-8 h-8 animate-spin text-blue-500" />
					<p className="text-gray-600">Loading duplicate record sets...</p>
				</div>
			</div>
		);
	}

	return (
		<div className="p-6 max-w-6xl mx-auto">
			{/* Header */}
			<div className="mb-8">
				<h1 className="text-3xl font-bold text-gray-900 mb-2">Duplicate Record Resolution Workbench</h1>
				<p className="text-gray-600 mb-4">
					Review duplicate candidates and compare field values side by side, choose which record survives, and apply
					preferred values to it.
				</p>

				{/* Warning Banner */}
				<div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 rounded-r flex items-start gap-3">
					<AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
					<div className="flex-1">
						<h3 className="font-semibold text-yellow-900 mb-1">Irreversible merge action available</h3>
						<p className="text-sm text-yellow-800">
							You can apply preferred field values to the surviving record without merging, or perform a complete merge
							that permanently deletes the duplicate record and reparents all its related lists. The merge action is
							irreversible and cannot be undone.
						</p>
					</div>
				</div>
			</div>

			{/* Error State */}
			{state.error && (
				<div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 flex items-start gap-3">
					<AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
					<div>
						<h3 className="font-semibold text-red-900">Error Loading Duplicates</h3>
						<p className="text-sm text-red-800 mt-1">{state.error}</p>
					</div>
				</div>
			)}

			{/* Empty State */}
			{state.candidateSets.length === 0 && !state.error && (
				<div className="bg-blue-50 border border-blue-200 rounded-lg p-8 text-center">
					<CheckCircle2 className="w-12 h-12 text-blue-500 mx-auto mb-3" />
					<h3 className="text-lg font-semibold text-blue-900 mb-2">No Duplicates Found</h3>
					<p className="text-blue-700">
						No duplicate record sets were found in the system. Load sample data to see the comparison tool in action.
					</p>
				</div>
			)}

			{/* Comparison Cards */}
			<div className="space-y-6">
				{state.candidateSets.map((set) => (
					<DuplicateComparisonCard
						key={set.setId}
						candidateSet={set}
						records={set.itemRecordIds.map((id) => {
							const key = `Account:${id}`;
							return state.recordsByKey.get(key);
						})}
						preferences={preferences.get(set.setId) ?? {}}
						onPreferenceChange={(fieldName, recordId) => handlePreferenceChange(set.setId, fieldName, recordId)}
						survivorRecordId={survivorBySetId.get(set.setId) ?? null}
						onSurvivorChange={(recordId) => handleSurvivorChange(set.setId, recordId)}
						onApply={() => void handleApply(set.setId)}
						applying={applyingSetId === set.setId}
						applyResultMessage={applyResultBySetId.get(set.setId) ?? null}
						onMerge={() => void handleMerge(set.setId)}
						merging={mergingSetId === set.setId}
						mergeResultMessage={mergeResultBySetId.get(set.setId) ?? null}
						merged={mergedSetIds.has(set.setId)}
					/>
				))}
			</div>
		</div>
	);
}
