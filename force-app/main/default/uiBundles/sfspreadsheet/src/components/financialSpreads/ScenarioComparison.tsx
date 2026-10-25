import { evaluateRowForPeriod, formatRatio, type TemplatesByStatementType } from "../FinancialStatementGrid/financialGridColumnBuilder";
import { KEY_RATIOS_TEMPLATE } from "../../mocks/mockLineItemTemplates";
import type { Period } from "../../types/financialSpread";

interface ScenarioComparisonProps {
	periods: Period[];
	templates: TemplatesByStatementType;
}

/**
 * DSCR and Current Ratio for one scenario's own period, computed through the
 * same evaluateRowForPeriod/resolveCrossStatement path the live grid uses —
 * not a re-derivation — so this view can never drift from what the Key
 * Ratios grid itself would show for that period.
 *
 * `scenarioPeriods` MUST be pre-filtered to the one scenario being scored —
 * passing the full multi-scenario period list here would let a Downside
 * period's PREV_PERIOD()-style lookups (if any ratio ever grows one) walk
 * into a different scenario's periods, since cloneScenario copies
 * Sequence__c verbatim across scenarios (see the cross-scenario
 * period-mixing bug fixed elsewhere in this project for the live Projected-
 * period recompute — this is the same class of mistake, avoided here by
 * construction).
 */
export function computeScenarioRatios(
	period: Period,
	scenarioPeriods: Period[],
	templatesByStatementType: TemplatesByStatementType,
): { dscr: number | null; currentRatio: number | null } {
	const dscrRow = KEY_RATIOS_TEMPLATE.find((r) => r.code === "DSCR");
	const currentRatioRow = KEY_RATIOS_TEMPLATE.find((r) => r.code === "CURRENT_RATIO");

	return {
		dscr: dscrRow ? evaluateRowForPeriod(dscrRow, period, KEY_RATIOS_TEMPLATE, undefined, templatesByStatementType, scenarioPeriods) : null,
		currentRatio: currentRatioRow
			? evaluateRowForPeriod(currentRatioRow, period, KEY_RATIOS_TEMPLATE, undefined, templatesByStatementType, scenarioPeriods)
			: null,
	};
}

/**
 * Side-by-side scenario comparison for the workbench's "Compare" view —
 * one row per distinct period (matched by label + end date across
 * scenarios), one column per scenario that has data for it, showing DSCR
 * and Current Ratio alongside the existing presence indicator.
 */
export function ScenarioComparison({ periods, templates }: ScenarioComparisonProps) {
	// Group periods by label/endDate, then by scenario
	const periodsByLabelAndDate = new Map<string, Map<string, Period>>();

	for (const period of periods) {
		const key = `${period.label}::${period.endDate}`;
		if (!periodsByLabelAndDate.has(key)) {
			periodsByLabelAndDate.set(key, new Map());
		}
		periodsByLabelAndDate.get(key)!.set(period.scenario, period);
	}

	const allScenarios = Array.from(new Set(periods.map((p) => p.scenario))).sort();

	if (allScenarios.length <= 1) {
		return null;
	}

	// Each scenario's own periods, pre-filtered once — passed into
	// computeScenarioRatios for every row so no cross-scenario period ever
	// reaches evaluateRowForPeriod for a different scenario's calculation.
	const periodsByScenario = new Map<string, Period[]>();
	for (const scenario of allScenarios) {
		periodsByScenario.set(scenario, periods.filter((p) => p.scenario === scenario));
	}

	return (
		<div className="space-y-4 rounded-lg border border-gray-200 bg-gray-50 p-4">
			<div className="text-sm font-semibold text-gray-900">Scenario Comparison</div>

			{Array.from(periodsByLabelAndDate.entries()).map(([key, periodsByScenarioForLabel]) => {
				const [label] = key.split("::");
				return (
					<div key={key} className="space-y-2">
						<div className="text-xs font-medium text-gray-600">{label}</div>
						<div className="flex gap-2">
							{allScenarios.map((scenario) => {
								const period = periodsByScenarioForLabel.get(scenario);
								if (!period) {
									return (
										<div key={scenario} className="rounded-md border border-gray-200 bg-white px-3 py-2 text-xs">
											<div className="font-medium text-gray-700">{scenario}</div>
											<div className="text-gray-500">—</div>
										</div>
									);
								}

								const { dscr, currentRatio } = computeScenarioRatios(period, periodsByScenario.get(scenario) ?? [period], templates);

								return (
									<div key={scenario} className="rounded-md border border-gray-200 bg-white px-3 py-2 text-xs">
										<div className="font-medium text-gray-700">{scenario}</div>
										<div className="text-gray-500">DSCR: {formatRatio(dscr)}</div>
										<div className="text-gray-500">Current Ratio: {formatRatio(currentRatio)}</div>
									</div>
								);
							})}
						</div>
					</div>
				);
			})}
		</div>
	);
}
