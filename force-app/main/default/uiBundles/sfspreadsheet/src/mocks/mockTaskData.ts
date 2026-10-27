import type { FieldMetadata, LoadedRecord } from "../types/record";
import { ACCOUNT_OWNERS } from "./mockAccountRecordData";

function mulberry32(seed: number): () => number {
	let a = seed;
	return function () {
		a |= 0;
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function pad(num: number, size: number): string {
	return String(num).padStart(size, "0");
}

function mockId(prefix: string, index: number): string {
	return `${prefix}${pad(index, 12)}AAA`;
}

function pick<T>(rand: () => number, arr: T[]): T {
	return arr[Math.floor(rand() * arr.length)];
}

export const TASK_SUBJECTS = ["Call", "Send Letter", "Send Quote", "Other"];
export const TASK_STATUSES = ["Not Started", "In Progress", "Completed", "On Hold"];
export const TASK_PRIORITIES = ["High", "Normal"];
const TASK_DESCRIPTIONS = ["Follow up on onboarding checklist", "Confirm next steps with stakeholder", "Review open items before close", "Schedule kickoff call", "Collect missing documentation"];

export interface MockTask {
	id: string;
	subject: string;
	whatId: string;
	whatName: string;
	status: string;
	priority: string;
	activityDate: string;
	ownerId: string;
	ownerName: string;
	description: string;
	lastModifiedDate: string;
}

/**
 * Generates Tasks correlated to a caller-supplied list of parent
 * `{id, name}` records (Account or Opportunity) — mirrors
 * mockFinancialData.ts's `generateMockContacts(accounts, seed)` pattern:
 * every Task's `WhatId` is always a real ID from the parent list passed in,
 * never an invented disconnected one.
 */
export function generateMockTasks(count: number, parents: { id: string; name: string }[], seed = 71, now: number = Date.now()): MockTask[] {
	const rand = mulberry32(seed);
	const tasks: MockTask[] = [];
	for (let i = 1; i <= count; i++) {
		const parent = pick(rand, parents);
		const status = pick(rand, TASK_STATUSES);
		const owner = pick(rand, ACCOUNT_OWNERS);
		const daysOffset = Math.floor(rand() * 60) - 20;
		tasks.push({
			id: mockId("00TMOCK", i),
			subject: pick(rand, TASK_SUBJECTS),
			whatId: parent.id,
			whatName: parent.name,
			status,
			priority: pick(rand, TASK_PRIORITIES),
			activityDate: new Date(now + daysOffset * 86_400_000).toISOString().slice(0, 10),
			ownerId: owner.id,
			ownerName: owner.name,
			description: pick(rand, TASK_DESCRIPTIONS),
			lastModifiedDate: new Date(now - Math.floor(rand() * 20) * 86_400_000).toISOString(),
		});
	}
	return tasks;
}

export function taskToLoadedRecord(task: MockTask): LoadedRecord {
	return {
		key: { objectApiName: "Task", recordId: task.id },
		lastModifiedDate: task.lastModifiedDate,
		fields: {
			Subject: { value: task.subject, displayValue: task.subject },
			WhatId: { value: task.whatId, displayValue: task.whatId },
			"What.Name": { value: task.whatName, displayValue: task.whatName },
			Status: { value: task.status, displayValue: task.status },
			Priority: { value: task.priority, displayValue: task.priority },
			ActivityDate: { value: task.activityDate, displayValue: task.activityDate },
			OwnerId: { value: task.ownerId, displayValue: task.ownerName },
			"Owner.Name": { value: task.ownerName, displayValue: task.ownerName },
			Description: { value: task.description, displayValue: task.description },
			LastModifiedDate: { value: task.lastModifiedDate, displayValue: task.lastModifiedDate },
		},
	};
}

export const TASK_FIELD_METADATA: FieldMetadata[] = [
	{ objectApiName: "Task", fieldApiName: "Subject", label: "Subject", dataType: "picklist", updateable: true, calculated: false, required: true, picklistValues: TASK_SUBJECTS.map((value) => ({ value, label: value, active: true, defaultValue: false })) },
	{ objectApiName: "Task", fieldApiName: "What.Name", label: "Related To", dataType: "string", updateable: false, calculated: false, required: false },
	{ objectApiName: "Task", fieldApiName: "Status", label: "Status", dataType: "picklist", updateable: true, calculated: false, required: true, picklistValues: TASK_STATUSES.map((value) => ({ value, label: value, active: true, defaultValue: false })) },
	{ objectApiName: "Task", fieldApiName: "Priority", label: "Priority", dataType: "picklist", updateable: true, calculated: false, required: true, picklistValues: TASK_PRIORITIES.map((value) => ({ value, label: value, active: true, defaultValue: false })) },
	{ objectApiName: "Task", fieldApiName: "ActivityDate", label: "Due Date", dataType: "date", updateable: true, calculated: false, required: false },
	{ objectApiName: "Task", fieldApiName: "OwnerId", label: "Assigned To", dataType: "reference", updateable: true, calculated: false, required: true, referenceToObject: "User" },
	{ objectApiName: "Task", fieldApiName: "Owner.Name", label: "Owner Name", dataType: "string", updateable: false, calculated: false, required: false },
	{ objectApiName: "Task", fieldApiName: "Description", label: "Description", dataType: "textarea", updateable: true, calculated: false, required: false },
	{ objectApiName: "Task", fieldApiName: "LastModifiedDate", label: "Last Modified", dataType: "datetime", updateable: false, calculated: true, required: false },
];
