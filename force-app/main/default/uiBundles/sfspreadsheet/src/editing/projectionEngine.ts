import type { Period, Scenario } from "../types/financialSpread";

/**
 * Pure calculation engine for "Projected" period auto-population — the
 * financial-grid counterpart to `formulaEvaluator.ts`'s role for
 * Subtotal/Total rows. Deliberately has no dependency on AG Grid, the draft
 * store, or Salesforce: callers supply a `getActualValue` lookup (however
 * they want to resolve "the current value of this line item for this
 * period" — draft-over-baseline via `useDraftStore`, a plain object in a
 * test, etc.) so this module stays unit-testable in isolation, same
 * rationale as `evaluateFormula`.
 *
 * Only three line-item codes are ever "projection-driven" today — Revenue
 * growth, COGS-as-%-of-Revenue, and OpEx growth are the three global
 * drivers the feature spec calls for, and they map onto the Income
 * Statement template's NET_REVENUE/COGS/OPEX codes specifically (see
 * mocks/mockLineItemTemplates.ts / the equivalent Financial_Line_Item__mdt
 * records). A statement type with none of these codes (e.g. Balance Sheet,
 * Personal Financial Statement) is simply unaffected — every row on those
 * templates stays ordinary manual entry even for a Projected period.
 */

export type ProjectionDriver = "revenue" | "cogs" | "opex";

const REVENUE_CODE = "NET_REVENUE";
const COGS_CODE = "COGS";
const OPEX_CODE = "OPEX";

const PROJECTION_DRIVER_BY_CODE: Record<string, ProjectionDriver> = {
	[REVENUE_CODE]: "revenue",
	[COGS_CODE]: "cogs",
	[OPEX_CODE]: "opex",
};

export const PROJECTION_LINE_ITEM_CODES = {
	revenue: REVENUE_CODE,
	cogs: COGS_CODE,
	opex: OPEX_CODE,
} as const;

/** Returns which global driver (if any) a line item code is governed by for Projected periods. */
export function getProjectionDriver(code: string): ProjectionDriver | undefined {
	return PROJECTION_DRIVER_BY_CODE[code];
}

/** True for any code whose value, on a Projected period, is calculated from an assumption rather than typed in directly. */
export function isProjectionDriven(code: string): boolean {
	return code in PROJECTION_DRIVER_BY_CODE;
}

/**
 * The three global growth-rate/mix assumptions, independent of the
 * `Financial_Assumption__c` record shape (no `assumptionId`/`spreadId`) so
 * this module never needs to know how assumptions are persisted.
 */
export interface ProjectionAssumptions {
	revenueGrowthPercent: number | null;
	cogsPercentOfRevenue: number | null;
	opexGrowthPercent: number | null;
}

/**
 * Per-scenario assumption sets (A12/NF-038 fix). `Financial_Assumption__c`
 * is one-per-spread today (see FinancialAssumptions' own header comment in
 * types/financialSpread.ts), so every scenario on a spread currently shares
 * identical growth assumptions — this map is the shape a future
 * scenario-scoped `Financial_Assumption__c` (not yet deployed; see
 * docs/financial-spreading/forecast-driver-contract.md section 1) would
 * populate. A scenario with no entry resolves to `null` (nothing entered
 * for THAT scenario), never silently falling back to another scenario's
 * assumptions — a Stress case with no assumptions of its own must render
 * its Projected periods as incomplete, not borrow Base's numbers.
 */
export type ProjectionAssumptionsByScenario = Partial<Record<Scenario, ProjectionAssumptions>>;

function resolveAssumptionsForScenario(
	scenario: Scenario,
	assumptionsByScenario: ProjectionAssumptionsByScenario | null,
): ProjectionAssumptions | null {
	if (!assumptionsByScenario) return null;
	return assumptionsByScenario[scenario] ?? null;
}

/** Rounds to currency precision (cents), matching Financial_Line_Value__c.Value__c's Currency(18,2) scale, so recompute results compare/stabilize cleanly rather than drifting on floating-point noise. */
export function roundCurrency(value: number): number {
	return Math.round(value * 100) / 100;
}

function findPreviousPeriod(period: Period, periodsSortedBySequence: Period[]): Period | null {
	const index = periodsSortedBySequence.findIndex((p) => p.periodId === period.periodId);
	if (index <= 0) return null;
	return periodsSortedBySequence[index - 1];
}

/**
 * Revenue(Projected period) = Revenue(immediately preceding period by
 * Sequence__c) * (1 + Revenue Growth %). For a non-Projected period, this
 * is simply whatever actual value is already stored — it is never derived.
 *
 * Chains correctly through multiple consecutive Projected periods by
 * recursing on the *previous* period rather than reading anything cached:
 * if the previous period is itself Projected, its own projected Revenue is
 * computed the same way (ultimately bottoming out at a non-Projected
 * period's actual value), so period 3's projection builds on period 2's
 * projected value rather than skipping back to the last historical period.
 * This also means the engine never depends on *write order* — callers can
 * recompute periods in any order and still get a consistent answer, since
 * each call recomputes its whole dependency chain from scratch.
 */
export function computeProjectedRevenue(
	period: Period,
	periodsSortedBySequence: Period[],
	assumptionsByScenario: ProjectionAssumptionsByScenario | null,
	getActualRevenue: (periodId: string) => number | null,
): number | null {
	if (period.periodType !== "Projected") {
		return getActualRevenue(period.periodId);
	}
	const assumptions = resolveAssumptionsForScenario(period.scenario, assumptionsByScenario);
	if (!assumptions || assumptions.revenueGrowthPercent === null) return null;

	const previous = findPreviousPeriod(period, periodsSortedBySequence);
	if (!previous) return null;

	const previousRevenue = computeProjectedRevenue(previous, periodsSortedBySequence, assumptionsByScenario, getActualRevenue);
	if (previousRevenue === null) return null;

	return previousRevenue * (1 + assumptions.revenueGrowthPercent / 100);
}

/**
 * OpEx(Projected period) = OpEx(immediately preceding period by
 * Sequence__c) * (1 + OpEx Growth %) — same chaining rule as Revenue, but
 * driven by its own independent growth-rate assumption and its own prior
 * actual/projected OpEx value (not Revenue).
 */
export function computeProjectedOpex(
	period: Period,
	periodsSortedBySequence: Period[],
	assumptionsByScenario: ProjectionAssumptionsByScenario | null,
	getActualOpex: (periodId: string) => number | null,
): number | null {
	if (period.periodType !== "Projected") {
		return getActualOpex(period.periodId);
	}
	const assumptions = resolveAssumptionsForScenario(period.scenario, assumptionsByScenario);
	if (!assumptions || assumptions.opexGrowthPercent === null) return null;

	const previous = findPreviousPeriod(period, periodsSortedBySequence);
	if (!previous) return null;

	const previousOpex = computeProjectedOpex(previous, periodsSortedBySequence, assumptionsByScenario, getActualOpex);
	if (previousOpex === null) return null;

	return previousOpex * (1 + assumptions.opexGrowthPercent / 100);
}

/**
 * COGS(Projected period) = Revenue(SAME period) * COGS % of Revenue — unlike
 * Revenue/OpEx, this does not chain off the previous period's COGS; it is
 * purely a function of the current period's (possibly itself projected)
 * Revenue. COGS is only ever derived for a Projected period — a
 * non-Projected period's COGS is always plain manual entry, so this
 * returns `null` (meaning "nothing to compute/override") rather than an
 * actual lookup for those.
 */
export function computeProjectedCogs(
	period: Period,
	periodsSortedBySequence: Period[],
	assumptionsByScenario: ProjectionAssumptionsByScenario | null,
	getActualRevenue: (periodId: string) => number | null,
): number | null {
	if (period.periodType !== "Projected") return null;
	const assumptions = resolveAssumptionsForScenario(period.scenario, assumptionsByScenario);
	if (!assumptions || assumptions.cogsPercentOfRevenue === null) return null;

	const revenue = computeProjectedRevenue(period, periodsSortedBySequence, assumptionsByScenario, getActualRevenue);
	if (revenue === null) return null;

	return revenue * (assumptions.cogsPercentOfRevenue / 100);
}

export interface ProjectedValue {
	periodId: string;
	lineItemCode: string;
	value: number | null;
}

/**
 * Computes every projection-driven cell's value across every Projected
 * period on a spread, in one pass — the orchestration layer that
 * `useProjectionRecompute` (src/hooks) calls to know what to write into the
 * draft store. `driverCodesPresent` restricts the output to only the codes
 * actually present in the statement template(s) currently rendered (e.g. a
 * spread showing only a Balance Sheet / Personal Financial Statement has
 * none of NET_REVENUE/COGS/OPEX, so this returns nothing and no cell is
 * ever touched) — this module has no knowledge of which statement types
 * exist; that's the caller's job.
 *
 * Order of iteration doesn't matter for correctness: each
 * `computeProjected*` call recomputes its own dependency chain recursively
 * from `getActualValue`, so period 3's Revenue is derived fresh from period
 * 2's (itself recursively derived) Revenue on every call — there's no
 * reliance on having already written period 2's result anywhere first.
 */
export function computeAllProjectedValues(
	periods: Period[],
	driverCodesPresent: ReadonlySet<string>,
	assumptionsByScenario: ProjectionAssumptionsByScenario | null,
	getActualValue: (periodId: string, lineItemCode: string) => number | null,
): ProjectedValue[] {
	const sorted = [...periods].sort((a, b) => a.sequence - b.sequence);
	const getActualRevenue = (periodId: string) => getActualValue(periodId, REVENUE_CODE);
	const getActualOpex = (periodId: string) => getActualValue(periodId, OPEX_CODE);

	const results: ProjectedValue[] = [];

	for (const period of sorted) {
		if (period.periodType !== "Projected") continue;

		if (driverCodesPresent.has(REVENUE_CODE)) {
			const value = computeProjectedRevenue(period, sorted, assumptionsByScenario, getActualRevenue);
			results.push({ periodId: period.periodId, lineItemCode: REVENUE_CODE, value: value === null ? null : roundCurrency(value) });
		}
		if (driverCodesPresent.has(COGS_CODE)) {
			const value = computeProjectedCogs(period, sorted, assumptionsByScenario, getActualRevenue);
			results.push({ periodId: period.periodId, lineItemCode: COGS_CODE, value: value === null ? null : roundCurrency(value) });
		}
		if (driverCodesPresent.has(OPEX_CODE)) {
			const value = computeProjectedOpex(period, sorted, assumptionsByScenario, getActualOpex);
			results.push({ periodId: period.periodId, lineItemCode: OPEX_CODE, value: value === null ? null : roundCurrency(value) });
		}
	}

	return results;
}
