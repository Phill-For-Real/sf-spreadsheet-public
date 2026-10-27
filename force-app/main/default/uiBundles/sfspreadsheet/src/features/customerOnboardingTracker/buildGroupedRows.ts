import type { LoadedRecord } from "../../types/record";
import type { SpreadsheetRowData } from "../../components/SpreadsheetGrid/gridColumnBuilder";

/**
 * Builds grouped rows for the Customer Onboarding Tracker:
 * Accounts followed by their child Tasks, grouped by Account.
 * Tasks are matched to Accounts via Task.WhatId -> Account.recordId.
 */
export function buildGroupedRows(
	accounts: LoadedRecord[],
	tasks: LoadedRecord[],
): SpreadsheetRowData[] {
	const rows: SpreadsheetRowData[] = [];

	// Build a map of WhatId -> tasks for quick lookup
	const tasksByWhatId = new Map<string, LoadedRecord[]>();
	for (const task of tasks) {
		const whatId = String(task.fields.WhatId?.value ?? "");
		if (!tasksByWhatId.has(whatId)) {
			tasksByWhatId.set(whatId, []);
		}
		tasksByWhatId.get(whatId)!.push(task);
	}

	// Add accounts and their tasks
	for (const account of accounts) {
		rows.push({
			objectApiName: "Account",
			recordId: account.key.recordId,
		});

		const accountTasks = tasksByWhatId.get(account.key.recordId) || [];
		for (const task of accountTasks) {
			rows.push({
				objectApiName: "Task",
				recordId: task.key.recordId,
			});
		}
	}

	// Add any orphaned tasks (those whose WhatId doesn't match any account)
	const accountIds = new Set(accounts.map((a) => a.key.recordId));
	for (const task of tasks) {
		const whatId = String(task.fields.WhatId?.value ?? "");
		if (!accountIds.has(whatId)) {
			rows.push({
				objectApiName: "Task",
				recordId: task.key.recordId,
			});
		}
	}

	return rows;
}
