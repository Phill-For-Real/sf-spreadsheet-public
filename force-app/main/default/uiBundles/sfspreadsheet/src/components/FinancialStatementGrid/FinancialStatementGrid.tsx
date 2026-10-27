import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AgGridReact } from "ag-grid-react";
import type { ColDef, GridApi } from "ag-grid-community";
import type { LineItemTemplateRow, Period } from "../../types/financialSpread";
import { buildFinancialColumnDefs, type DetailItemsByPeriod, type FinancialGridRowData, type TemplatesByStatementType } from "./financialGridColumnBuilder";
import { computeVisibleRows } from "./lineItemHierarchy";
import { ensureGridModulesRegistered } from "../SpreadsheetGrid/gridSetup";
import { spreadsheetGridTheme } from "../SpreadsheetGrid/gridTheme";
import { useDraftStore } from "../../editing/draftStore";
import { useKeyboardNavigation } from "../../hooks/useKeyboardNavigation";

ensureGridModulesRegistered();

/**
 * Map of statement type keys to their UK-style display names.
 * Used for the statement-type heading in the UI.
 */
const STATEMENT_TYPE_DISPLAY_NAMES: Record<string, string> = {
	IncomeStatement: "Profit and Loss Account",
	BalanceSheet: "Balance Sheet",
	PersonalFinancialStatement: "Personal Financial Statement",
	KeyRatios: "Key Ratios",
	CRE_NOI_Statement: "Net Operating Income Statement",
	LBO_CashFlow: "LBO Cash Flow",
	LBO_DebtSchedule: "LBO Debt Schedule",
	LBO_ReturnsWaterfall: "LBO Returns Waterfall",
	BorrowingBaseCertificate: "Borrowing Base Certificate",
	CRE_Construction_Drawdown: "CRE Construction Drawdown",
};

function getStatementTypeDisplayName(statementType: string): string {
	return STATEMENT_TYPE_DISPLAY_NAMES[statementType] ?? statementType.replace(/([a-z])([A-Z])/g, "$1 $2");
}

export interface FinancialStatementGridProps {
	statementType: string;
	templateRows: LineItemTemplateRow[];
	periods: Period[];
	loading: boolean;
	/**
	 * Every statement template loaded for this spread (keyed by
	 * Statement_Type__c), not just this grid's own `templateRows` — needed so
	 * a calculated row's Formula__c can resolve a `PREFIX.CODE`
	 * cross-statement reference (e.g. a Key Ratios row referencing
	 * `BS.TOTAL_LIABILITIES`) against a statement other than this one. See
	 * financialGridColumnBuilder.ts's `evaluateRowForPeriod`. Optional and
	 * defaults to `{}` so a grid with no cross-statement formulas (every
	 * existing statement type today) doesn't need to pass it.
	 */
	templatesByStatementType?: TemplatesByStatementType;
	/** True for a consolidated parent spread — see financialGridColumnBuilder.ts's buildPeriodColumn for why this must gate editability at the column-definition level rather than after the fact. */
	readOnly?: boolean;
	/**
	 * Common-size ("vertical") analysis toggle, owned by
	 * FinancialStatementWorkbench.tsx and threaded straight through to
	 * `buildFinancialColumnDefs`/`buildPeriodColumn` — see that file's
	 * header comment for why this only ever changes `valueFormatter`'s
	 * output, never `valueGetter`/`valueSetter` or draft-store data.
	 */
	isVerticalAnalysis?: boolean;
	/** Shows/hides the read-only variance ($/%) columns between periods — see financialGridColumnBuilder.ts's buildFinancialColumnDefs. Defaults to true (the feature's original always-on behavior). */
	isVariance?: boolean;
	/** Currency display scale: "actual" (full precision), "thousands" (K), or "millions" (M). Purely a display-layer concern owned by FinancialStatementWorkbench.tsx — see financialGridColumnBuilder.ts for why this only ever changes valueFormatter's output, never valueGetter/valueSetter or draft-store data. */
	valueScale?: "actual" | "thousands" | "millions";
	/** Per-period delete action rendered in each period column's header (see financialGridColumnBuilder.ts's PeriodColumnHeader) — omit to hide the delete affordance entirely. */
	onDeletePeriod?: (period: Period) => void;
	/** Every itemized detail row (Rent Roll tenants, HNW holdings) for this spread, keyed by periodId — backs `isDetailAggregated` rows. Optional and defaults to `{}`, same as `templatesByStatementType`, for every statement type with no detail-aggregated rows today. */
	detailItemsByPeriod?: DetailItemsByPeriod;
}

/**
 * The financial-statement counterpart to SpreadsheetGrid: rows are fixed by
 * the statement template (one per Financial_Line_Item__mdt row), columns
 * are periods — the transpose of the flat object grid. Reuses the same AG
 * Grid module registration and theme, and the same "force a refresh on any
 * draft-store change" pattern, since cell reads/writes here also go
 * straight through `useDraftStore` rather than through rowData (see
 * financialGridColumnBuilder.ts for the key convention).
 *
 * Deliberately does not implement multi-cell range selection or
 * paste/clipboard — the plan for this feature scoped that to the flat
 * object grid only; a fixed, usually-small row/column count (a handful of
 * line items x a handful of periods) doesn't carry the same "thousands of
 * cells" case that motivated building that machinery for SpreadsheetGrid.
 */
export function FinancialStatementGrid({
	statementType,
	templateRows,
	periods,
	loading,
	templatesByStatementType,
	readOnly = false,
	isVerticalAnalysis = false,
	isVariance = true,
	valueScale = "actual",
	onDeletePeriod,
	detailItemsByPeriod,
}: FinancialStatementGridProps) {
	const sortedRows: FinancialGridRowData[] = useMemo(
		() => [...templateRows].sort((a, b) => a.sortOrder - b.sortOrder),
		[templateRows],
	);

	// Collapsible sections, Community-AG-Grid style (no Tree Data — see
	// lineItemHierarchy.ts for why): which SectionHeader codes are currently
	// collapsed. Local, per-grid-instance state — collapsing a section on
	// this statement type's grid has no effect on any other grid instance
	// and isn't persisted, matching the spec (a per-viewing-session UI
	// convenience, not a saved preference).
	const [collapsedSectionCodes, setCollapsedSectionCodes] = useState<ReadonlySet<string>>(() => new Set());

	const handleToggleSection = useCallback((code: string) => {
		setCollapsedSectionCodes((prev) => {
			const next = new Set(prev);
			if (next.has(code)) next.delete(code);
			else next.add(code);
			return next;
		});
	}, []);

	// Rows actually passed to AG Grid's rowData: collapsed sections' child
	// rows are removed from this array entirely (not hidden via CSS) — AG
	// Grid Community's virtualization means a CSS-hidden-but-still-present
	// row would still occupy layout/scroll space incorrectly, so filtering
	// the array before it reaches `rowData` is the correct approach. Note
	// this never changes which rows `evaluateRowForPeriod` can see — that
	// function is always given the full, unfiltered `templateRows`/
	// `sortedRows` (see financialGridColumnBuilder.ts's buildPeriodColumn),
	// so a collapsed section's Subtotal/Total row keeps computing correctly
	// from the full data even though its own detail rows aren't rendered.
	const rowData: FinancialGridRowData[] = useMemo(
		() => computeVisibleRows(sortedRows, collapsedSectionCodes),
		[sortedRows, collapsedSectionCodes],
	);

	const columnDefs: ColDef<FinancialGridRowData>[] = useMemo(
		() =>
			buildFinancialColumnDefs(
				periods,
				templateRows,
				statementType,
				isVerticalAnalysis,
				collapsedSectionCodes,
				handleToggleSection,
				readOnly,
				templatesByStatementType,
				isVariance,
				onDeletePeriod,
				valueScale,
				detailItemsByPeriod,
			),
		[
			periods,
			templateRows,
			statementType,
			isVerticalAnalysis,
			collapsedSectionCodes,
			handleToggleSection,
			readOnly,
			templatesByStatementType,
			isVariance,
			onDeletePeriod,
			valueScale,
			detailItemsByPeriod,
		],
	);

	const drafts = useDraftStore((s) => s.drafts);

	return (
		<div className="flex flex-col">
			<h2 className="px-1 pb-1 text-sm font-semibold text-gray-700">{getStatementTypeDisplayName(statementType)}</h2>
			<div role="grid" aria-label={`${statementType} grid`}>
				<FinancialStatementGridInner rowData={rowData} columnDefs={columnDefs} loading={loading} draftsVersion={drafts} periods={periods} />
			</div>
		</div>
	);
}

/**
 * Split out so the `gridApi.refreshCells` effect has access to the grid API
 * ref without re-running `buildFinancialColumnDefs` on every draft change —
 * mirrors SpreadsheetGrid.tsx's separation of concerns for the same reason.
 */
function FinancialStatementGridInner({
	rowData,
	columnDefs,
	loading,
	draftsVersion,
	periods,
}: {
	rowData: FinancialGridRowData[];
	columnDefs: ColDef<FinancialGridRowData>[];
	loading: boolean;
	draftsVersion: unknown;
	periods: Period[];
}) {
	const gridApiRef = useRef<GridApi<FinancialGridRowData> | null>(null);
	const [gridApi, setGridApi] = useState<GridApi<FinancialGridRowData> | null>(null);
	const periodIds = useMemo(() => periods.map((p) => p.periodId), [periods]);
	const { handleCellKeyDown } = useKeyboardNavigation(gridApi, rowData, periods, periodIds);

	useEffect(() => {
		gridApiRef.current?.refreshCells({ force: true });
		// eslint-disable-next-line react-hooks/exhaustive-deps -- draftsVersion is an opaque trigger, same pattern as SpreadsheetGrid.tsx
	}, [draftsVersion]);

	return (
		<AgGridReact<FinancialGridRowData>
			theme={spreadsheetGridTheme}
			rowData={rowData}
			columnDefs={columnDefs}
			getRowId={(params) => params.data.code}
			onGridReady={(event) => {
				gridApiRef.current = event.api;
				setGridApi(event.api);
			}}
			loading={loading}
			animateRows={false}
			suppressCellFocus={false}
			enableCellTextSelection={false}
			singleClickEdit={false}
			stopEditingWhenCellsLoseFocus={true}
			onCellKeyDown={(event) => {
				handleCellKeyDown(event.event as KeyboardEvent);
			}}
			headerHeight={36}
			rowHeight={32}
			domLayout="autoHeight"
		/>
	);
}
