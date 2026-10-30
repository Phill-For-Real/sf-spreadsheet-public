import type { ExecutionArchitectureRecord } from "../data/executionArchitectureService";

/**
 * Execution contexts used in the matrix. For Apex Triggers, these are the
 * standard trigger contexts. For Flows, BeforeSave and AfterSave map to
 * the closest equivalents in the Apex Trigger space.
 */
export type MatrixExecutionContext =
	| "BeforeInsert"
	| "AfterInsert"
	| "BeforeUpdate"
	| "AfterUpdate"
	| "BeforeDelete"
	| "AfterDelete";

/**
 * A cell in the matrix showing counts of automations for a given
 * (object, executionContext) pair.
 */
export interface AutomationCounts {
	triggerCount: number;
	flowCount: number;
	triggers: ExecutionArchitectureRecord[];
	flows: ExecutionArchitectureRecord[];
}

/**
 * A row in the matrix: one object with counts for each execution context.
 */
export interface MatrixRow {
	objectApiName: string;
	cells: Record<MatrixExecutionContext, AutomationCounts>;
	hasRisk: boolean;
	riskLevel: "none" | "warning" | "error";
}

/**
 * Maps Flow execution contexts to Apex Trigger equivalents for display.
 * BeforeSave triggers before insert or update, so it maps to both;
 * AfterSave triggers after insert or update, so it maps to both;
 * BeforeDelete and AfterDelete map directly.
 */
function mapFlowContextToMatrixContexts(
	flowContext: ExecutionArchitectureRecord["executionContext"],
): MatrixExecutionContext[] {
	switch (flowContext) {
		case "BeforeSave":
			return ["BeforeInsert", "BeforeUpdate"];
		case "AfterSave":
			return ["AfterInsert", "AfterUpdate"];
		case "BeforeDelete":
			return ["BeforeDelete"];
		case "Other":
			return [];
		default:
			return [];
	}
}

/**
 * Builds a matrix of automations by object and execution context from
 * a flat list of execution architecture records. Each cell shows counts
 * and flags risk conditions (multiple triggers in the same context, or
 * trigger + flow race conditions).
 */
export function buildAutomationMatrix(records: ExecutionArchitectureRecord[]): MatrixRow[] {
	// Group records by object and execution context
	const groupedByObjectAndContext = new Map<
		string,
		Map<MatrixExecutionContext, AutomationCounts>
	>();

	for (const record of records) {
		// Determine which matrix contexts this record occupies
		let matrixContexts: MatrixExecutionContext[] = [];
		if (record.automationType === "ApexTrigger") {
			const ctx = record.executionContext as MatrixExecutionContext;
			matrixContexts = [ctx];
		} else if (record.automationType === "Flow") {
			matrixContexts = mapFlowContextToMatrixContexts(record.executionContext);
		}

		// Add record to each applicable context in the matrix
		for (const context of matrixContexts) {
			if (!groupedByObjectAndContext.has(record.objectApiName)) {
				groupedByObjectAndContext.set(record.objectApiName, new Map());
			}
			const contextsMap = groupedByObjectAndContext.get(record.objectApiName)!;

			if (!contextsMap.has(context)) {
				contextsMap.set(context, {
					triggerCount: 0,
					flowCount: 0,
					triggers: [],
					flows: [],
				});
			}

			const counts = contextsMap.get(context)!;
			if (record.automationType === "ApexTrigger") {
				counts.triggerCount += 1;
				counts.triggers.push(record);
			} else {
				counts.flowCount += 1;
				counts.flows.push(record);
			}
		}
	}

	// Convert grouped data to matrix rows, sorted by object name
	const allContexts: MatrixExecutionContext[] = [
		"BeforeInsert",
		"AfterInsert",
		"BeforeUpdate",
		"AfterUpdate",
		"BeforeDelete",
		"AfterDelete",
	];

	const rows: MatrixRow[] = [];
	const sortedObjects = Array.from(groupedByObjectAndContext.keys()).sort();

	for (const objectApiName of sortedObjects) {
		const contextsMap = groupedByObjectAndContext.get(objectApiName)!;
		const cells: Record<MatrixExecutionContext, AutomationCounts> = {} as Record<
			MatrixExecutionContext,
			AutomationCounts
		>;

		// Initialize all context cells, even if empty
		for (const context of allContexts) {
			cells[context] = contextsMap.get(context) || {
				triggerCount: 0,
				flowCount: 0,
				triggers: [],
				flows: [],
			};
		}

		// Determine risk level
		let riskLevel: "none" | "warning" | "error" = "none";
		for (const counts of Object.values(cells)) {
			// Error: multiple triggers in same context (violates best practice)
			if (counts.triggerCount > 1) {
				riskLevel = "error";
				break;
			}
			// Warning: trigger + flow in same before context (race condition risk)
			if (counts.triggerCount > 0 && counts.flowCount > 0) {
				riskLevel = "warning";
			}
		}

		rows.push({
			objectApiName,
			cells,
			hasRisk: riskLevel !== "none",
			riskLevel,
		});
	}

	return rows;
}

/**
 * Gets all objects that have at least one automation.
 */
export function getObjectsWithAutomations(records: ExecutionArchitectureRecord[]): string[] {
	const objectSet = new Set(records.map((r) => r.objectApiName));
	return Array.from(objectSet).sort();
}
