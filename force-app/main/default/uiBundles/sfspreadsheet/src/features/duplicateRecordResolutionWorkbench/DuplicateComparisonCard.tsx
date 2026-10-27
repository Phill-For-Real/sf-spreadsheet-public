import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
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
}

export default function DuplicateComparisonCard({
	candidateSet,
	records,
	preferences,
	onPreferenceChange,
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
								{validRecords.map((record, idx) => (
									<th key={`record-${idx}`} className="text-left px-4 py-3 font-semibold text-gray-700">
										Record {idx + 1}
										<br />
										<span className="font-normal text-xs text-gray-500">{record.key.recordId}</span>
									</th>
								))}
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
			</CardContent>
		</Card>
	);
}
