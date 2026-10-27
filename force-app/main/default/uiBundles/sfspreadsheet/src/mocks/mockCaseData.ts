import type { FieldMetadata, LoadedRecord } from "../types/record";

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

export const CASE_STATUSES = ["New", "Working", "Waiting on Customer", "Reply Received", "Escalated", "Closed"];
export const CASE_PRIORITIES = ["Critical", "High", "Medium", "Low"];
export const CASE_ORIGINS = ["Phone", "Email", "Chat", "Website"];
const CASE_SUBJECTS = ["Unable to log in", "Billing discrepancy", "Feature request", "Product defect report", "Account access issue", "Integration not syncing", "Performance degradation", "Data export request"];

/** Users and Queues a Case can be owned by — the OwnerId union (`User | Group`) this use case reassigns across. */
export const CASE_ASSIGNEES: { id: string; name: string; kind: "User" | "Group"; isQueue: boolean }[] = [
	{ id: "005MOCK000000011AAA", name: "Dana Whitfield", kind: "User", isQueue: false },
	{ id: "005MOCK000000012AAA", name: "Chris Nakamura", kind: "User", isQueue: false },
	{ id: "005MOCK000000013AAA", name: "Riley Thompson", kind: "User", isQueue: false },
	{ id: "005MOCK000000014AAA", name: "Avery Patel", kind: "User", isQueue: false },
	{ id: "00GMOCK000000001AAA", name: "Tier 1 Support Queue", kind: "Group", isQueue: true },
	{ id: "00GMOCK000000002AAA", name: "Tier 2 Support Queue", kind: "Group", isQueue: true },
	{ id: "00GMOCK000000003AAA", name: "Billing Queue", kind: "Group", isQueue: true },
];

export interface MockCase {
	id: string;
	caseNumber: string;
	subject: string;
	accountId: string;
	accountName: string;
	status: string;
	priority: string;
	origin: string;
	ownerId: string;
	ownerName: string;
	lastModifiedDate: string;
}

/** Generates Cases correlated to a caller-supplied list of Account `{id, name}` records, same correlation rule as generateMockTasks. */
export function generateMockCases(count: number, accounts: { id: string; name: string }[], seed = 91, now: number = Date.now()): MockCase[] {
	const rand = mulberry32(seed);
	const cases: MockCase[] = [];
	for (let i = 1; i <= count; i++) {
		const account = pick(rand, accounts);
		const assignee = pick(rand, CASE_ASSIGNEES);
		cases.push({
			id: mockId("500MOCK", i),
			caseNumber: pad(i, 8),
			subject: pick(rand, CASE_SUBJECTS),
			accountId: account.id,
			accountName: account.name,
			status: pick(rand, CASE_STATUSES),
			priority: pick(rand, CASE_PRIORITIES),
			origin: pick(rand, CASE_ORIGINS),
			ownerId: assignee.id,
			ownerName: assignee.name,
			lastModifiedDate: new Date(now - Math.floor(rand() * 20) * 86_400_000).toISOString(),
		});
	}
	return cases;
}

export function caseToLoadedRecord(caseRecord: MockCase): LoadedRecord {
	return {
		key: { objectApiName: "Case", recordId: caseRecord.id },
		lastModifiedDate: caseRecord.lastModifiedDate,
		fields: {
			CaseNumber: { value: caseRecord.caseNumber, displayValue: caseRecord.caseNumber },
			Subject: { value: caseRecord.subject, displayValue: caseRecord.subject },
			"Account.Name": { value: caseRecord.accountName, displayValue: caseRecord.accountName },
			Status: { value: caseRecord.status, displayValue: caseRecord.status },
			Priority: { value: caseRecord.priority, displayValue: caseRecord.priority },
			Origin: { value: caseRecord.origin, displayValue: caseRecord.origin },
			OwnerId: { value: caseRecord.ownerId, displayValue: caseRecord.ownerName },
			LastModifiedDate: { value: caseRecord.lastModifiedDate, displayValue: caseRecord.lastModifiedDate },
		},
	};
}

export const CASE_FIELD_METADATA: FieldMetadata[] = [
	{ objectApiName: "Case", fieldApiName: "CaseNumber", label: "Case Number", dataType: "string", updateable: false, calculated: true, required: false },
	{ objectApiName: "Case", fieldApiName: "Subject", label: "Subject", dataType: "string", updateable: true, calculated: false, required: false },
	{ objectApiName: "Case", fieldApiName: "Account.Name", label: "Account Name", dataType: "string", updateable: false, calculated: false, required: false },
	{ objectApiName: "Case", fieldApiName: "Status", label: "Status", dataType: "picklist", updateable: true, calculated: false, required: true, picklistValues: CASE_STATUSES.map((value) => ({ value, label: value, active: true, defaultValue: false })) },
	{ objectApiName: "Case", fieldApiName: "Priority", label: "Priority", dataType: "picklist", updateable: true, calculated: false, required: true, picklistValues: CASE_PRIORITIES.map((value) => ({ value, label: value, active: true, defaultValue: false })) },
	{ objectApiName: "Case", fieldApiName: "Origin", label: "Origin", dataType: "picklist", updateable: true, calculated: false, required: false, picklistValues: CASE_ORIGINS.map((value) => ({ value, label: value, active: true, defaultValue: false })) },
	{ objectApiName: "Case", fieldApiName: "OwnerId", label: "Owner", dataType: "reference", updateable: true, calculated: false, required: true, referenceToObject: "User" },
	{ objectApiName: "Case", fieldApiName: "LastModifiedDate", label: "Last Modified", dataType: "datetime", updateable: false, calculated: true, required: false },
];
