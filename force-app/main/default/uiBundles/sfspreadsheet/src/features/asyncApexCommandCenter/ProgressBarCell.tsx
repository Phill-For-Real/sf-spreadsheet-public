import type { ICellRendererParams } from "ag-grid-community";
import { computeProgressPercent } from "./progressCalculation";
import type { UnifiedJobRecord } from "../../data/asyncJobService";

export function ProgressBarCell(props: ICellRendererParams<UnifiedJobRecord>) {
	const { data } = props;
	if (!data) {
		return null;
	}

	const progressPercent = computeProgressPercent(data.jobItemsProcessed, data.totalJobItems);

	if (progressPercent === null) {
		return <div className="text-sm text-gray-500">N/A</div>;
	}

	return (
		<div className="flex flex-col gap-1">
			<div className="h-6 w-full overflow-hidden rounded-full bg-gray-200">
				<div
					className="h-full bg-blue-500 transition-all duration-300"
					style={{
						width: `${progressPercent}%`,
					}}
				/>
			</div>
			<div className="text-xs text-gray-600">
				{data.jobItemsProcessed} / {data.totalJobItems}
			</div>
		</div>
	);
}
