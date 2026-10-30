import { useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import type { DuplicateCandidateSet } from "../../data/duplicateRecordService";
import type { LoadedRecord } from "../../types/record";

const COMPARABLE_FIELDS = [
	{ apiName: "Name", label: "Name" },
	{ apiName: "Phone", label: "Phone" },
	{ apiName: "Website", label: "Website" },
	{ apiName: "Email", label: "Email" },
	{ apiName: "Industry", label: "Industry" },
	{ apiName: "Type", label: "Type" },
	{ apiName: "BillingCity", label: "Billing City" },
	{ apiName: "BillingCountry", label: "Billing Country" },
];

interface DuplicateComparisonCardProps {
	candidateSet: DuplicateCandidateSet;
	records: (LoadedRecord | undefined)[];
	preferences: Record<string, string>;
	onPreferenceChange: (fieldName: string, recordId: string) => void;
	/** Which candidate's recordId survives — Salesforce has no inherent master/survivor concept on a DuplicateRecordSet, so this is always a user choice. Null until chosen. */
	survivorRecordId: string | null;
	onSurvivorChange: (recordId: string) => void;
	onApply: () => void;
	applying: boolean;
	applyResultMessage: string | null;
	onMerge?: () => void;
	merging?: boolean;
	mergeResultMessage?: string | null;
	merged?: boolean;
}

export default function DuplicateComparisonCard({
	candidateSet,
	records,
	preferences,
	onPreferenceChange,
	survivorRecordId,
	onSurvivorChange,
	onApply,
	applying,
	applyResultMessage,
	onMerge,
	merging = false,
	mergeResultMessage = null,
	merged = false,
}: DuplicateComparisonCardProps) {
	const validRecords = records.filter((r): r is LoadedRecord => r !== undefined);

	const fieldsWithValues = useMemo(() => {
		return COMPARABLE_FIELDS.filter((field) => {
			// Include field if at least one record has a non-empty value for it
			return validRecords.some((record) => {
				const val = record.fields[field.apiName];
				return val && val.value && String(val.value).trim() !== "";
			});
		});
	}, [validRecords]);

	const hasPreferences = Object.keys(preferences).length > 0;
	const canApply = survivorRecordId !== null && hasPreferences && !applying && !merged;
	const canMerge = survivorRecordId !== null && !merging && !merged;
	const [confirmOpen, setConfirmOpen] = useState(false);
	const [mergeConfirmOpen, setMergeConfirmOpen] = useState(false);

	if (validRecords.length === 0) {
		return (
			<Card>
				<CardHeader>
					<CardTitle>{candidateSet.setName}</CardTitle>
				</CardHeader>
				<CardContent>
					<p className="text-gray-500 text-sm">No record data available for comparison.</p>
				</CardContent>
			</Card>
		);
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>{candidateSet.setName}</CardTitle>
				<p className="text-sm text-gray-600 mt-1">Duplicate Set ID: {candidateSet.setId}</p>
			</CardHeader>
			<CardContent>
				<div className="overflow-x-auto">
					<table className="w-full border-collapse">
						<thead>
							<tr className="border-b bg-gray-50">
								<th className="text-left px-4 py-3 font-semibold text-gray-700">Field</th>
								{validRecords.map((record, idx) => {
									const isSurvivor = survivorRecordId === record.key.recordId;
									return (
										<th key={`record-${idx}`} className="text-left px-4 py-3 font-semibold text-gray-700">
											<label className="flex items-center gap-2 cursor-pointer">
												<input
													type="radio"
													name={`survivor-${candidateSet.setId}`}
													checked={isSurvivor}
													onChange={() => onSurvivorChange(record.key.recordId)}
												/>
												<span>
													Record {idx + 1}
													{isSurvivor && <span className="ml-1 text-xs font-normal text-green-700">(survivor)</span>}
												</span>
											</label>
											<br />
											<span className="font-normal text-xs text-gray-500">{record.key.recordId}</span>
										</th>
									);
								})}
								<th className="text-left px-4 py-3 font-semibold text-gray-700">Preferred</th>
							</tr>
						</thead>
						<tbody>
							{fieldsWithValues.map((field, rowIdx) => {
								const rowId = `field-${field.apiName}`;
								return (
									<tr key={rowId} className={rowIdx % 2 === 0 ? "bg-white" : "bg-gray-50"}>
										<td className="px-4 py-3 font-medium text-gray-900">{field.label}</td>
										{validRecords.map((record, colIdx) => {
											const fieldValue = record.fields[field.apiName];
											const displayValue = fieldValue?.displayValue ?? fieldValue?.value ?? "—";
											const cellKey = `${field.apiName}-${colIdx}`;
											const isPreferred = preferences[field.apiName] === record.key.recordId;

											return (
												<td key={cellKey} className="px-4 py-3">
													<button
														onClick={() => onPreferenceChange(field.apiName, record.key.recordId)}
														className={`w-full text-left px-3 py-2 rounded transition-all ${
															isPreferred ? "bg-blue-100 border-2 border-blue-500" : "bg-gray-100 border-2 border-gray-200 hover:border-gray-300"
														}`}
													>
														<div className="flex items-center gap-2">
															<div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${isPreferred ? "border-blue-500 bg-blue-500" : "border-gray-300"}`}>
																{isPreferred && <div className="w-2 h-2 bg-white rounded-full" />}
															</div>
															<span className={isPreferred ? "font-semibold text-blue-900" : "text-gray-700"}>{String(displayValue)}</span>
														</div>
													</button>
												</td>
											);
										})}
										<td className="px-4 py-3 text-center">
											{preferences[field.apiName] && (
												<span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded text-xs font-medium">
													Selected
												</span>
											)}
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>

				{fieldsWithValues.length === 0 && (
					<p className="text-gray-500 text-sm text-center py-6">No comparable fields with values found in these records.</p>
				)}

				{/* Merged Success State */}
				{merged && (
					<div className="mt-4 flex items-center justify-center border-t pt-4">
						<div className="flex items-center gap-2 text-green-700 bg-green-50 px-4 py-3 rounded-lg">
							<CheckCircle2 className="w-5 h-5 flex-shrink-0" />
							<span className="font-medium">Merged and deleted. The duplicate record has been permanently removed.</span>
						</div>
					</div>
				)}

				{/* Action Buttons */}
				{!merged && (
					<div className="mt-4 flex items-center justify-between border-t pt-4">
						<p className="text-sm text-gray-600">
							{survivorRecordId === null
								? "Choose which record survives, then pick preferred values for it or merge the duplicate."
								: !hasPreferences
									? "Pick at least one preferred value to apply, or merge the duplicate."
									: "Ready to apply the preferred values to the surviving record."}
							{applyResultMessage && <span className="ml-2 font-medium text-gray-900">{applyResultMessage}</span>}
							{mergeResultMessage && <span className="ml-2 font-medium text-gray-900">{mergeResultMessage}</span>}
						</p>
						<div className="flex items-center gap-2">
							<Button variant="destructive" onClick={() => setConfirmOpen(true)} disabled={!canApply}>
								{applying ? "Applying…" : "Apply Preferred Values"}
							</Button>
							<Button variant="destructive" onClick={() => setMergeConfirmOpen(true)} disabled={!canMerge || !onMerge}>
								{merging ? "Merging…" : "Merge and Delete Duplicate"}
							</Button>
						</div>
					</div>
				)}
			</CardContent>

			<Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Apply preferred values</DialogTitle>
						<DialogDescription>
							This writes the {Object.keys(preferences).length} selected field value
							{Object.keys(preferences).length === 1 ? "" : "s"} to the surviving record in Salesforce right now. The
							other record is not deleted or merged — completing the actual merge still requires a person to finish
							separately. This cannot be undone from here.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={applying}>
							Cancel
						</Button>
						<Button
							variant="destructive"
							onClick={() => {
								onApply();
								setConfirmOpen(false);
							}}
							disabled={applying}
						>
							{applying ? "Applying…" : "Apply Preferred Values"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog open={mergeConfirmOpen} onOpenChange={setMergeConfirmOpen}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Merge and delete duplicate</DialogTitle>
						<DialogDescription>
							This will permanently delete the non-surviving record and reparent all of its related records to the survivor. This is irreversible and cannot be undone.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" onClick={() => setMergeConfirmOpen(false)} disabled={merging}>
							Cancel
						</Button>
						<Button
							variant="destructive"
							onClick={() => {
								onMerge?.();
								setMergeConfirmOpen(false);
							}}
							disabled={merging}
						>
							{merging ? "Merging…" : "Merge and Delete Duplicate"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</Card>
	);
}
