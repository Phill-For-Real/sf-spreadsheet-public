import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useShallow } from "zustand/react/shallow";
import { AlertCircle, ChevronLeft, Layers, MoreHorizontal, Plus, Redo2, Trash2, Undo2 } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Checkbox } from "../../components/ui/checkbox";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "../../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import { StatusBar } from "../../components/StatusBar/StatusBar";
import { FinancialStatementGrid } from "../../components/FinancialStatementGrid/FinancialStatementGrid";
import { MockModeBanner } from "../../components/layout/MockModeBanner";
import { SubjectDetailsCard } from "../../components/financialSpreads/SubjectDetailsCard";
import { LinkedAssetCard } from "../../components/financialSpreads/LinkedAssetCard";
import { DetailItemList } from "../../components/financialSpreads/DetailItemList";
import { isMockModeActive } from "../../data/repositories/createRepository";
import { getFinancialSpreadRepository } from "../../data/repositories/createFinancialSpreadRepository";
import { useDraftStore } from "../../editing/draftStore";
import { useAutosave } from "../../hooks/useAutosave";
import { useProjectionRecompute } from "../../hooks/useProjectionRecompute";
import type { ProjectionAssumptions, ProjectionAssumptionsByScenario } from "../../editing/projectionEngine";
import { financialLineValueRegistry } from "../../editing/financialLineValueRegistry";
import { saveFinancialChanges } from "../../editing/financialSaveCoordinator";
import { AssumptionsPanel } from "./AssumptionsPanel";
import { ScenarioComparison } from "../../components/financialSpreads/ScenarioComparison";
import { narrowStatementTypesByCategory } from "../../data/financialSpread/statementTypeNarrowing";
import type { FieldMetadata } from "../../types/record";
import type {
	AssumptionsInput,
	FinancialAssumptions,
	FinancialDetailItem,
	LineItemTemplateRow,
	LinkedAsset,
	Period,
	PeriodType,
	Scenario,
	SpreadSummary,
	SubjectDetails,
} from "../../types/financialSpread";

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
 * KeyRatios has 7 rows total but only a subset applies to any given
 * category: DSCR/CURRENT_RATIO/DEBT_TO_EQUITY reference IS./BS. codes
 * (Business only); CRE_DSCR/DEBT_YIELD/CAP_RATE/OER reference CRENOI. codes
 * (CRE_NOI only). Without this filter every row renders for every category,
 * most of them resolving to a nonsensical 0.00x/0.0% since their
 * cross-statement references are never loaded for that category.
 */
const KEY_RATIOS_CODES_BY_CATEGORY: Record<string, string[]> = {
	Business: ["DSCR", "CURRENT_RATIO", "DEBT_TO_EQUITY"],
	CRE_NOI: ["CRE_DSCR", "DEBT_YIELD", "CAP_RATE", "OER"],
};

function filterKeyRatiosRowsByCategory(rows: LineItemTemplateRow[], category: string): LineItemTemplateRow[] {
	const allowedCodes = KEY_RATIOS_CODES_BY_CATEGORY[category];
	if (!allowedCodes) return rows;
	const allowedSet = new Set(allowedCodes);
	return rows.filter((row) => allowedSet.has(row.code));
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
	const [subjectDetails, setSubjectDetails] = useState<SubjectDetails | null>(null);
	const [linkedAsset, setLinkedAsset] = useState<LinkedAsset | null>(null);
	const [detailItems, setDetailItems] = useState<FinancialDetailItem[]>([]);
	const [periods, setPeriods] = useState<Period[]>([]);
	const [templatesByStatementType, setTemplatesByStatementType] = useState<Record<string, LineItemTemplateRow[]>>({});
	const [renderableStatementTypes, setRenderableStatementTypes] = useState<string[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [newPeriodOpen, setNewPeriodOpen] = useState(false);
	const [newPeriodLabel, setNewPeriodLabel] = useState("");
	const [newPeriodEndDate, setNewPeriodEndDate] = useState("");
	const [newPeriodType, setNewPeriodType] = useState<PeriodType>("Historical");
	const [assumptions, setAssumptions] = useState<FinancialAssumptions | null>(null);
	const [savingAssumptions, setSavingAssumptions] = useState(false);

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

	/** Shows/hides the read-only variance ($/%) columns between periods — purely a display-layer concern, same as isVerticalAnalysis above. */
	const [isVariance, setIsVariance] = useState(false);

	/**
	 * Scales currency display to thousands (K), millions (M), or actual (full precision).
	 * Purely a display-layer concern — never touches draftStore data or the underlying
	 * value getters/setters, exactly like isVerticalAnalysis. Only applies to currency-
	 * formatted cells, not to ratios or percentages.
	 */
	const [valueScale, setValueScale] = useState<"actual" | "thousands" | "millions">("actual");

	// Scenario selection and management
	const [selectedScenario, setSelectedScenario] = useState<Scenario>("Base");
	const [showScenarioComparison, setShowScenarioComparison] = useState(false);
	const [newScenarioOpen, setNewScenarioOpen] = useState(false);
	const [scenarioToCreate, setScenarioToCreate] = useState<Scenario>("Downside");
	const [creatingScenario, setCreatingScenario] = useState(false);

	// "Delete period" confirmation — a period delete is irreversible (it
	// cascades to every Financial_Line_Value__c cell under it via
	// Financial_Period__c's master-detail relationship), so it always goes
	// through a confirm dialog rather than deleting on the header button's
	// first click.
	const [periodPendingDeletion, setPeriodPendingDeletion] = useState<Period | null>(null);
	const [deletingPeriod, setDeletingPeriod] = useState(false);

	// "Generate Consolidation" dialog state — lets the user (re-)run
	// SpreadConsolidationService against this spread as the parent, picking
	// which Business spreads to include as children. Re-running with the
	// same or an expanded child set is safe/idempotent — see
	// SpreadConsolidationService.cls.
	const [consolidationOpen, setConsolidationOpen] = useState(false);
	const [childSearchTerm, setChildSearchTerm] = useState("");
	const [childCandidates, setChildCandidates] = useState<SpreadSummary[]>([]);
	const [selectedChildSpreadIds, setSelectedChildSpreadIds] = useState<string[]>([]);
	const [consolidating, setConsolidating] = useState(false);
	const [consolidationMessage, setConsolidationMessage] = useState<string | null>(null);

	const isConsolidatedParent = spread?.isConsolidated ?? false;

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
			setAssumptions(await repository.getAssumptions(spreadId));
			setDetailItems(loadedPeriods.length > 0 ? await repository.getDetailItemsForPeriods(loadedPeriods.map((p) => p.periodId)) : []);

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
				const [statementTypes, details, asset] = await Promise.all([
					repository.getApplicableStatementTypes(subjectObjectApiName),
					repository.getSubjectDetails(spread.subject),
					repository.getLinkedAsset(spread.spreadId),
				]);
				setSubjectDetails(details);
				setLinkedAsset(asset);

				const applicableStatementTypes = narrowStatementTypesByCategory(statementTypes, subjectObjectApiName, spread.statementCategory);
				setRenderableStatementTypes(applicableStatementTypes);

				// BalanceSheet's row DEFINITIONS must be fetched for CRE_NOI spreads
				// even though no Balance Sheet grid renders for a Location subject --
				// the CRE-specific Key Ratios (CRE_DSCR, DEBT_YIELD, CAP_RATE)
				// cross-reference BS.LT_DEBT/BS.FIXED_ASSETS, and
				// resolveCrossStatement in financialGridColumnBuilder.tsx can only
				// resolve those references if BalanceSheet's template rows are
				// present in templatesByStatementType -- it does not matter whether
				// a value exists in the database if the row definition was never
				// fetched into this map. This statement type is intentionally
				// excluded from renderableStatementTypes above, so no Balance Sheet
				// grid appears on screen for a CRE_NOI spread.
				const crossStatementDependenciesByCategory: Record<string, string[]> = {
					CRE_NOI: ["BalanceSheet"],
				};
				const extraStatementTypes = crossStatementDependenciesByCategory[spread.statementCategory] ?? [];
				const statementTypesToFetch = [...new Set([...applicableStatementTypes, ...extraStatementTypes])];

				const templates: Record<string, LineItemTemplateRow[]> = {};
				for (const statementType of statementTypesToFetch) {
					const rows = await repository.getLineItemTemplate(statementType);
					templates[statementType] = statementType === "KeyRatios" ? filterKeyRatiosRowsByCategory(rows, spread.statementCategory) : rows;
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

	// Filter periods by selected scenario — MUST happen before
	// useProjectionRecompute below, since periods from every scenario share
	// the same Sequence__c space (cloneScenario copies it verbatim from
	// Base). Passing the full unfiltered `periods` into projectionEngine.ts's
	// sequence-order "previous period" lookup would walk across scenario
	// boundaries and chain a Downside/Stress/Upside projection off a
	// different scenario's actual value — see this file's own PR history
	// for the regression test that caught this.
	const filteredPeriods = useMemo(() => periods.filter((p) => p.scenario === selectedScenario), [periods, selectedScenario]);
	const hasProjectedPeriod = filteredPeriods.some((p) => p.periodType === "Projected");

	// Live-recomputes every Revenue/COGS/OpEx cell on every Projected period
	// and writes the result into the draft store (see this hook's header
	// comment) — runs across every loaded statement template at once since a
	// spread can render multiple grids (Income Statement + Balance Sheet) and
	// the projection drivers only ever apply to whichever template actually
	// has those codes. Scoped to the selected scenario's own periods only
	// (filteredPeriods, not periods) — see the comment above filteredPeriods.
	const allTemplateRows = useMemo(() => Object.values(templatesByStatementType).flat(), [templatesByStatementType]);
	// Financial_Assumption__c is one record per SPREAD today, not per
	// scenario (see FinancialAssumptions' header comment) — so the same
	// assumptions apply to every scenario value until a scenario-scoped
	// record exists (see docs/financial-spreading/forecast-driver-contract.md
	// section 1). Broadcasting the one record to every scenario key here
	// preserves exactly today's behavior while letting projectionEngine.ts
	// itself be genuinely scenario-aware, ready for a real per-scenario
	// assumptions record without a second engine change later.
	const assumptionsByScenario = useMemo((): ProjectionAssumptionsByScenario | null => {
		if (!assumptions) return null;
		const projectionAssumptions: ProjectionAssumptions = {
			revenueGrowthPercent: assumptions.revenueGrowthPercent,
			cogsPercentOfRevenue: assumptions.cogsPercentOfRevenue,
			opexGrowthPercent: assumptions.opexGrowthPercent,
		};
		const scenarios: Scenario[] = ["Base", "Downside", "Stress", "Upside"];
		const map: ProjectionAssumptionsByScenario = {};
		for (const scenario of scenarios) {
			map[scenario] = projectionAssumptions;
		}
		return map;
	}, [assumptions]);
	useProjectionRecompute(filteredPeriods, allTemplateRows, assumptionsByScenario);

	// Get list of scenarios that have periods
	const availableScenarios = useMemo(() => {
		const scenarioSet = new Set(periods.map((p) => p.scenario));
		return Array.from(scenarioSet).sort() as Scenario[];
	}, [periods]);

	/** `detailItems` grouped by periodId — the shape evaluateRowForPeriod's detail-aggregation branch and DetailItemList both expect (see financialGridColumnBuilder.tsx's DetailItemsByPeriod). */
	const detailItemsByPeriod = useMemo(() => {
		const byPeriod: Record<string, FinancialDetailItem[]> = {};
		for (const item of detailItems) {
			(byPeriod[item.periodId] ??= []).push(item);
		}
		return byPeriod;
	}, [detailItems]);

	/** The latest (highest-sequence) period in the currently-selected scenario -- where a brand-new detail-item row (holding/tenant) saves by default, since DetailItemList now shows all periods' items together in one combined table rather than one table per period. */
	const latestPeriodId = useMemo(() => {
		if (filteredPeriods.length === 0) return "";
		return filteredPeriods.reduce((latest, p) => (p.sequence > latest.sequence ? p : latest)).periodId;
	}, [filteredPeriods]);

	const getPeriodLabel = useCallback(
		(periodId: string) => filteredPeriods.find((p) => p.periodId === periodId)?.label ?? "",
		[filteredPeriods],
	);

	/**
	 * Upserts every detail item DetailItemList's own autosave just saved —
	 * both a brand-new row's Create and an existing row's Update — into
	 * local state by `detailItemId`. No reload needed; DetailItemList
	 * already performed the save itself. Updates must flow through here
	 * too, not just Creates: DetailItemList re-seeds its draftStore baseline
	 * from this `items` prop whenever it changes, so a stale (pre-save)
	 * amount left in this state would eventually overwrite the real,
	 * already-saved value back in the draft store.
	 */
	const handleDetailItemsSaved = useCallback((saved: FinancialDetailItem[]) => {
		setDetailItems((prev) => {
			const byId = new Map(prev.map((item) => [item.detailItemId, item]));
			for (const item of saved) {
				byId.set(item.detailItemId, item);
			}
			return Array.from(byId.values());
		});
	}, []);

	/**
	 * Permanently deletes one itemized detail row and splices it out of
	 * local state — no reload, matching handleDetailItemsSaved. Must also
	 * discard any pending draft on that record: a user could delete a row
	 * that still has an unsaved edit in flight (e.g. typed a new Amount 300ms
	 * ago, autosave's 800ms debounce hasn't fired yet), and without this the
	 * next autosave tick would attempt an Update against an id that no
	 * longer exists.
	 */
	const handleDeleteDetailItem = useCallback(
		async (detailItemId: string) => {
			await repository.deleteDetailItem(detailItemId);
			useDraftStore.getState().discardRecord({ objectApiName: "Financial_Detail_Item__c", recordId: detailItemId });
			setDetailItems((prev) => prev.filter((item) => item.detailItemId !== detailItemId));
		},
		[repository],
	);

	const handleBack = useCallback(() => {
		flushNow();
		navigate(`/financial-spreading${mockMode ? "?mock=1" : ""}`);
	}, [flushNow, navigate, mockMode]);

	const handleCreatePeriod = async () => {
		if (!spreadId || !newPeriodLabel.trim() || !newPeriodEndDate) return;
		// Scoped to the currently-viewed scenario's own periods — both for the
		// new sequence number (each scenario tracks its own 1..N sequence,
		// same as it does right after cloning) and for which scenario the new
		// period actually belongs to (a manually-added period must land in
		// whichever scenario the user is looking at, not silently default to
		// Base while viewing Downside/Stress/Upside).
		const sequence = filteredPeriods.length > 0 ? Math.max(...filteredPeriods.map((p) => p.sequence)) + 1 : 1;
		await repository.createPeriod(spreadId, {
			label: newPeriodLabel.trim(),
			endDate: newPeriodEndDate,
			periodType: newPeriodType,
			sequence,
			scenario: selectedScenario,
		});
		setNewPeriodOpen(false);
		setNewPeriodLabel("");
		setNewPeriodEndDate("");
		await loadAll();
	};

	/** Opens the confirm-delete dialog for a period — triggered by the trash icon in that period's column header (see financialGridColumnBuilder.ts's PeriodColumnHeader). */
	const handleDeletePeriod = useCallback((period: Period) => {
		setPeriodPendingDeletion(period);
	}, []);

	const handleConfirmDeletePeriod = async () => {
		if (!periodPendingDeletion) return;
		setDeletingPeriod(true);
		setError(null);
		try {
			await repository.deletePeriod(periodPendingDeletion.periodId);
			setPeriodPendingDeletion(null);
			await loadAll();
		} catch (err) {
			setError(err instanceof Error ? err.message : "Failed to delete period.");
		} finally {
			setDeletingPeriod(false);
		}
	};

	/**
	 * Persists an assumptions edit to Salesforce via the repository — on
	 * blur/commit from AssumptionsPanel, not through useDraftStore/autosave
	 * (see that component's header comment for why). Updates local state with
	 * the server's response (including a newly-minted `assumptionId` on first
	 * save) so a subsequent edit performs an Update rather than creating a
	 * second Financial_Assumption__c for the same spread.
	 */
	const handleSaveAssumptions = useCallback(
		async (input: AssumptionsInput) => {
			if (!spreadId) return;
			setSavingAssumptions(true);
			try {
				const saved = await repository.saveAssumptions(spreadId, input, assumptions?.assumptionId);
				setAssumptions(saved);
			} catch (err) {
				setError(err instanceof Error ? err.message : "Failed to save projection assumptions.");
			} finally {
				setSavingAssumptions(false);
			}
		},
		[repository, spreadId, assumptions],
	);

	const handleCreateScenario = async () => {
		if (!spreadId) return;
		setCreatingScenario(true);
		setError(null);
		try {
			await repository.cloneScenario(spreadId, scenarioToCreate);
			setNewScenarioOpen(false);
			setScenarioToCreate("Downside");
			// Switch to the newly-created scenario so user sees it immediately
			setSelectedScenario(scenarioToCreate);
			await loadAll();
		} catch (err) {
			setError(err instanceof Error ? err.message : "Failed to create scenario.");
		} finally {
			setCreatingScenario(false);
		}
	};

	const resetConsolidationDialog = () => {
		setConsolidationOpen(false);
		setChildSearchTerm("");
		setChildCandidates([]);
		setSelectedChildSpreadIds([]);
	};

	// Loads consolidation-child candidates as the user types/opens the
	// dialog, excluding this spread itself from its own candidate list.
	useEffect(() => {
		if (!consolidationOpen || !spreadId) {
			setChildCandidates([]);
			return;
		}
		let cancelled = false;
		void (async () => {
			const results = await repository.listConsolidationCandidates(spreadId, childSearchTerm);
			if (!cancelled) setChildCandidates(results);
		})();
		return () => {
			cancelled = true;
		};
	}, [consolidationOpen, spreadId, childSearchTerm, repository]);

	const toggleChildSpread = (childSpreadId: string) => {
		setSelectedChildSpreadIds((prev) => (prev.includes(childSpreadId) ? prev.filter((id) => id !== childSpreadId) : [...prev, childSpreadId]));
	};

	const handleGenerateConsolidation = async () => {
		if (!spreadId || selectedChildSpreadIds.length === 0) return;
		setConsolidating(true);
		setError(null);
		try {
			const result = await repository.consolidateSpread(spreadId, selectedChildSpreadIds);
			setConsolidationMessage(result.message);
			resetConsolidationDialog();
			// Refresh the grid so the newly-aggregated periods/values show up
			// immediately, same as handleCreatePeriod's reload-after-write.
			await loadAll();
		} catch (err) {
			setError(err instanceof Error ? err.message : "Failed to generate consolidation.");
		} finally {
			setConsolidating(false);
		}
	};

	if (loading) {
		return <div className="p-6 text-sm text-muted-foreground">Loading spread…</div>;
	}

	return (
		<div className="flex h-[calc(100vh-4rem)] flex-col">
			{mockMode && <MockModeBanner />}
			<header className="flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-2">
				<Button variant="ghost" size="sm" onClick={handleBack} className="shrink-0">
					<ChevronLeft className="size-4" />
					Back
				</Button>
				<h1 className="min-w-0 flex-shrink truncate text-base font-semibold text-gray-900" title={spread?.label ?? "Financial Spread"}>
					{spread?.label ?? "Financial Spread"}
				</h1>
				{isConsolidatedParent && (
					<span className="shrink-0 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">Consolidated (read-only)</span>
				)}
				<div className="ml-auto flex shrink-0 items-center gap-2">
					<div className="flex items-center gap-2 pr-2">
						<Label htmlFor="scenario-select" className="text-sm font-normal text-gray-700">
							Scenario:
						</Label>
						<Select value={selectedScenario} onValueChange={(v) => setSelectedScenario(v as Scenario)}>
							<SelectTrigger id="scenario-select" className="w-32">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="Base">Base</SelectItem>
								<SelectItem value="Downside">Downside</SelectItem>
								<SelectItem value="Stress">Stress</SelectItem>
								<SelectItem value="Upside">Upside</SelectItem>
							</SelectContent>
						</Select>
					</div>
					<Button variant="ghost" size="sm" onClick={handleUndo} disabled={!canUndo || isConsolidatedParent} aria-label="Undo" title="Undo">
						<Undo2 className="size-4" />
					</Button>
					<Button variant="ghost" size="sm" onClick={handleRedo} disabled={!canRedo || isConsolidatedParent} aria-label="Redo" title="Redo">
						<Redo2 className="size-4" />
					</Button>
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button variant="outline" size="sm" aria-label="More view options and actions">
								<MoreHorizontal className="size-4" />
								More
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end" className="w-64">
							<DropdownMenuLabel>Display</DropdownMenuLabel>
							<div className="flex items-center justify-between px-2 py-1.5">
								<Label htmlFor="common-size-toggle" className="cursor-pointer text-sm font-normal text-gray-700">
									Common-size (%) view
								</Label>
								<Switch id="common-size-toggle" checked={isVerticalAnalysis} onCheckedChange={setIsVerticalAnalysis} />
							</div>
							<div className="flex items-center justify-between px-2 py-1.5">
								<Label htmlFor="variance-toggle" className="cursor-pointer text-sm font-normal text-gray-700">
									Variance view
								</Label>
								<Switch id="variance-toggle" checked={isVariance} onCheckedChange={setIsVariance} />
							</div>
							<div className="flex items-center justify-between gap-2 px-2 py-1.5">
								<Label htmlFor="value-scale-select" className="text-sm font-normal text-gray-700">
									Units
								</Label>
								<Select value={valueScale} onValueChange={(v) => setValueScale(v as "actual" | "thousands" | "millions")}>
									<SelectTrigger id="value-scale-select" className="w-32">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="actual">Actual</SelectItem>
										<SelectItem value="thousands">Thousands (K)</SelectItem>
										<SelectItem value="millions">Millions (M)</SelectItem>
									</SelectContent>
								</Select>
							</div>
							{availableScenarios.length > 1 && (
								<>
									<DropdownMenuSeparator />
									<DropdownMenuItem onSelect={() => setShowScenarioComparison(!showScenarioComparison)}>
										{showScenarioComparison ? "Hide scenario comparison" : "Compare scenarios"}
									</DropdownMenuItem>
								</>
							)}
							<DropdownMenuSeparator />
							<DropdownMenuLabel>Actions</DropdownMenuLabel>
							<DropdownMenuItem onSelect={() => setNewScenarioOpen(true)} disabled={isConsolidatedParent}>
								<Plus className="size-4" />
								Add Scenario
							</DropdownMenuItem>
							<DropdownMenuItem onSelect={() => setNewPeriodOpen(true)} disabled={isConsolidatedParent}>
								<Plus className="size-4" />
								Add Period
							</DropdownMenuItem>
							<DropdownMenuItem onSelect={() => setConsolidationOpen(true)}>
								<Layers className="size-4" />
								Generate Consolidation
							</DropdownMenuItem>
							<DropdownMenuSeparator />
							<DropdownMenuItem
								variant="destructive"
								onSelect={handleDiscard}
								disabled={modifiedRecordCount === 0 || isConsolidatedParent}
							>
								<Trash2 className="size-4" />
								Discard unsaved changes
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
			</header>

			{subjectDetails && (
				<div className="px-4 pt-3">
					<SubjectDetailsCard details={subjectDetails} />
				</div>
			)}

			{linkedAsset && (
				<div className="px-4 pt-2">
					<LinkedAssetCard asset={linkedAsset} />
				</div>
			)}

			{error && (
				<div className="px-4 pt-2">
					<Alert variant="destructive" role="alert">
						<AlertCircle />
						<AlertTitle>Failed to load spread</AlertTitle>
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				</div>
			)}

			{hasProjectedPeriod && !error && (
				<div className="px-4 pt-3">
					<AssumptionsPanel assumptions={assumptions} onSave={handleSaveAssumptions} saving={savingAssumptions} />
				</div>
			)}

			{consolidationMessage && !error && (
				<div className="px-4 pt-2">
					<Alert role="status">
						<Layers />
						<AlertTitle>Consolidation complete</AlertTitle>
						<AlertDescription>{consolidationMessage}</AlertDescription>
					</Alert>
				</div>
			)}

			{isConsolidatedParent && !error && (
				<div className="px-4 pt-2">
					<Alert role="status">
						<AlertCircle />
						<AlertTitle>This spread is a consolidation of child accounts</AlertTitle>
						<AlertDescription>
							Values below are a computed roll-up and cannot be edited directly here. Edit the underlying values on each
							child spread, then use "Generate Consolidation" again to refresh this roll-up.
						</AlertDescription>
					</Alert>
				</div>
			)}

			{filteredPeriods.length === 0 && !error && (
				<div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
					No periods yet in {selectedScenario} scenario. Use "Add Period" or "Add Scenario" to get started.
				</div>
			)}

			{showScenarioComparison && availableScenarios.length > 1 && (
				<div className="px-4 pt-3">
					<ScenarioComparison periods={periods} templates={templatesByStatementType} />
				</div>
			)}

			<div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-4">
				{renderableStatementTypes.map((statementType) => {
					const templateRows = templatesByStatementType[statementType];
					if (!templateRows) return null;
					return (
						<div key={statementType} className="space-y-3">
							<FinancialStatementGrid
								statementType={statementType}
								templateRows={templateRows}
								periods={filteredPeriods}
								loading={loading}
								templatesByStatementType={templatesByStatementType}
								readOnly={isConsolidatedParent}
								isVerticalAnalysis={isVerticalAnalysis}
								isVariance={isVariance}
								valueScale={valueScale}
								onDeletePeriod={isConsolidatedParent ? undefined : handleDeletePeriod}
								detailItemsByPeriod={detailItemsByPeriod}
							/>
							{!isConsolidatedParent && statementType === "CRE_NOI_Statement" && (
								<div className="space-y-3 px-1">
									<div className="pb-1 text-xs font-medium text-gray-600">Rent Roll</div>
									<DetailItemList
										targetPeriodId={latestPeriodId}
										getPeriodLabel={getPeriodLabel}
										detailType="Rent_Roll_Tenant"
										targetLineItemCode="REV_GPR"
										items={detailItems.filter((item) => item.targetLineItemCode === "REV_GPR")}
										onItemsSaved={handleDetailItemsSaved}
										onDelete={handleDeleteDetailItem}
									/>
								</div>
							)}
							{!isConsolidatedParent && statementType === "PersonalFinancialStatement" && (
								<div className="space-y-3 px-1">
									<div className="space-y-2">
										<div className="pb-1 text-xs font-medium text-gray-600">Real Estate Holdings</div>
										<DetailItemList
											targetPeriodId={latestPeriodId}
											getPeriodLabel={getPeriodLabel}
											detailType="HNW_Holding"
											targetLineItemCode="PFS_REAL_ESTATE"
											items={detailItems.filter((item) => item.targetLineItemCode === "PFS_REAL_ESTATE")}
											onItemsSaved={handleDetailItemsSaved}
											onDelete={handleDeleteDetailItem}
										/>
										<div className="pb-1 text-xs font-medium text-gray-600">Investment Holdings</div>
										<DetailItemList
											targetPeriodId={latestPeriodId}
											getPeriodLabel={getPeriodLabel}
											detailType="HNW_Holding"
											targetLineItemCode="PFS_INVESTMENTS"
											items={detailItems.filter((item) => item.targetLineItemCode === "PFS_INVESTMENTS")}
											onItemsSaved={handleDetailItemsSaved}
											onDelete={handleDeleteDetailItem}
										/>
									</div>
								</div>
							)}
						</div>
					);
				})}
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

			<Dialog open={consolidationOpen} onOpenChange={(open) => (open ? setConsolidationOpen(true) : resetConsolidationDialog())}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Generate consolidation</DialogTitle>
						<DialogDescription>
							Select the child account spreads to sum into "{spread?.label}". Periods are matched by label and end
							date across children; running this again re-sums and updates rather than duplicating data.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-2">
						<Input
							value={childSearchTerm}
							onChange={(e) => setChildSearchTerm(e.target.value)}
							placeholder="Search business spreads to include…"
						/>
						<ul className="max-h-48 divide-y overflow-y-auto rounded-md border" role="list" aria-label="Child spread candidates">
							{childCandidates.length === 0 && (
								<li className="px-3 py-2 text-xs text-muted-foreground">No matching business spreads found.</li>
							)}
							{childCandidates.map((candidate) => (
								<li key={candidate.spreadId} className="flex items-center gap-2 px-3 py-2">
									<Checkbox
										id={`consolidation-child-${candidate.spreadId}`}
										checked={selectedChildSpreadIds.includes(candidate.spreadId)}
										onCheckedChange={() => toggleChildSpread(candidate.spreadId)}
									/>
									<Label htmlFor={`consolidation-child-${candidate.spreadId}`} className="text-sm font-normal">
										{candidate.label}
									</Label>
								</li>
							))}
						</ul>
						<p className="text-xs text-muted-foreground">{selectedChildSpreadIds.length} selected</p>
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={resetConsolidationDialog}>
							Cancel
						</Button>
						<Button onClick={() => void handleGenerateConsolidation()} disabled={selectedChildSpreadIds.length === 0 || consolidating}>
							{consolidating ? "Consolidating…" : "Generate Consolidation"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog open={periodPendingDeletion !== null} onOpenChange={(open) => !open && setPeriodPendingDeletion(null)}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Delete period</DialogTitle>
						<DialogDescription>
							This permanently deletes "{periodPendingDeletion?.label}" and every value entered for it. This cannot be
							undone.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" onClick={() => setPeriodPendingDeletion(null)}>
							Cancel
						</Button>
						<Button variant="destructive" onClick={() => void handleConfirmDeletePeriod()} disabled={deletingPeriod}>
							{deletingPeriod ? "Deleting…" : "Delete Period"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog open={newScenarioOpen} onOpenChange={setNewScenarioOpen}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Add scenario</DialogTitle>
						<DialogDescription>
							Select a scenario to create. The Base scenario's periods and values will be cloned to the new scenario as a starting point.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-3">
						<Select value={scenarioToCreate} onValueChange={(v) => setScenarioToCreate(v as Scenario)}>
							<SelectTrigger>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{(["Downside", "Stress", "Upside"] as Scenario[]).map((scenario) => (
									<SelectItem key={scenario} value={scenario}>
										{scenario}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={() => setNewScenarioOpen(false)}>
							Cancel
						</Button>
						<Button onClick={() => void handleCreateScenario()} disabled={creatingScenario}>
							{creatingScenario ? "Creating…" : "Create Scenario"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
