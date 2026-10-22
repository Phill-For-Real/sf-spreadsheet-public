import { AlertTriangle } from "lucide-react";
import { Alert, AlertTitle, AlertDescription } from "../ui/alert";
import type { DraftEntry } from "../../editing/draftStore";

export interface ValidationSummaryProps {
	invalidDrafts: DraftEntry[];
}

/**
 * Pre-save error summary. Lists every field with a validation error so the
 * user can jump to and fix each one before attempting to save — validation
 * errors always block the whole record from being submitted (see
 * saveCoordinator.ts's `buildSavePlan`), so this is the single place users
 * check before clicking Save.
 */
export function ValidationSummary({ invalidDrafts }: ValidationSummaryProps) {
	if (invalidDrafts.length === 0) return null;

	return (
		<Alert variant="destructive" role="alert">
			<AlertTriangle />
			<AlertTitle>
				{invalidDrafts.length} field{invalidDrafts.length === 1 ? "" : "s"} with validation errors
			</AlertTitle>
			<AlertDescription>
				<ul className="mt-1 space-y-1">
					{invalidDrafts.map((draft) => (
						<li key={`${draft.key.objectApiName}:${draft.key.recordId}:${draft.key.fieldApiName}`}>
							<span className="font-medium">
								{draft.key.objectApiName} {draft.key.recordId.slice(-6)} · {draft.key.fieldApiName}
							</span>
							: {draft.validationErrors.join(" ")}
						</li>
					))}
				</ul>
			</AlertDescription>
		</Alert>
	);
}
