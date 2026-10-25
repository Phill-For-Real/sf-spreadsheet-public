import { Package } from "lucide-react";
import type { LinkedAsset } from "../../types/financialSpread";

interface LinkedAssetCardProps {
	asset: LinkedAsset;
}

/**
 * Displays identifying information about a linked Asset (inventory, equipment, etc.)
 * for an ABL NOLV Waterfall Financial Spread in the workbench UI. Shows the asset's
 * name, description, and key contextual fields.
 */
export function LinkedAssetCard({ asset }: LinkedAssetCardProps) {
	// Filter out null values and create display entries
	const fieldEntries = Object.entries(asset.fields)
		.filter(([, value]) => value !== null && value !== "")
		.slice(0, 3); // Show up to 3 fields

	return (
		<div className="rounded-md border border-gray-200 bg-white p-3">
			<div className="flex items-start gap-3">
				<div className="flex-shrink-0 pt-0.5">
					<Package className="size-4 text-purple-600" />
				</div>
				<div className="flex-1 min-w-0">
					<div className="flex items-center gap-2 mb-1">
						<h3 className="text-sm font-medium text-gray-900 truncate">{asset.name}</h3>
						<span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-purple-50 text-purple-700">
							Asset
						</span>
					</div>
					{asset.description && (
						<p className="text-xs text-gray-600 mb-1 line-clamp-2">{asset.description}</p>
					)}
					{fieldEntries.length > 0 && (
						<ul className="space-y-0.5 text-xs text-gray-600">
							{fieldEntries.map(([key, value]) => (
								<li key={key} className="truncate">
									<span className="font-medium">{key}:</span> <span className="text-gray-700">{value}</span>
								</li>
							))}
						</ul>
					)}
				</div>
			</div>
		</div>
	);
}
