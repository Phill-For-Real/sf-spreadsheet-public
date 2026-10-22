import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useShallow } from "zustand/react/shallow";
import { AlertCircle, ChevronLeft, Plus, Redo2, Trash2, Undo2 } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "../../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { StatusBar } from "../../components/StatusBar/StatusBar";
import { FinancialStatementGrid } from "../../components/FinancialStatementGrid/FinancialStatementGrid";
import { isMockModeActive } from "../../data/repositories/createRepository";
import { getFinancialSpreadRepository } from "../../data/repositories/createFinancialSpreadRepository";
import { useDraftStore } from "../../editing/draftStore";
import { useAutosave } from "../../hooks/useAutosave";
import { financialLineValueRegistry } from "../../editing/financialLineValueRegistry";
import { saveFinancialChanges } from "../../editing/financialSaveCoordinator";
import type { FieldMetadata } from "../../types/record";
import type { LineItemTemplateRow, Period, PeriodType, SpreadSummary } from "../../types/financialSpread";

const FINANCIAL_LINE_VALUE_OBJECT = "Financial_Line_Value__c";

/** Builds FieldMetadata for every editable line item across every loaded statement template, registered once per code (period-independent) — matching the draft store's existing Map<"objectApiName:fieldApiName"> shape with no changes to the store itself. */
function buildFieldMetadataForTemplates(templates: LineItemTemplateRow[]): FieldMetadata[] {
	return templates
		.filter((row) => !row.isCalculated)
		.map((row) => ({
			objectApiName: FINANCIAL_LINE_VALUE_OBJECT,
			fieldApiName: row.code,
			label: row.label,
			dataType: "currency" as const,
			updateable: row.isEditable,
			calculated: row.isCalculated,
			required: false,
		}));
}

/**
 * Loads one Financial_Spread__c's periods, line values, and the statement
 * templates applicable to its subject (via Spread_Subject_Mapping__mdt —
 * never hardcoded), then renders one FinancialStatementGrid per applicable
 * statement type. The subject-mapping-driven template selection is what
 * makes an Account spread show Income Statement + Balance Sheet while a
 * Contact spread shows only the Personal Financial Statement, without this
 * component knowing which subject type it's looking at.
 */
export default function FinancialStatementWorkbench() {
	const { spreadId } = useParams<{ spreadId: string }>();
	const navigate = useNavigate();
	const repository = useMemo(() => getFinancialSpreadRepository(), []);
	const mockMode = isMockModeActive();

	const [spread, setSpread] = useState<SpreadSummary | null>(null);
	const [periods, setPeriods] = useState<Period[]>([]);
	const [templatesByStatementType, setTemplatesByStatementType] = useState<Record<string, LineItemTemplateRow[]>>({});
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [newPeriodOpen, setNewPeriodOpen] = useState(false);
	const [newPeriodLabel, setNewPeriodLabel] = useState("");
	const [newPeriodEndDate, setNewPeriodEndDate] = useState("");
	const [newPeriodType, setNewPeriodType] = useState<PeriodType>("Historical");
	/**
	 * Common-size ("vertical") analysis toggle — purely a display-layer
	 * concern threaded down to FinancialStatementGrid/buildPeriodColumn (see
	 * financialGridColumnBuilder.ts's header comment). Never touches
	 * draftStore data: the Income Statement renders as % of Net Revenue and
	 * the Balance Sheet as % of Total Assets while this is on, but every
	 * cell's underlying value getter/setter keeps reading and writing raw
	 * dollar amounts, so toggling it never alters what gets saved.
	 */
	const [isVerticalAnalysis, setIsVerticalAnalysis] = useState(false);

	const { modifiedRecordCount, errorCount, canUndo, canRedo } = useDraftStore(
		useShallow((s) => ({
			modifiedRecordCount: s.modifiedRecordCount(),
			errorCount: s.errorCount(),
			canUndo: s.canUndo(),
			canRedo: s.canRedo(),
		})),
	);

	const loadAll = useCallback(async () => {
		if (!spreadId) return;
		setLoading(true);
		setError(null);
		try {
			const [loadedSpread, { periods: loadedPeriods, values }] = await Promise.all([
				repository.getSpread(spreadId),
				repository.loadSpread(spreadId),
			]);

			if (!loadedSpread) {
				setError(`Spread ${spreadId} was not found.`);
				return;
			}
			setSpread(loadedSpread);
			setPeriods(loadedPeriods);

			// Populate the registry with every already-saved cell's record ID so
			// the next save correctly performs an Update rather than a Create.
			financialLineValueRegistry.clear();
			for (const value of values) {
				if (value.lineValueId) {
					financialLineValueRegistry.set(value.periodId, value.lineItemCode, value.lineValueId);
				}
			}

			// Seed the draft store's baseline with one synthetic "record" per
			// period, so getCellValue's fallback-to-baseline path works exactly
			// like the flat grid — see financialGridColumnBuilder.ts's key
			// convention note.
			useDraftStore.getState().loadRecords(
				loadedPeriods.map((period) => ({
					key: { objectApiName: FINANCIAL_LINE_VALUE_OBJECT, recordId: period.periodId },
					fields: Object.fromEntries(
						values
							.filter((v) => v.periodId === period.periodId)
							.map((v) => [v.lineItemCode, { value: v.value, displayValue: v.value === null ? null : String(v.value) }]),
					),
				})),
			);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Failed to load spread.");
		} finally {
			setLoading(false);
		}
	}, [repository, spreadId]);

	useEffect(() => {
		void loadAll();
	}, [loadAll]);

	useEffect(() => {
		if (!spread) return;
		const subjectObjectApiName = spread.subject.objectApiName;
		void (async () => {
			try {
				const statementTypes = await repository.getApplicableStatementTypes(subjectObjectApiName);
				const templates: Record<string, LineItemTemplateRow[]> = {};
				for (const statementType of statementTypes) {
					templates[statementType] = await repository.getLineItemTemplate(statementType);
				}
				setTemplatesByStatementType(templates);

				const allTemplateRows = Object.values(templates).flat();
				useDraftStore.getState().setFieldMetadata(FINANCIAL_LINE_VALUE_OBJECT, buildFieldMetadataForTemplates(allTemplateRows));
			} catch (err) {
				setError(err instanceof Error ? err.message : "Failed to load statement templates.");
			}
		})();
	}, [spread, repository]);

	const handleUndo = useCallback(() => useDraftStore.getState().undo(), []);
	const handleRedo = useCallback(() => useDraftStore.getState().redo(), []);
	const handleDiscard = useCallback(() => useDraftStore.getState().discardAll(), []);

	const save = useCallback(() => saveFinancialChanges(repository), [repository]);
	const { status: saveStatus, message: saveMessage, flushNow } = useAutosave({ draftCount: modifiedRecordCount, save });

	const handleBack = useCallback(() => {
		flushNow();
		navigate(`/workbench/financial-spreads${mockMode ? "?mock=1" : ""}`);
	}, [flushNow, navigate, mockMode]);

	const handleCreatePeriod = async () => {
		if (!spreadId || !newPeriodLabel.trim() || !newPeriodEndDate) return;
		const sequence = periods.length > 0 ? Math.max(...periods.map((p) => p.sequence)) + 1 : 1;
		await repository.createPeriod(spreadId, {
			label: newPeriodLabel.trim(),
			endDate: newPeriodEndDate,
			periodType: newPeriodType,
			sequence,
		});
		setNewPeriodOpen(false);
		setNewPeriodLabel("");
		setNewPeriodEndDate("");
		await loadAll();
	};

	if (loading) {
		return <div className="p-6 text-sm text-muted-foreground">Loading spread…</div>;
	}

	return (
		<div className="flex h-full flex-col">
			<header className="flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-2">
				<Button variant="ghost" size="sm" onClick={handleBack}>
					<ChevronLeft className="size-4" />
					Back
				</Button>
				<h1 className="text-base font-semibold text-gray-900">{spread?.label ?? "Financial Spread"}</h1>
				<div className="ml-auto flex items-center gap-2">
					<div className="flex items-center gap-2 pr-2">
						<Switch id="common-size-toggle" checked={isVerticalAnalysis} onCheckedChange={setIsVerticalAnalysis} />
						<Label htmlFor="common-size-toggle" className="cursor-pointer text-sm font-normal text-gray-700">
							Common-size (%) view
						</Label>
					</div>
					<Button variant="ghost" size="sm" onClick={handleUndo} disabled={!canUndo} aria-label="Undo">
						<Undo2 className="size-4" />
					</Button>
					<Button variant="ghost" size="sm" onClick={handleRedo} disabled={!canRedo} aria-label="Redo">
						<Redo2 className="size-4" />
					</Button>
					<Button variant="outline" size="sm" onClick={() => setNewPeriodOpen(true)}>
						<Plus className="size-4" />
						Add Period
					</Button>
					<Button variant="outline" size="sm" onClick={handleDiscard} disabled={modifiedRecordCount === 0}>
						<Trash2 className="size-4" />
						Discard
					</Button>
				</div>
			</header>

			{error && (
				<div className="px-4 pt-2">
					<Alert variant="destructive" role="alert">
						<AlertCircle />
						<AlertTitle>Failed to load spread</AlertTitle>
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				</div>
			)}

			{periods.length === 0 && !error && (
				<div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
					No periods yet. Use "Add Period" to get started.
				</div>
			)}

			<div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-4">
				{Object.entries(templatesByStatementType).map(([statementType, templateRows]) => (
					<div key={statementType} className="h-96">
						<FinancialStatementGrid
							statementType={statementType}
							templateRows={templateRows}
							periods={periods}
							loading={loading}
							isVerticalAnalysis={isVerticalAnalysis}
						/>
					</div>
				))}
			</div>

			<StatusBar
				loadedCount={periods.length}
				selectedCellCount={0}
				modifiedRecordCount={modifiedRecordCount}
				errorCount={errorCount}
				lastRefreshedAt={null}
				saveStatus={saveStatus}
				saveMessage={saveMessage}
			/>

			<Dialog open={newPeriodOpen} onOpenChange={setNewPeriodOpen}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Add period</DialogTitle>
					</DialogHeader>
					<div className="space-y-3">
						<Input value={newPeriodLabel} onChange={(e) => setNewPeriodLabel(e.target.value)} placeholder="Period label, e.g. FY2025" />
						<Input type="date" value={newPeriodEndDate} onChange={(e) => setNewPeriodEndDate(e.target.value)} />
						<Select value={newPeriodType} onValueChange={(v) => setNewPeriodType(v as PeriodType)}>
							<SelectTrigger>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="Historical">Historical</SelectItem>
								<SelectItem value="Interim">Interim</SelectItem>
								<SelectItem value="Projected">Projected</SelectItem>
							</SelectContent>
						</Select>
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={() => setNewPeriodOpen(false)}>
							Cancel
						</Button>
						<Button onClick={() => void handleCreatePeriod()} disabled={!newPeriodLabel.trim() || !newPeriodEndDate}>
							Add
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
