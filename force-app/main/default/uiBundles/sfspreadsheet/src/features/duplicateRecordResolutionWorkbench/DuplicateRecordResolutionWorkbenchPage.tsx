import { useEffect, useState } from "react";
import { AlertCircle, Loader, CheckCircle2, AlertTriangle } from "lucide-react";
import { fetchDuplicateCandidateSets, type DuplicateCandidateSet } from "../../data/duplicateRecordService";
import { getAccountRepository } from "../../data/repositories/createAccountRepository";
import type { LoadedRecord } from "../../types/record";
import DuplicateComparisonCard from "./DuplicateComparisonCard";

interface PageState {
	loading: boolean;
	error: string | null;
	candidateSets: DuplicateCandidateSet[];
	recordsByKey: Map<string, LoadedRecord>;
}

export default function DuplicateRecordResolutionWorkbenchPage() {
	const [state, setState] = useState<PageState>({
		loading: true,
		error: null,
		candidateSets: [],
		recordsByKey: new Map(),
	});

	const [preferences, setPreferences] = useState<Map<string, Record<string, string>>>(new Map());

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
					Review duplicate candidates and compare field values side by side to stage preferred values for merge planning.
				</p>

				{/* Warning Banner */}
				<div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 rounded-r flex items-start gap-3">
					<AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
					<div className="flex-1">
						<h3 className="font-semibold text-yellow-900 mb-1">Staging Only – No Merges Here</h3>
						<p className="text-sm text-yellow-800">
							This tool compares candidates and lets you select preferred values for planning. Finalizing a merge requires a
							separately validated server operation that is not performed here.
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
					/>
				))}
			</div>
		</div>
	);
}
