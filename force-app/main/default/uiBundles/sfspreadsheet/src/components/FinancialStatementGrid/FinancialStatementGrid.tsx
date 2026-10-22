import { useEffect, useMemo, useRef } from "react";
import { AgGridReact } from "ag-grid-react";
import type { ColDef, GridApi } from "ag-grid-community";
import type { LineItemTemplateRow, Period } from "../../types/financialSpread";
import { buildFinancialColumnDefs, type FinancialGridRowData } from "./financialGridColumnBuilder";
import { ensureGridModulesRegistered } from "../SpreadsheetGrid/gridSetup";
import { spreadsheetGridTheme } from "../SpreadsheetGrid/gridTheme";
import { useDraftStore } from "../../editing/draftStore";

ensureGridModulesRegistered();

export interface FinancialStatementGridProps {
	statementType: string;
	templateRows: LineItemTemplateRow[];
	periods: Period[];
	loading: boolean;
	/**
	 * Common-size ("vertical") analysis toggle, owned by
	 * FinancialStatementWorkbench.tsx and threaded straight through to
	 * `buildFinancialColumnDefs`/`buildPeriodColumn` — see that file's
	 * header comment for why this only ever changes `valueFormatter`'s
	 * output, never `valueGetter`/`valueSetter` or draft-store data.
	 */
	isVerticalAnalysis?: boolean;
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
export function FinancialStatementGrid({ statementType, templateRows, periods, loading, isVerticalAnalysis = false }: FinancialStatementGridProps) {
	const rowData: FinancialGridRowData[] = useMemo(
		() => [...templateRows].sort((a, b) => a.sortOrder - b.sortOrder),
		[templateRows],
	);

	const columnDefs: ColDef<FinancialGridRowData>[] = useMemo(
		() => buildFinancialColumnDefs(periods, templateRows, statementType, isVerticalAnalysis),
		[periods, templateRows, statementType, isVerticalAnalysis],
	);

	const drafts = useDraftStore((s) => s.drafts);

	return (
		<div className="flex h-full flex-col">
			<h2 className="px-1 pb-1 text-sm font-semibold text-gray-700">{statementType.replace(/([a-z])([A-Z])/g, "$1 $2")}</h2>
			<div className="min-h-0 flex-1" role="grid" aria-label={`${statementType} grid`}>
				<FinancialStatementGridInner rowData={rowData} columnDefs={columnDefs} loading={loading} draftsVersion={drafts} />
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
}: {
	rowData: FinancialGridRowData[];
	columnDefs: ColDef<FinancialGridRowData>[];
	loading: boolean;
	draftsVersion: unknown;
}) {
	const gridApiRef = useRef<GridApi<FinancialGridRowData> | null>(null);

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
			}}
			loading={loading}
			animateRows={false}
			suppressCellFocus={false}
			headerHeight={36}
			rowHeight={32}
		/>
	);
}
