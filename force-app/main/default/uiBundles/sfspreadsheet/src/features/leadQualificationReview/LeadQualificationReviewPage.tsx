import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { MockModeBanner } from "../../components/layout/MockModeBanner";
import { SpreadsheetGrid } from "../../components/SpreadsheetGrid/SpreadsheetGrid";
import { buildRuleFlagsColumn } from "../../components/SpreadsheetGrid/gridColumnBuilder";
import type { SpreadsheetRowData } from "../../components/SpreadsheetGrid/gridColumnBuilder";
import { useDraftStore } from "../../editing/draftStore";
import { applyBulkEdit } from "../../editing/commands";
import { evaluateRules } from "../../editing/rowRules";
import { LEAD_QUALIFICATION_RULES, type QualifiableLead } from "../../editing/leadQualificationRules";
import { useAutosave } from "../../hooks/useAutosave";
import { isMockModeActive } from "../../data/repositories/createRepository";
import { getLeadRepository } from "../../data/repositories/createLeadRepository";
import type { FieldKey, LoadedRecord } from "../../types/record";
import type { QueryOptions } from "../../types/recordRepository";

export default function LeadQualificationReviewPage() {
	const repository = useMemo(() => getLeadRepository(), []);
	const [records, setRecords] = useState<LoadedRecord[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [selectedRowIds, setSelectedRowIds] = useState<Set<string>>(new Set());
	const [assigneeOwnerId, setAssigneeOwnerId] = useState("");
	const draftCount = useDraftStore((s) => s.draftCount());
	const mockMode = isMockModeActive();

	// Load field metadata and records on mount.
	useEffect(() => {
		const loadData = async () => {
			try {
				setLoading(true);
				setError(null);

				// Discard any previous drafts on mount.
				useDraftStore.getState().discardAll();

				// Load field metadata.
				const leadFields = ["FirstName", "LastName", "Company", "Email", "Phone", "Status", "Rating", "LeadSource", "OwnerId", "LastModifiedDate"];
				const metadata = await repository.getFieldMetadata(leadFields);
				useDraftStore.getState().setFieldMetadata("Lead", metadata);

				// Load first page of leads.
				const queryOptions: QueryOptions = {
					fields: leadFields,
					first: 100,
				};
				const pageResult = await repository.loadPage(queryOptions);
				useDraftStore.getState().loadRecords(pageResult.records);
				setRecords(pageResult.records);
			} catch (err) {
				setError(err instanceof Error ? err.message : "Failed to load leads");
			} finally {
				setLoading(false);
			}
		};

		void loadData();
	}, [repository]);

	// Build rule violations map from loaded records, keyed by recordId — never
	// by the row object's own reference, since getViolations below always
	// looks a row up via a freshly-built SpreadsheetRowData, not the exact
	// QualifiableLead object evaluateRules was called with.
	const violationsByRecordId = useMemo(() => {
		const qualifiableRows: QualifiableLead[] = records.map((record) => ({
			recordId: record.key.recordId,
			company: record.fields.Company?.value,
			email: record.fields.Email?.value,
			phone: record.fields.Phone?.value,
			rating: record.fields.Rating?.value,
		}));
		return evaluateRules(qualifiableRows, LEAD_QUALIFICATION_RULES, (row) => row.recordId);
	}, [records]);

	// Resolve violations for a grid row.
	const getViolations = useCallback(
		(row: SpreadsheetRowData) => violationsByRecordId.get(row.recordId) ?? [],
		[violationsByRecordId],
	);

	// Get field metadata for the grid. Keyed off `records` (not an empty
	// dependency array) since metadata loads asynchronously in the same
	// effect that populates `records` — recomputing only on mount would
	// permanently capture the empty store state from before that effect ran.
	const fieldMetadata = useMemo(() => {
		return Array.from(useDraftStore.getState().fieldMetadata.values()).filter((m) => m.objectApiName === "Lead");
	}, [records]);

	// Handle bulk assign-to-owner action.
	const handleBulkAssign = useCallback(() => {
		if (!assigneeOwnerId.trim()) {
			setError("Please enter an Owner ID");
			return;
		}
		if (selectedRowIds.size === 0) {
			setError("Please select at least one row");
			return;
		}

		const edits: { key: FieldKey; value: unknown }[] = Array.from(selectedRowIds).map((recordId) => ({
			key: { objectApiName: "Lead", recordId, fieldApiName: "OwnerId" },
			value: assigneeOwnerId,
		}));

		applyBulkEdit(edits, `Assign ${selectedRowIds.size} lead${selectedRowIds.size === 1 ? "" : "s"} to ${assigneeOwnerId}`);
		setAssigneeOwnerId("");
		setSelectedRowIds(new Set());
		setError(null);
	}, [selectedRowIds, assigneeOwnerId]);

	// Autosave: read the current draft state and save all dirty records.
	const saveChanges = useCallback(async () => {
		const store = useDraftStore.getState();
		const modifiedRecords = new Map<string, Record<string, unknown>>();

		// Gather all dirty cells grouped by recordId.
		for (const [draftKey, draft] of store.drafts) {
			const match = draftKey.match(/^Lead:([^:]+):(.+)$/);
			if (!match) continue;
			const recordId = match[1];
			const fieldApiName = match[2];

			if (!modifiedRecords.has(recordId)) {
				modifiedRecords.set(recordId, {});
			}
			modifiedRecords.get(recordId)![fieldApiName] = draft.newValue;
		}

		if (modifiedRecords.size === 0) {
			return { successes: [], failures: [] };
		}

		const changes = Array.from(modifiedRecords.entries()).map(([recordId, fields]) => ({
			recordId,
			fields,
		}));

		const result = await repository.updateRecords(changes);

		// Update draft store based on save result.
		store.markSaved(result.successes, result.refreshedRecords);
		for (const failure of result.failures) {
			store.setRowStatus({ objectApiName: "Lead", recordId: failure.recordId }, {
				status: "error",
				message: failure.message,
			});
		}

		return {
			successes: result.successes,
			failures: result.failures,
		};
	}, [repository]);

	const autosaveResult = useAutosave({ draftCount, save: saveChanges });

	// Build row data for the grid.
	const rowData: SpreadsheetRowData[] = useMemo(
		() =>
			records.map((record) => ({
				objectApiName: record.key.objectApiName,
				recordId: record.key.recordId,
			})),
		[records],
	);

	if (loading) {
		return (
			<div className="flex h-screen items-center justify-center">
				<Loader2 className="h-8 w-8 animate-spin" />
			</div>
		);
	}

	return (
		<div className="flex h-[calc(100vh-4rem)] flex-col">
			{mockMode && <MockModeBanner />}

			<div className="flex flex-1 flex-col overflow-hidden p-4">
				<Card className="mb-4">
					<CardHeader>
						<CardTitle>Lead Qualification Review</CardTitle>
					</CardHeader>
					<CardContent className="space-y-4">
						{error && (
							<Alert variant="destructive">
								<AlertCircle className="h-4 w-4" />
								<AlertDescription>{error}</AlertDescription>
							</Alert>
						)}

						<div className="flex flex-wrap gap-2">
							<Input
								placeholder="Owner ID (or paste a target owner ID)"
								value={assigneeOwnerId}
								onChange={(e) => setAssigneeOwnerId(e.target.value)}
								className="w-64"
							/>
							<Button onClick={handleBulkAssign} disabled={selectedRowIds.size === 0}>
								Assign Selected ({selectedRowIds.size}) to Owner
							</Button>
						</div>

						<div className="flex items-center justify-between">
							<div className="text-sm text-muted-foreground">
								{draftCount} unsaved changes • {selectedRowIds.size} selected
							</div>
							<div className="text-sm">
								{autosaveResult.status === "saving" && "Autosaving..."}
								{autosaveResult.status === "success" && <span className="text-green-600">{autosaveResult.message}</span>}
								{autosaveResult.status === "error" && <span className="text-red-600">{autosaveResult.message}</span>}
								{autosaveResult.status === "pending" && <span className="text-blue-600">Autosave pending...</span>}
							</div>
						</div>
					</CardContent>
				</Card>

				<div className="flex-1 overflow-hidden rounded border">
					<SpreadsheetGrid
						rowData={rowData}
						fieldMetadata={fieldMetadata}
						loading={loading}
						columnOptions={{
							extraColumns: [buildRuleFlagsColumn(getViolations)],
						}}
						onSelectionChanged={(selectedRows) => {
							setSelectedRowIds(new Set(selectedRows.map((r) => r.recordId)));
						}}
					/>
				</div>
			</div>
		</div>
	);
}
