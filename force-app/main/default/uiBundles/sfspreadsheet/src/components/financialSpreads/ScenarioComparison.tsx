import type { Period } from "../../types/financialSpread";

interface ScenarioComparisonProps {
	periods: Period[];
	templates: Record<string, unknown>;
	valueScale: "actual" | "thousands" | "millions";
}

export function ScenarioComparison({ periods }: ScenarioComparisonProps) {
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
		return { label, scenarios: Array.from(scenarios.keys()) };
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
					<div className="flex gap-2">
						{allScenarios.map((scenario) => (
							<div key={scenario} className="rounded-md border border-gray-200 bg-white px-3 py-2 text-xs">
								<span className="font-medium text-gray-700">{scenario}</span>
								<span className="text-gray-500">
									{" "}
									{row.scenarios.includes(scenario) ? "✓" : "—"}
								</span>
							</div>
						))}
					</div>
				</div>
			))}
		</div>
	);
}
