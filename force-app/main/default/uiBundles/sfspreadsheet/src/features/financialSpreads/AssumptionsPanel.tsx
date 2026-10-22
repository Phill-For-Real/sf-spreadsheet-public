import { useState } from "react";
import { ChevronDown, TrendingUp } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../../components/ui/collapsible";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import type { AssumptionsInput, FinancialAssumptions } from "../../types/financialSpread";

export interface AssumptionsPanelProps {
	assumptions: FinancialAssumptions | null;
	/** Persists on blur/commit — see this component's header comment for why this intentionally does not go through useAutosave's debounce. */
	onSave: (input: AssumptionsInput) => void | Promise<void>;
	saving: boolean;
}

/**
 * The global growth-driver input panel for "Projected" periods — only
 * rendered by FinancialStatementWorkbench.tsx when at least one period on
 * the spread is Period_Type__c === "Projected" (see this component's call
 * site). An accordion (Collapsible), matching the existing "Filters" panel
 * pattern in pages/AccountSearch.tsx, so it doesn't permanently take up
 * header space on a spread with no projected periods configured yet to
 * input.
 *
 * Deliberately local-state + onBlur, NOT wired through `useDraftStore` /
 * `useAutosave`: assumptions are their own small, independent record
 * (Financial_Assumption__c) with its own save path
 * (FinancialStatementWorkbench's `handleSaveAssumptions`), not a grid cell.
 * Per the task's explicit guidance, debouncing every keystroke here risks
 * surprising mid-type recomputation of every projected cell in the grid;
 * firing only on blur/commit keeps the (still fully live) recompute tied to
 * a deliberate "I'm done typing this one" action instead.
 *
 * The wrapper component below remounts this one (via `key`) whenever a
 * freshly loaded/saved assumptions record arrives, so local input state
 * re-syncs to the server values without an effect that calls `setState`
 * synchronously on every render — React's documented "resetting state with
 * a key" pattern (https://react.dev/learn/you-might-not-need-an-effect),
 * used in place of the sync-on-mount `useEffect` this file started with.
 */
function AssumptionsPanelInner({ assumptions, onSave, saving }: AssumptionsPanelProps) {
	const [open, setOpen] = useState(true);
	const [revenueGrowth, setRevenueGrowth] = useState(toInputString(assumptions?.revenueGrowthPercent));
	const [cogsPercent, setCogsPercent] = useState(toInputString(assumptions?.cogsPercentOfRevenue));
	const [opexGrowth, setOpexGrowth] = useState(toInputString(assumptions?.opexGrowthPercent));

	const commit = () => {
		void onSave({
			revenueGrowthPercent: parseInputNumber(revenueGrowth),
			cogsPercentOfRevenue: parseInputNumber(cogsPercent),
			opexGrowthPercent: parseInputNumber(opexGrowth),
		});
	};

	return (
		<Card data-testid="assumptions-panel">
			<Collapsible open={open} onOpenChange={setOpen}>
				<CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
					<CardTitle className="flex items-center gap-2 text-base font-semibold">
						<TrendingUp className="size-4" />
						Projection Assumptions
					</CardTitle>
					<CollapsibleTrigger asChild>
						<Button variant="ghost" size="icon" aria-label="Toggle projection assumptions">
							<ChevronDown className={`size-4 transition-transform ${open ? "" : "-rotate-90"}`} />
						</Button>
					</CollapsibleTrigger>
				</CardHeader>
				<CollapsibleContent>
					<CardContent className="grid grid-cols-1 gap-4 pt-0 sm:grid-cols-3">
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="assumption-revenue-growth">Revenue Growth %</Label>
							<Input
								id="assumption-revenue-growth"
								type="number"
								inputMode="decimal"
								step="0.1"
								placeholder="e.g. 5"
								value={revenueGrowth}
								onChange={(e) => setRevenueGrowth(e.target.value)}
								onBlur={commit}
								disabled={saving}
							/>
						</div>
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="assumption-cogs-pct">COGS % of Revenue</Label>
							<Input
								id="assumption-cogs-pct"
								type="number"
								inputMode="decimal"
								step="0.1"
								placeholder="e.g. 60"
								value={cogsPercent}
								onChange={(e) => setCogsPercent(e.target.value)}
								onBlur={commit}
								disabled={saving}
							/>
						</div>
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="assumption-opex-growth">OpEx Growth %</Label>
							<Input
								id="assumption-opex-growth"
								type="number"
								inputMode="decimal"
								step="0.1"
								placeholder="e.g. 3"
								value={opexGrowth}
								onChange={(e) => setOpexGrowth(e.target.value)}
								onBlur={commit}
								disabled={saving}
							/>
						</div>
					</CardContent>
				</CollapsibleContent>
			</Collapsible>
		</Card>
	);
}

/**
 * Thin wrapper that forces `AssumptionsPanelInner` to remount (resetting its
 * local input state to match the latest server values) whenever the
 * backing record identity/values change — see the inner component's header
 * comment. `key` is derived from the record's identity plus its three
 * driver values so both "a different/newly-created record arrived" and
 * "the same record's values changed out from under us" (e.g. another tab
 * saved first) reset local state, while an in-progress edit in THIS tab
 * (which only touches local state, not `assumptions`, until blur) is left
 * alone.
 */
export function AssumptionsPanel(props: AssumptionsPanelProps) {
	const { assumptions } = props;
	const key = `${assumptions?.assumptionId ?? "new"}:${assumptions?.revenueGrowthPercent}:${assumptions?.cogsPercentOfRevenue}:${assumptions?.opexGrowthPercent}`;
	return <AssumptionsPanelInner key={key} {...props} />;
}

function toInputString(value: number | null | undefined): string {
	return value === null || value === undefined ? "" : String(value);
}

function parseInputNumber(raw: string): number | null {
	const trimmed = raw.trim();
	if (trimmed === "") return null;
	const num = Number(trimmed);
	return Number.isNaN(num) ? null : num;
}
