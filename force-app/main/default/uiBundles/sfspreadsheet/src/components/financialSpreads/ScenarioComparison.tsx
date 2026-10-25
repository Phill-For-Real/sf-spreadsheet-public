import type { Period } from "../../types/financialSpread";
import type { TemplatesByStatementType } from "../FinancialStatementGrid/financialGridColumnBuilder";
import { evaluateRowForPeriod } from "../FinancialStatementGrid/financialGridColumnBuilder";

interface ScenarioComparisonProps {
	periods: Period[];
	templates: TemplatesByStatementType;
	valueScale: "actual" | "thousands" | "millions";
	allPeriods: Period[];
}

/**
 * Formats a ratio value (e.g. DSCR, Current Ratio) with "x" suffix.
 * Returns "—" for null/NaN values (safe-division-by-zero or inapplicable metrics).
 */
function formatRatio(value: number | null): string {
	if (value === null) return "—";
	if (Number.isNaN(value)) return "—";
	return `${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}x`;
}

/**
 * Computes DSCR and Current Ratio for a scenario's specific period.
 * Returns an object with both values, null if the computation fails or the rows don't exist.
 */
function computeScenarioMetrics(
	period: Period,
	scenarioPeriods: Period[],
	templates: TemplatesByStatementType,
): { dscr: number | null; currentRatio: number | null } {
	if (!templates.KeyRatios) {
		return { dscr: null, currentRatio: null };
	}

	const keyRatiosRows = templates.KeyRatios;
	const dscrRow = keyRatiosRows.find((r) => r.code === "DSCR");
	const currentRatioRow = keyRatiosRows.find((r) => r.code === "CURRENT_RATIO");

	const dscr = dscrRow
		? evaluateRowForPeriod(dscrRow, period, keyRatiosRows, new Set(), templates, scenarioPeriods)
		: null;
	const currentRatio = currentRatioRow
		? evaluateRowForPeriod(currentRatioRow, period, keyRatiosRows, new Set(), templates, scenarioPeriods)
		: null;

	return { dscr, currentRatio };
}

export function ScenarioComparison({ periods, templates, allPeriods }: ScenarioComparisonProps) {
	// Group periods by label/endDate, then by scenario
	const periodsByLabelAndDate = new Map<string, Map<string, Period>>();

	for (const period of periods) {
		const key = `${period.label}::${period.endDate}`;
		if (!periodsByLabelAndDate.has(key)) {
			periodsByLabelAndDate.set(key, new Map());
		}
		periodsByLabelAndDate.get(key)!.set(period.scenario, period);
	}

	// Build comparison rows
	const comparisonData = Array.from(periodsByLabelAndDate.entries()).map(([key, scenarios]) => {
		const [label] = key.split("::");
		return { label, scenarios: Array.from(scenarios.entries()) };
	});

	const allScenarios = Array.from(new Set(periods.map((p) => p.scenario))).sort();

	if (allScenarios.length <= 1) {
		return null;
	}

	return (
		<div className="space-y-4 rounded-lg border border-gray-200 bg-gray-50 p-4">
			<div className="text-sm font-semibold text-gray-900">Scenario Comparison</div>

			{comparisonData.map((row) => (
				<div key={row.label} className="space-y-2">
					<div className="text-xs font-medium text-gray-600">{row.label}</div>
					<div className="overflow-x-auto">
						<table className="w-full border-collapse text-xs">
							<thead>
								<tr>
									<th className="border-b border-gray-300 px-2 py-1 text-left font-medium text-gray-700">Scenario</th>
									<th className="border-b border-gray-300 px-2 py-1 text-right font-medium text-gray-700">DSCR</th>
									<th className="border-b border-gray-300 px-2 py-1 text-right font-medium text-gray-700">Current Ratio</th>
									<th className="border-b border-gray-300 px-2 py-1 text-center font-medium text-gray-700">Available</th>
								</tr>
							</thead>
							<tbody>
								{allScenarios.map((scenario) => {
									const period = row.scenarios.find(([s]) => s === scenario)?.[1];
									const scenarioPeriods = allPeriods.filter((p) => p.scenario === scenario);
									const metrics = period ? computeScenarioMetrics(period, scenarioPeriods, templates) : null;

									return (
										<tr key={scenario} className="border-b border-gray-200 hover:bg-white">
											<td className="px-2 py-1.5 font-medium text-gray-700">{scenario}</td>
											<td className="px-2 py-1.5 text-right text-gray-600">{period && metrics ? formatRatio(metrics.dscr) : "—"}</td>
											<td className="px-2 py-1.5 text-right text-gray-600">{period && metrics ? formatRatio(metrics.currentRatio) : "—"}</td>
											<td className="px-2 py-1.5 text-center text-gray-500">{period ? "✓" : "—"}</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				</div>
			))}
		</div>
	);
}
