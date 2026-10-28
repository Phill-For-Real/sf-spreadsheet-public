import { useCallback, useEffect, useState } from "react";
import { AlertCircle, ChevronDown, Loader } from "lucide-react";
import { Button } from "../../components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { SpreadsheetGrid, type SpreadsheetRowData } from "../../components/SpreadsheetGrid/SpreadsheetGrid";
import { MockModeBanner } from "../../components/layout/MockModeBanner";
import { useDraftStore, buildFieldKey } from "../../editing/draftStore";
import { applyBulkEdit } from "../../editing/commands";
import { isMockModeActive } from "../../data/repositories/createRepository";
import { getAccountRepository } from "../../data/repositories/createAccountRepository";
import {
	computeHealthScore,
	RISK_LEVELS,
	deriveRiskLevelFromScore,
} from "../../editing/mockHealthScore";
import type { FieldMetadata, LoadedRecord } from "../../types/record";

/**
 * Customer Health Risk Register page: display a grid of Accounts with:
 * - Computed (synthetic, never-saved) Health Score (0-100)
 * - Editable Risk Level (Low/Medium/High/Critical, never-saved)
 * - Editable Proposed Action (free text, never-saved)
 * - Editable Intervention Owner (free text, never-saved)
 * - Bulk action to set Risk Level for multiple selected rows
 *
 * All synthetic fields are stage-only and never call Salesforce updateRecords.
 */
export default function CustomerHealthRiskRegisterPage() {
	const mockMode = isMockModeActive();
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [rowData, setRowData] = useState<SpreadsheetRowData[]>([]);
	const [fieldMetadata, setFieldMetadata] = useState<FieldMetadata[]>([]);
	const [selectedRows, setSelectedRows] = useState<SpreadsheetRowData[]>([]);

	// Load Accounts on mount
	useEffect(() => {
		async function loadAccounts() {
			try {
				setLoading(true);
				setError(null);

				// Clear any prior drafts
				useDraftStore.getState().discardAll();

				const repository = getAccountRepository();

				// Load Account data
				const pageResult = await repository.loadPage({
					fields: ["Name", "Industry", "Type"],
					first: 30,
				});

				// Get field metadata for real Account fields
				const realMetadata = await repository.getFieldMetadata(["Name", "Industry", "Type"]);

				// Build synthetic field metadata for this use case
				const syntheticMetadata: FieldMetadata[] = [
					{
						objectApiName: "Account",
						fieldApiName: "__healthScore",
						label: "Health Score",
						dataType: "number",
						updateable: false,
						calculated: true,
						required: false,
					},
					{
						objectApiName: "Account",
						fieldApiName: "__riskLevel",
						label: "Risk Level",
						dataType: "picklist",
						updateable: true,
						calculated: false,
						required: false,
						picklistValues: RISK_LEVELS.map((value) => ({
							value,
							label: value,
							active: true,
							defaultValue: false,
						})),
					},
					{
						objectApiName: "Account",
						fieldApiName: "__proposedAction",
						label: "Proposed Action",
						dataType: "string",
						updateable: true,
						calculated: false,
						required: false,
						length: 1000,
					},
					{
						objectApiName: "Account",
						fieldApiName: "__interventionOwner",
						label: "Intervention Owner",
						dataType: "string",
						updateable: true,
						calculated: false,
						required: false,
						length: 255,
					},
				];

				// Inject synthetic field values into each loaded record
				const enrichedRecords: LoadedRecord[] = pageResult.records.map((record) => {
					const healthScore = computeHealthScore(record.key.recordId);
					const defaultRiskLevel = deriveRiskLevelFromScore(healthScore);

					return {
						...record,
						fields: {
							...record.fields,
							__healthScore: {
								value: healthScore,
								displayValue: String(healthScore),
							},
							__riskLevel: {
								value: defaultRiskLevel,
								displayValue: defaultRiskLevel,
							},
							__proposedAction: {
								value: "",
								displayValue: "",
							},
							__interventionOwner: {
								value: "",
								displayValue: "",
							},
						},
					};
				});

				// Load enriched records and metadata into the draft store
				useDraftStore.getState().loadRecords(enrichedRecords);
				useDraftStore.getState().setFieldMetadata("Account", [
					...realMetadata,
					...syntheticMetadata,
				]);

				// Set row data for the grid (just identities)
				setRowData(
					enrichedRecords.map((record) => ({
						objectApiName: record.key.objectApiName,
						recordId: record.key.recordId,
					}))
				);

				// Set field metadata for the grid
				setFieldMetadata([...realMetadata, ...syntheticMetadata]);
			} catch (err) {
				setError(err instanceof Error ? err.message : "Failed to load Accounts");
				console.error("Error loading accounts:", err);
			} finally {
				setLoading(false);
			}
		}

		loadAccounts();
	}, []);

	// Handle bulk risk level assignment
	const handleBulkSetRiskLevel = useCallback(
		(riskLevel: string) => {
			if (selectedRows.length === 0) {
				setError("Please select at least one account");
				return;
			}

			const edits = selectedRows.map((row) => ({
				key: buildFieldKey("Account", row.recordId, "__riskLevel"),
				value: riskLevel,
			}));

			applyBulkEdit(edits, `Bulk risk classification: ${riskLevel}`);
			setError(null);
		},
		[selectedRows]
	);

	return (
		<div className="flex h-[calc(100vh-4rem)] flex-col gap-4 p-4">
			{mockMode && <MockModeBanner />}

			{/* Information banner */}
			<Alert className="bg-blue-50 border-blue-200">
				<AlertCircle className="h-4 w-4 text-blue-600" />
				<AlertDescription className="text-blue-800">
					Changes here are for planning only and are not saved to Salesforce.
				</AlertDescription>
			</Alert>

			{/* Toolbar */}
			<div className="flex items-center gap-2">
				<span className="text-sm text-gray-600">
					{selectedRows.length > 0 && `${selectedRows.length} account(s) selected`}
				</span>
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button
							variant="outline"
							size="sm"
							disabled={selectedRows.length === 0 || loading}
							className="gap-2"
						>
							Set Risk Level for Selected
							<ChevronDown className="h-4 w-4" />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="start">
						{RISK_LEVELS.map((level) => (
							<DropdownMenuItem
								key={level}
								onClick={() => handleBulkSetRiskLevel(level)}
							>
								{level}
							</DropdownMenuItem>
						))}
					</DropdownMenuContent>
				</DropdownMenu>
			</div>

			{/* Error banner */}
			{error && (
				<Alert variant="destructive">
					<AlertCircle className="h-4 w-4" />
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			)}

			{/* Loading state */}
			{loading && (
				<div className="flex items-center justify-center h-full gap-2">
					<Loader className="h-6 w-6 animate-spin" />
					<span>Loading accounts...</span>
				</div>
			)}

			{/* Grid */}
			{!loading && (
				<div className="flex-1 overflow-hidden">
					<SpreadsheetGrid
						rowData={rowData}
						fieldMetadata={fieldMetadata}
						loading={loading}
						onSelectionChanged={setSelectedRows}
					/>
				</div>
			)}
		</div>
	);
}
