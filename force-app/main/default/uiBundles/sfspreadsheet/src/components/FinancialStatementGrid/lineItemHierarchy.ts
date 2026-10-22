import type { LineItemTemplateRow } from "../../types/financialSpread";

/**
 * Collapsible sections for the financial statement grid, built WITHOUT AG
 * Grid's Tree Data feature.
 *
 * Tree Data (`treeData`, `getDataPath`, `autoGroupColumnDef`) is an AG Grid
 * ENTERPRISE-only feature in the installed version (ag-grid-community /
 * ag-grid-react 36.2.0 — see package.json; there is no ag-grid-enterprise
 * dependency anywhere in this project and no `LicenseManager.setLicenseKey`
 * call anywhere in the codebase). This app already hand-rolls other
 * Enterprise-gated behavior in Community (multi-cell range selection in
 * `hooks/spreadsheet/useCellRangeSelection.ts`, clipboard in
 * `hooks/spreadsheet/useGridClipboard.ts` — see gridSetup.ts and the root
 * README's "Enabling optional AG Grid Enterprise features" section). This
 * file follows the same pattern for collapsible sections: instead of a
 * `getDataPath` hierarchy array, it computes a flat parent→children lookup
 * (nearest-SectionHeader-ancestor-by-indent-level) and a row-filtering
 * function that removes collapsed rows from the array passed to AG Grid's
 * `rowData` — the Community-compatible way to hide rows, since AG Grid's
 * row virtualization means a CSS-hidden row would still occupy layout/scroll
 * space incorrectly.
 */

/**
 * For every row in a SORTED (by sortOrder ascending) template row list,
 * determines which `SectionHeader` row (if any) is its nearest ancestor,
 * using the same indent-level walk the spec's original Tree Data
 * `getDataPath` idea needed — just repurposed to build a parent→children
 * lookup instead of a hierarchy path array.
 *
 * The rule: walking the sorted rows in order, a `SectionHeader` at indent
 * level N becomes the "current ancestor at level N" and remains the parent
 * of every later row whose indent level is greater than N, until a sibling
 * or higher-level `SectionHeader` (indent <= N) replaces it. A `Subtotal`/
 * `Total` row that closes a section is associated with the section whose
 * indent level is less than or equal to its own (so "Total Operating
 * Expenses" at indent 0 is a child of the "Operating Expenses" header at
 * indent 0, the same as a LineItem at indent 1+ would be a child of that
 * header) — this is what lets the Subtotal stay keyed to a section so it
 * can be kept visible when that section collapses (see
 * `computeVisibleRows`'s `isSubtotalForCode` handling below, and
 * `financialGridColumnBuilder.ts` for why the Subtotal's own calculated
 * value is never affected by this).
 *
 * A row's "section code" (returned by `getSectionCodeForRow`) is `null` for
 * a top-level `SectionHeader` itself (headers are never hidden) and for any
 * row with no ancestor header at all (e.g. a template with no headers).
 */
export function buildSectionAncestorMap(sortedRows: LineItemTemplateRow[]): Map<string, string | null> {
	const sectionCodeByRowCode = new Map<string, string | null>();
	// Stack of open SectionHeader codes, one entry per indent level seen so far on the path to the current row.
	const ancestorStack: { indentLevel: number; code: string }[] = [];

	for (const row of sortedRows) {
		// Pop any ancestor at an indent level >= this row's own level — a
		// SectionHeader/Subtotal/Total row at indent N closes out any open
		// section whose header was also at indent >= N (siblings, not children).
		while (ancestorStack.length > 0 && ancestorStack[ancestorStack.length - 1].indentLevel >= row.indentLevel && row.rowType === "SectionHeader") {
			ancestorStack.pop();
		}

		if (row.rowType === "SectionHeader") {
			// A top-level (or any) SectionHeader's own ancestor is whatever is
			// left on the stack above it; the header itself is never "inside" a
			// section it defines.
			const parent = ancestorStack.length > 0 ? ancestorStack[ancestorStack.length - 1].code : null;
			sectionCodeByRowCode.set(row.code, parent);
			ancestorStack.push({ indentLevel: row.indentLevel, code: row.code });
			continue;
		}

		// For non-header rows (LineItem, Subtotal, Total), find the nearest
		// still-open ancestor header. A Subtotal/Total closing a section at the
		// SAME indent level as its header (e.g. both at indent 0) is still
		// considered that section's child — it's the row that reports the
		// section's rolled-up value, so it must stay keyed to that section even
		// though it isn't indented past it.
		let ancestor: string | null = null;
		for (let i = ancestorStack.length - 1; i >= 0; i--) {
			const candidate = ancestorStack[i];
			if (row.rowType === "Subtotal" || row.rowType === "Total") {
				// Closes the nearest header at or above this row's indent level.
				if (candidate.indentLevel <= row.indentLevel) {
					ancestor = candidate.code;
					break;
				}
			} else if (candidate.indentLevel < row.indentLevel) {
				ancestor = candidate.code;
				break;
			}
		}
		sectionCodeByRowCode.set(row.code, ancestor);

		// A Subtotal/Total row at indent <= the current section header's level
		// closes that section out for anything that follows (so a sibling
		// SectionHeader at the same level starts a fresh one, and nothing after
		// this Subtotal is mistakenly nested under the closed section).
		if (row.rowType === "Subtotal" || row.rowType === "Total") {
			while (ancestorStack.length > 0 && ancestorStack[ancestorStack.length - 1].indentLevel >= row.indentLevel) {
				ancestorStack.pop();
			}
		}
	}

	return sectionCodeByRowCode;
}

/**
 * Given the full sorted row list and a set of currently-collapsed
 * SectionHeader codes, returns just the rows that should render.
 *
 * Rules:
 * - A plain `LineItem` (or nested `SectionHeader`) row is hidden if its
 *   nearest ancestor section is collapsed (directly or transitively, via a
 *   collapsed ancestor further up the stack).
 * - A `Subtotal`/`Total` row for a collapsed section remains VISIBLE — per
 *   the spec's point 3 and the "Excel Group feature" convention: collapsing
 *   a section still shows its rolled-up total, only the detail rows hide.
 *   Its value is computed independently by `evaluateRowForPeriod` against
 *   the full `allRows`, so hiding other rows never affects what it shows.
 * - A `SectionHeader` row is always visible (so it can always be
 *   re-expanded) unless an ANCESTOR section (not itself) is collapsed.
 */
export function computeVisibleRows(sortedRows: LineItemTemplateRow[], collapsedSectionCodes: ReadonlySet<string>): LineItemTemplateRow[] {
	if (collapsedSectionCodes.size === 0) return sortedRows;

	const sectionCodeByRowCode = buildSectionAncestorMap(sortedRows);

	/** Walks up the ancestor chain from `code`, true if any ancestor (not `code` itself) is collapsed. */
	function hasCollapsedAncestor(code: string): boolean {
		let current = sectionCodeByRowCode.get(code) ?? null;
		const seen = new Set<string>();
		while (current !== null) {
			if (seen.has(current)) return false; // defensive cycle guard; well-formed templates never cycle
			seen.add(current);
			if (collapsedSectionCodes.has(current)) return true;
			current = sectionCodeByRowCode.get(current) ?? null;
		}
		return false;
	}

	return sortedRows.filter((row) => {
		const section = sectionCodeByRowCode.get(row.code) ?? null;

		if (row.rowType === "Subtotal" || row.rowType === "Total") {
			// Visible even if its OWN section is collapsed; hidden only if a
			// higher ancestor section (above the one it closes) is collapsed.
			if (section !== null && collapsedSectionCodes.has(section)) {
				return !hasCollapsedAncestor(section);
			}
			return !hasCollapsedAncestor(row.code);
		}

		if (section !== null && collapsedSectionCodes.has(section)) return false;
		return !hasCollapsedAncestor(row.code);
	});
}

/** True for a row type whose label cell should render a collapse/expand chevron (only SectionHeader rows have children to hide). */
export function isCollapsibleRow(row: LineItemTemplateRow): boolean {
	return row.rowType === "SectionHeader";
}
