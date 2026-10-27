import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "../../components/ui/button";
import { SpreadsheetGrid, type SpreadsheetRowData } from "../../components/SpreadsheetGrid/SpreadsheetGrid";
import { buildRuleFlagsColumn } from "../../components/SpreadsheetGrid/gridColumnBuilder";
import { useDraftStore } from "../../editing/draftStore";
import { evaluateRules, type RuleViolation } from "../../editing/rowRules";
import { applyBulkEdit } from "../../editing/commands";
import {
	USAGE_VALIDATION_RULES,
	createDuplicateDetectionRule,
	type UsageEntryRow,
} from "../../editing/usageValidationRules";
import { useAutosave, type AutosaveOutcome } from "../../hooks/useAutosave";
import { getUsageEntitlementEntryRepository } from "../../data/repositories/createUsageEntitlementEntryRepository";
import type { FieldMetadata, LoadedRecord } from "../../types/record";

/**
 * Subscription Usage Validation page: displays UsageEntitlementEntry records
 * in a spreadsheet grid with rule-based flagging for variance anomalies and
 * duplicate transactions, plus a "Recalculate Closing Balance" bulk action.
 */
export default function SubscriptionUsageValidationPage() {
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [fieldMetadata, setFieldMetadata] = useState<FieldMetadata[]>([]);
	const [records, setRecords] = useState<LoadedRecord[]>([]);
	const [selectedRows, setSelectedRows] = useState<SpreadsheetRowData[]>([]);
	const [allDuplicateRules, setAllDuplicateRules] = useState<ReturnType<typeof createDuplicateDetectionRule>[]>([]);

	const draftCount = useDraftStore((s) => s.draftCount());
	const discardAll = useDraftStore((s) => s.discardAll);

	// Load data on mount
	useEffect(() => {
		const loadData = async () => {
			try {
				setLoading(true);
				setError(null);

				const repository = getUsageEntitlementEntryRepository();
				const [metadata, pageResult] = await Promise.all([
					repository.getFieldMetadata(),
					repository.loadPage({
						fields: [
							"TransactionDate",
							"EntitlementBucketId",
							"OpeningBalance",
							"TransactionQuantity",
							"ClosingBalance",
							"TransactionType",
							"TransactionReason",
							"LastModifiedDate",
						],
						first: 100,
					}),
				]);

				setFieldMetadata(metadata);
				setRecords(pageResult.records);

				// Load records into draft store
				useDraftStore.getState().loadRecords(pageResult.records);
				useDraftStore.getState().setFieldMetadata("UsageEntitlementEntry", metadata);

				// Create duplicate rule with access to all records
				const usageRows: UsageEntryRow[] = pageResult.records.map((record) => ({
					openingBalance: Number(record.fields.OpeningBalance?.value ?? 0),
					transactionQuantity: Number(record.fields.TransactionQuantity?.value ?? 0),
					closingBalance: Number(record.fields.ClosingBalance?.value ?? 0),
					entitlementBucketId: String(record.fields.EntitlementBucketId?.value ?? ""),
					transactionDate: String(record.fields.TransactionDate?.value ?? ""),
				}));
				const duplicateRule = createDuplicateDetectionRule(usageRows);
				setAllDuplicateRules([duplicateRule]);
			} catch (err) {
				setError(err instanceof Error ? err.message : "Failed to load data");
			} finally {
				setLoading(false);
			}
		};

		discardAll();
		void loadData();
	}, [discardAll]);

	// Convert records to grid row data
	const rowData: SpreadsheetRowData[] = useMemo(
		() =>
			records.map((record) => ({
				objectApiName: record.key.objectApiName,
				recordId: record.key.recordId,
			})),
		[records],
	);

	// Prepare rules for evaluation (combine static variance rule with dynamic duplicate rule)
	const allRules = useMemo(
		() => [...USAGE_VALIDATION_RULES, ...allDuplicateRules],
		[allDuplicateRules],
	);

	// Evaluate all rules against all records
	const usageEntryRows: UsageEntryRow[] = useMemo(
		() =>
			records.map((record) => ({
				openingBalance: Number(record.fields.OpeningBalance?.value ?? 0),
				transactionQuantity: Number(record.fields.TransactionQuantity?.value ?? 0),
				closingBalance: Number(record.fields.ClosingBalance?.value ?? 0),
				entitlementBucketId: String(record.fields.EntitlementBucketId?.value ?? ""),
				transactionDate: String(record.fields.TransactionDate?.value ?? ""),
			})),
		[records],
	);

	const violationsByIndex = useMemo(() => {
		const violations = evaluateRules(usageEntryRows, allRules);
		const byIndex = new Map<number, RuleViolation[]>();
		usageEntryRows.forEach((row, idx) => {
			if (violations.has(row)) {
				const viols = violations.get(row);
				if (viols) {
					byIndex.set(idx, viols);
				}
			}
		});
		return byIndex;
	}, [usageEntryRows, allRules]);

	const getViolations = useCallback(
		(row: SpreadsheetRowData) => {
			const index = records.findIndex((r) => r.key.recordId === row.recordId);
			return violationsByIndex.get(index) ?? [];
		},
		[records, violationsByIndex],
	);

	// Autosave
	const saveChanges = useCallback(async (): Promise<AutosaveOutcome> => {
		const state = useDraftStore.getState();
		const drafts = Array.from(state.drafts.values());

		if (drafts.length === 0) return { successes: [], failures: [] };

		// Group drafts by record ID
		const changesByRecord = new Map<string, { fieldApiName: string; value: unknown }[]>();
		for (const draft of drafts) {
			const recordId = draft.key.recordId;
			if (!changesByRecord.has(recordId)) changesByRecord.set(recordId, []);
			changesByRecord.get(recordId)!.push({
				fieldApiName: draft.key.fieldApiName,
				value: draft.newValue,
			});
		}

		// Convert to RecordChange format
		const changes = Array.from(changesByRecord.entries()).map(([recordId, fields]) => ({
			recordId,
			fields: Object.fromEntries(fields.map((f) => [f.fieldApiName, f.value])),
		}));

		const repository = getUsageEntitlementEntryRepository();
		const result = await repository.updateRecords(changes);

		// Mark saved and update records
		state.markSaved(result.successes, result.refreshedRecords);
		setRecords((prev) => {
			const byId = new Map(prev.map((r) => [r.key.recordId, r]));
			for (const refreshed of result.refreshedRecords) {
				byId.set(refreshed.key.recordId, refreshed);
			}
			return Array.from(byId.values());
		});

		return {
			successes: result.successes as unknown[],
			failures: result.failures as unknown[],
		};
	}, []);

	const { status: autosaveStatus, message: autosaveMessage } = useAutosave({
		draftCount,
		save: saveChanges,
		delayMs: 800,
	});

	// "Recalculate Closing Balance for Selected" button
	const handleRecalculateClosingBalance = useCallback(() => {
		if (selectedRows.length === 0) return;

		const edits = selectedRows.map((row) => {
			const record = records.find((r) => r.key.recordId === row.recordId);
			if (!record) return null;

			const openingBalance = record.fields.OpeningBalance?.value ?? 0;
			const transactionQuantity = record.fields.TransactionQuantity?.value ?? 0;
			const newClosingBalance = (openingBalance as number) + (transactionQuantity as number);

			return {
				key: {
					objectApiName: "UsageEntitlementEntry",
					recordId: row.recordId,
					fieldApiName: "ClosingBalance",
				},
				value: newClosingBalance,
			};
		});

		const validEdits = edits.filter((e) => e !== null);
		if (validEdits.length > 0) {
			applyBulkEdit(validEdits, `Recalculate Closing Balance for ${validEdits.length} row(s)`);
		}
	}, [selectedRows, records]);

	if (error) {
		return (
			<div className="flex items-center justify-center h-full">
				<div className="text-red-600">Error: {error}</div>
			</div>
		);
	}

	return (
		<div className="h-full w-full flex flex-col">
			<div className="flex-shrink-0 border-b bg-white p-4">
				<div className="flex items-center justify-between">
					<div className="flex items-center gap-4">
						<h1 className="text-lg font-semibold">Subscription Usage Validation</h1>
						{autosaveStatus !== "idle" && (
							<div className="text-sm text-muted-foreground">
								{autosaveStatus === "pending" && "Waiting to save..."}
								{autosaveStatus === "saving" && "Saving..."}
								{autosaveStatus === "success" && "Saved"}
								{autosaveStatus === "error" && autosaveMessage}
							</div>
						)}
					</div>
					<Button
						onClick={handleRecalculateClosingBalance}
						disabled={selectedRows.length === 0 || loading}
						variant="outline"
						size="sm"
					>
						Recalculate Closing Balance ({selectedRows.length})
					</Button>
				</div>
			</div>

			<div className="flex-1 overflow-hidden">
				<SpreadsheetGrid
					rowData={rowData}
					fieldMetadata={fieldMetadata}
					loading={loading}
					columnOptions={{
						extraColumns: [buildRuleFlagsColumn(getViolations)],
					}}
					onSelectionChanged={setSelectedRows}
				/>
			</div>
		</div>
	);
}
