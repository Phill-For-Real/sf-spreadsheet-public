import { Building2, User, MapPin } from "lucide-react";
import type { SubjectDetails } from "../../types/financialSpread";

interface SubjectDetailsCardProps {
	details: SubjectDetails;
}

/**
 * Displays identifying information about the subject entity (Account, Contact,
 * or Location) for a Financial Spread in the workbench UI. Shows the subject's
 * display name along with key contextual fields.
 */
export function SubjectDetailsCard({ details }: SubjectDetailsCardProps) {
	const getIcon = () => {
		switch (details.objectApiName) {
			case "Account":
				return <Building2 className="size-4 text-blue-600" />;
			case "Contact":
				return <User className="size-4 text-green-600" />;
			case "Location":
				return <MapPin className="size-4 text-orange-600" />;
			default:
				return null;
		}
	};

	const getTypeBadgeColor = () => {
		switch (details.objectApiName) {
			case "Account":
				return "bg-blue-50 text-blue-700";
			case "Contact":
				return "bg-green-50 text-green-700";
			case "Location":
				return "bg-orange-50 text-orange-700";
			default:
				return "bg-gray-50 text-gray-700";
		}
	};

	const getTypeLabel = () => {
		switch (details.objectApiName) {
			case "Account":
				return "Business";
			case "Contact":
				return "Guarantor";
			case "Location":
				return "CRE Property";
			default:
				return details.objectApiName;
		}
	};

	// Filter out null values and create display entries
	const fieldEntries = Object.entries(details.fields)
		.filter(([, value]) => value !== null && value !== "")
		.slice(0, 3); // Show up to 3 fields

	return (
		<div className="rounded-md border border-gray-200 bg-white p-3">
			<div className="flex items-start gap-3">
				<div className="flex-shrink-0 pt-0.5">{getIcon()}</div>
				<div className="flex-1 min-w-0">
					<div className="flex items-center gap-2 mb-1">
						<h3 className="text-sm font-medium text-gray-900 truncate">{details.displayName}</h3>
						<span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${getTypeBadgeColor()}`}>
							{getTypeLabel()}
						</span>
					</div>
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
