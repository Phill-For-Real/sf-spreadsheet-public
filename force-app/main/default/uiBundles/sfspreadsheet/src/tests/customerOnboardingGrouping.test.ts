import { describe, it, expect } from "vitest";
import type { LoadedRecord } from "../types/record";
import type { SpreadsheetRowData } from "../components/SpreadsheetGrid/gridColumnBuilder";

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

describe("buildGroupedRows", () => {
	it("groups tasks under their parent accounts in order", () => {
		const accounts: LoadedRecord[] = [
			{
				key: { objectApiName: "Account", recordId: "acct1" },
				fields: { Name: { value: "Account 1", displayValue: "Account 1" } },
			},
			{
				key: { objectApiName: "Account", recordId: "acct2" },
				fields: { Name: { value: "Account 2", displayValue: "Account 2" } },
			},
		];

		const tasks: LoadedRecord[] = [
			{
				key: { objectApiName: "Task", recordId: "task1" },
				fields: {
					WhatId: { value: "acct1", displayValue: "acct1" },
					Subject: { value: "Task 1", displayValue: "Task 1" },
				},
			},
			{
				key: { objectApiName: "Task", recordId: "task2" },
				fields: {
					WhatId: { value: "acct1", displayValue: "acct1" },
					Subject: { value: "Task 2", displayValue: "Task 2" },
				},
			},
			{
				key: { objectApiName: "Task", recordId: "task3" },
				fields: {
					WhatId: { value: "acct2", displayValue: "acct2" },
					Subject: { value: "Task 3", displayValue: "Task 3" },
				},
			},
		];

		const rows = buildGroupedRows(accounts, tasks);

		expect(rows).toHaveLength(5); // 2 accounts + 3 tasks
		expect(rows[0]).toEqual({ objectApiName: "Account", recordId: "acct1" });
		expect(rows[1]).toEqual({ objectApiName: "Task", recordId: "task1" });
		expect(rows[2]).toEqual({ objectApiName: "Task", recordId: "task2" });
		expect(rows[3]).toEqual({ objectApiName: "Account", recordId: "acct2" });
		expect(rows[4]).toEqual({ objectApiName: "Task", recordId: "task3" });
	});

	it("includes accounts with no tasks", () => {
		const accounts: LoadedRecord[] = [
			{
				key: { objectApiName: "Account", recordId: "acct1" },
				fields: { Name: { value: "Account 1", displayValue: "Account 1" } },
			},
			{
				key: { objectApiName: "Account", recordId: "acct2" },
				fields: { Name: { value: "Account 2", displayValue: "Account 2" } },
			},
		];

		const tasks: LoadedRecord[] = [
			{
				key: { objectApiName: "Task", recordId: "task1" },
				fields: {
					WhatId: { value: "acct1", displayValue: "acct1" },
					Subject: { value: "Task 1", displayValue: "Task 1" },
				},
			},
		];

		const rows = buildGroupedRows(accounts, tasks);

		expect(rows).toHaveLength(3); // 2 accounts + 1 task
		expect(rows[0]).toEqual({ objectApiName: "Account", recordId: "acct1" });
		expect(rows[1]).toEqual({ objectApiName: "Task", recordId: "task1" });
		expect(rows[2]).toEqual({ objectApiName: "Account", recordId: "acct2" });
	});

	it("includes orphaned tasks (no matching account)", () => {
		const accounts: LoadedRecord[] = [
			{
				key: { objectApiName: "Account", recordId: "acct1" },
				fields: { Name: { value: "Account 1", displayValue: "Account 1" } },
			},
		];

		const tasks: LoadedRecord[] = [
			{
				key: { objectApiName: "Task", recordId: "task1" },
				fields: {
					WhatId: { value: "acct1", displayValue: "acct1" },
					Subject: { value: "Task 1", displayValue: "Task 1" },
				},
			},
			{
				key: { objectApiName: "Task", recordId: "task2" },
				fields: {
					WhatId: { value: "unknown_acct", displayValue: "unknown_acct" },
					Subject: { value: "Orphaned Task", displayValue: "Orphaned Task" },
				},
			},
		];

		const rows = buildGroupedRows(accounts, tasks);

		expect(rows).toHaveLength(3); // 1 account + 2 tasks (including orphaned)
		expect(rows[0]).toEqual({ objectApiName: "Account", recordId: "acct1" });
		expect(rows[1]).toEqual({ objectApiName: "Task", recordId: "task1" });
		expect(rows[2]).toEqual({ objectApiName: "Task", recordId: "task2" });
	});
});
