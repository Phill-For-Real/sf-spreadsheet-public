import { useEffect, useMemo, useState } from "react";
import { AlertCircle, AlertTriangle } from "lucide-react";
import { AgGridReact } from "ag-grid-react";
import { AllCommunityModule, ModuleRegistry } from "ag-grid-community";
import type { ColDef } from "ag-grid-community";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { Badge } from "../../components/ui/badge";
import { spreadsheetGridTheme } from "../../components/SpreadsheetGrid/gridTheme";
import {
	buildAutomationMatrix,
	type AutomationCounts,
	type MatrixRow,
	type MatrixExecutionContext,
} from "../../utils/executionArchitectureMatrix";
import { getExecutionArchitecture, type ExecutionArchitectureRecord } from "../../data/executionArchitectureService";
import "ag-grid-community/styles/ag-grid.css";

// Ensure modules are registered once
let registered = false;
function ensureGridModulesRegistered() {
	if (registered) return;
	ModuleRegistry.registerModules([AllCommunityModule]);
	registered = true;
}

interface DrillDownRecord extends ExecutionArchitectureRecord {
	displayType: string;
}

/**
 * Cell renderer showing the count of automations and optionally triggering drill-down.
 */
function CountCell(props: { value: AutomationCounts; onDrillDown: () => void }) {
	const { value, onDrillDown } = props;
	const hasAny = value.triggerCount > 0 || value.flowCount > 0;

	if (!hasAny) {
		return <span className="text-gray-400">—</span>;
	}

	return (
		<button
			onClick={onDrillDown}
			className="text-left hover:underline cursor-pointer text-blue-600"
			title="Click to see details"
		>
			<div className="text-sm">
				{value.triggerCount > 0 && <div>{value.triggerCount} Trigger{value.triggerCount > 1 ? "s" : ""}</div>}
				{value.flowCount > 0 && <div>{value.flowCount} Flow{value.flowCount > 1 ? "s" : ""}</div>}
			</div>
		</button>
	);
}

/**
 * Cell class rule for risk highlighting.
 */
function getCellClassRules() {
	return {
		"bg-red-100 border border-red-300": (params: any) => {
			// Error: multiple triggers in same context
			const counts = params.value as AutomationCounts | undefined;
			return !!(counts && counts.triggerCount > 1);
		},
		"bg-yellow-100 border border-yellow-300": (params: any) => {
			// Warning: trigger + flow race condition
			const counts = params.value as AutomationCounts | undefined;
			return !!(counts && counts.triggerCount > 0 && counts.flowCount > 0);
		},
	};
}

export default function ExecutionArchitectureNavigatorPage() {
	const [matrix, setMatrix] = useState<MatrixRow[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [selectedCell, setSelectedCell] = useState<{
		objectApiName: string;
		context: MatrixExecutionContext;
		records: DrillDownRecord[];
	} | null>(null);

	ensureGridModulesRegistered();

	// Load execution architecture data on mount
	useEffect(() => {
		let isMounted = true;
		setLoading(true);
		setError(null);

		(async () => {
			try {
				const records = await getExecutionArchitecture();
				if (!isMounted) return;
				const matrixData = buildAutomationMatrix(records);
				setMatrix(matrixData);
			} catch (err) {
				if (!isMounted) return;
				setError(err instanceof Error ? err.message : "Failed to load execution architecture data");
			} finally {
				if (isMounted) {
					setLoading(false);
				}
			}
		})();

		return () => {
			isMounted = false;
		};
	}, []);

	// Build column definitions
	const columnDefs = useMemo<ColDef<any>[]>(() => {
		const contexts: MatrixExecutionContext[] = [
			"BeforeInsert",
			"AfterInsert",
			"BeforeUpdate",
			"AfterUpdate",
			"BeforeDelete",
			"AfterDelete",
		];

		return [
			{
				field: "objectApiName",
				headerName: "Object",
				width: 180,
				pinned: "left",
				cellClass: "font-semibold",
			},
			...contexts.map((context) => ({
				headerName: context.replace(/([A-Z])/g, " $1").trim(),
				width: 140,
				valueGetter: (params: any) => params.data?.cells?.[context],
				cellRenderer: (params: any) => (
					<CountCell
						value={params.value}
						onDrillDown={() => {
							if (params.value?.triggerCount > 0 || params.value?.flowCount > 0) {
								const records: DrillDownRecord[] = [
									...params.value.triggers.map((r: ExecutionArchitectureRecord) => ({
										...r,
										displayType: "Apex Trigger",
									})),
									...params.value.flows.map((r: ExecutionArchitectureRecord) => ({
										...r,
										displayType: "Flow",
									})),
								];
								setSelectedCell({
									objectApiName: params.data.objectApiName,
									context,
									records,
								});
							}
						}}
					/>
				),
				cellClassRules: getCellClassRules(),
			})),
		];
	}, []);

	// Summary statistics
	const stats = useMemo(() => {
		const totalObjects = matrix.length;
		const riskyCells = matrix.filter((r) => r.hasRisk).length;
		const errorCells = matrix.filter((r) => r.riskLevel === "error").length;

		return { totalObjects, riskyCells, errorCells };
	}, [matrix]);

	if (loading) {
		return (
			<div className="flex h-[calc(100vh-4rem)] flex-col bg-white items-center justify-center">
				<div className="text-center">
					<div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
					<p className="mt-4 text-gray-600">Loading execution architecture...</p>
				</div>
			</div>
		);
	}

	if (error) {
		return (
			<div className="flex h-[calc(100vh-4rem)] flex-col bg-white p-4">
				<Alert variant="destructive">
					<AlertCircle className="h-4 w-4" />
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			</div>
		);
	}

	return (
		<div className="flex h-[calc(100vh-4rem)] flex-col bg-white">
			{/* Header with statistics */}
			<div className="border-b border-gray-200 p-4">
				<h1 className="text-xl font-bold text-gray-900 mb-3">Execution Architecture Navigator</h1>
				<div className="flex flex-wrap gap-4 text-sm">
					<div className="flex items-center gap-2">
						<span className="font-semibold text-gray-700">{stats.totalObjects} Objects</span>
					</div>
					{stats.errorCells > 0 && (
						<div className="flex items-center gap-2 bg-red-50 px-3 py-1 rounded">
							<AlertCircle className="h-4 w-4 text-red-600" />
							<span className="text-red-700 font-semibold">{stats.errorCells} Critical</span>
						</div>
					)}
					{stats.riskyCells > 0 && (
						<div className="flex items-center gap-2 bg-yellow-50 px-3 py-1 rounded">
							<AlertTriangle className="h-4 w-4 text-yellow-600" />
							<span className="text-yellow-700 font-semibold">{stats.riskyCells - stats.errorCells} Warnings</span>
						</div>
					)}
				</div>
			</div>

			{/* Matrix grid */}
			<div className="flex-1 overflow-hidden">
				<AgGridReact
					columnDefs={columnDefs}
					rowData={matrix}
					theme={spreadsheetGridTheme}
					rowHeight={48}
					headerHeight={40}
					suppressHorizontalScroll={false}
				/>
			</div>

			{/* Drill-down detail panel */}
			{selectedCell && (
				<div className="border-t border-gray-200 bg-gray-50 p-4 max-h-64 overflow-y-auto">
					<div className="flex justify-between items-center mb-3">
						<h2 className="font-semibold text-gray-900">
							{selectedCell.objectApiName} → {selectedCell.context}
						</h2>
						<button
							onClick={() => setSelectedCell(null)}
							className="text-gray-500 hover:text-gray-700"
							aria-label="Close drill-down"
						>
							✕
						</button>
					</div>
					<div className="space-y-2">
						{selectedCell.records.map((record) => (
							<div
								key={`${record.id}-${record.automationType}`}
								className="bg-white border border-gray-200 rounded p-3 flex justify-between items-center"
							>
								<div className="flex-1">
									<div className="font-semibold text-gray-900">{record.name}</div>
									<div className="text-xs text-gray-600">
										{record.displayType} • {record.status}
									</div>
								</div>
								<Badge className="bg-blue-100 text-blue-900">{record.displayType}</Badge>
							</div>
						))}
					</div>
				</div>
			)}
		</div>
	);
}
