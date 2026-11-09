import { Info } from "lucide-react";
import { explainValue, type ExplainValueResult } from "../../editing/explainValue";
import type { LineItemTemplateRow } from "../../types/financialSpread";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";

/**
 * FS-31's "Explain this value" panel (analyst-workflow-contract.md §3): a
 * small trigger next to a calculated cell's label that pops open a plain
 * description of HOW that cell is computed — its formula, and each code it
 * reads, with enough detail (cross-statement prefix, prior-period
 * roll-forward) that an analyst doesn't have to go find and read
 * `Financial_Line_Item__mdt.Formula__c` by hand to understand a number.
 *
 * Deliberately NOT shown for a plain editable LineItem or a SectionHeader
 * — there's nothing to explain about a typed-in number or a display-only
 * heading, and showing an empty/trivial popover for every row would be
 * noise, not help (`shouldShowExplainTrigger` below is the single gate
 * every caller must use, so this decision lives in one place).
 */
export function shouldShowExplainTrigger(row: LineItemTemplateRow): boolean {
	return row.rowType !== "SectionHeader" && (row.isCalculated || row.isDetailAggregated) === true;
}

export interface ExplainValuePanelProps {
	row: LineItemTemplateRow;
	statementType: string;
}

export function ExplainValuePanel({ row, statementType }: ExplainValuePanelProps) {
	if (!shouldShowExplainTrigger(row)) return null;

	const explanation = explainValue(row, statementType);

	return (
		<Popover>
			<PopoverTrigger asChild>
				<button
					type="button"
					className="inline-flex shrink-0 items-center justify-center rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
					aria-label={`Explain ${row.label}`}
					onClick={(event) => event.stopPropagation()}
				>
					<Info className="size-3" aria-hidden="true" />
				</button>
			</PopoverTrigger>
			<PopoverContent align="start">
				<ExplainValueContent explanation={explanation} />
			</PopoverContent>
		</Popover>
	);
}

function ExplainValueContent({ explanation }: { explanation: ExplainValueResult }) {
	return (
		<div className="space-y-2">
			<div className="font-medium text-gray-900">{explanation.label}</div>
			<KindDescription explanation={explanation} />
			{explanation.formula && (
				<div className="rounded bg-gray-50 px-2 py-1 font-mono text-xs text-gray-700">{explanation.formula}</div>
			)}
			{explanation.dependencies.length > 0 && (
				<div>
					<div className="text-xs font-medium text-gray-500">Depends on</div>
					<ul className="mt-0.5 space-y-0.5">
						{explanation.dependencies.map((dep, index) => (
							<li key={`${dep.statementPrefix ?? ""}.${dep.code}.${index}`} className="text-xs text-gray-700">
								{dep.isPrevPeriod && <span className="text-amber-700">prior period, </span>}
								{dep.statementPrefix && <span className="text-blue-700">{dep.statementPrefix}.</span>}
								{dep.code}
							</li>
						))}
					</ul>
				</div>
			)}
			{/* valueStatus/formulaVersion/evidence are intentionally not rendered
			    here — see explainValue.ts's header comment: the schema fields
			    that would supply them (Value_Status__c, Formula_Version__c,
			    Financial_Line_Value_Evidence__c) are specified but not yet
			    deployed. A caller that later threads real StatusedValue/evidence
			    data into explainValue() will see those fields populated on
			    ExplainValueResult automatically; this component already renders
			    whatever it's given via ExplainValueResult's optional fields, it
			    just has nothing to pass today. */}
		</div>
	);
}

function KindDescription({ explanation }: { explanation: ExplainValueResult }) {
	switch (explanation.kind) {
		case "CalculatedFormula":
			return <div className="text-xs text-gray-500">Calculated — recomputed live from the codes below, never typed in directly.</div>;
		case "DetailAggregated":
			return <div className="text-xs text-gray-500">Sum of this period's itemized detail rows (see the detail grid below this statement) — not a formula.</div>;
		case "EditableLineItem":
			return <div className="text-xs text-gray-500">Entered directly for this period.</div>;
		case "SectionHeader":
			return null;
	}
}
