import type { FieldMetadata } from "../types/record";
import type { LoadedRecord } from "../types/record";

/**
 * Deterministic pseudo-random generator (mulberry32), copied from
 * mockDataGenerator.ts rather than imported, matching that file's own
 * established convention of not sharing the PRNG across mock-data files.
 */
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

const LEAD_STATUSES = ["Approved", "Converted", "Draft", "New", "Pending", "Qualified", "Rejected", "Submitted", "Unqualified", "Working"];
const LEAD_RATINGS = ["Hot", "Warm", "Cool"];
const LEAD_SOURCES = ["Cold Call", "Community", "Data.com", "Inbound Call", "Marketing Event", "Partner", "Referral", "Salesforce IoT", "Social Media", "Website"];
const COMPANIES = [
	"Acme Corp",
	"Global Industries",
	"TechStart Inc",
	"Enterprise Solutions",
	"Innovation Labs",
	"NextGen Systems",
	"Digital Dynamics",
	"Strategic Partners",
];
const FIRST_NAMES = ["Alice", "Bob", "Carol", "David", "Emma", "Frank", "Grace", "Henry", "Iris", "Jack"];
const LAST_NAMES = ["Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller", "Davis", "Rodriguez", "Martinez"];
const EMAILS = ["email1@example.com", "email2@example.com", "email3@example.com", "contact@example.com", null];
const PHONES = ["555-0101", "555-0102", "555-0103", "555-0104", null];
const OWNERS = [
	{ id: "005MOCK000000001AAA", name: "Sales Owner 1" },
	{ id: "005MOCK000000002AAA", name: "Sales Owner 2" },
	{ id: "005MOCK000000003AAA", name: "Sales Owner 3" },
	{ id: "005MOCK000000004AAA", name: "Sales Owner 4" },
];

export interface MockLead {
	id: string;
	firstName: string;
	lastName: string;
	company: string;
	email: string | null;
	phone: string | null;
	status: string;
	rating: string | null;
	leadSource: string;
	ownerId: string;
	ownerName: string;
	lastModifiedDate: string;
}

/**
 * Generates mock Lead records with deterministic pseudo-random data.
 */
export function generateMockLeads(count: number, seed = 42, now: number = Date.now()): MockLead[] {
	const rand = mulberry32(seed);
	const leads: MockLead[] = [];

	for (let i = 1; i <= count; i++) {
		const owner = pick(rand, OWNERS);
		leads.push({
			id: mockId("00QMOCK", i),
			firstName: pick(rand, FIRST_NAMES),
			lastName: pick(rand, LAST_NAMES),
			company: pick(rand, COMPANIES),
			email: pick(rand, EMAILS),
			phone: pick(rand, PHONES),
			status: pick(rand, LEAD_STATUSES),
			rating: rand() > 0.3 ? pick(rand, LEAD_RATINGS) : null,
			leadSource: pick(rand, LEAD_SOURCES),
			ownerId: owner.id,
			ownerName: owner.name,
			lastModifiedDate: new Date(now - Math.floor(rand() * 30) * 86_400_000).toISOString(),
		});
	}

	return leads;
}

export function leadToLoadedRecord(lead: MockLead): LoadedRecord {
	return {
		key: { objectApiName: "Lead", recordId: lead.id },
		lastModifiedDate: lead.lastModifiedDate,
		fields: {
			FirstName: { value: lead.firstName, displayValue: lead.firstName },
			LastName: { value: lead.lastName, displayValue: lead.lastName },
			Company: { value: lead.company, displayValue: lead.company },
			Email: { value: lead.email, displayValue: lead.email },
			Phone: { value: lead.phone, displayValue: lead.phone },
			Status: { value: lead.status, displayValue: lead.status },
			Rating: { value: lead.rating, displayValue: lead.rating },
			LeadSource: { value: lead.leadSource, displayValue: lead.leadSource },
			OwnerId: { value: lead.ownerId, displayValue: lead.ownerId },
			LastModifiedDate: { value: lead.lastModifiedDate, displayValue: lead.lastModifiedDate },
		},
	};
}

export const LEAD_FIELD_METADATA: FieldMetadata[] = [
	{ objectApiName: "Lead", fieldApiName: "FirstName", label: "First Name", dataType: "string", updateable: true, calculated: false, required: false },
	{ objectApiName: "Lead", fieldApiName: "LastName", label: "Last Name", dataType: "string", updateable: true, calculated: false, required: true },
	{ objectApiName: "Lead", fieldApiName: "Company", label: "Company", dataType: "string", updateable: true, calculated: false, required: true },
	{ objectApiName: "Lead", fieldApiName: "Email", label: "Email", dataType: "string", updateable: true, calculated: false, required: false },
	{ objectApiName: "Lead", fieldApiName: "Phone", label: "Phone", dataType: "string", updateable: true, calculated: false, required: false },
	{
		objectApiName: "Lead",
		fieldApiName: "Status",
		label: "Status",
		dataType: "picklist",
		updateable: true,
		calculated: false,
		required: true,
		picklistValues: LEAD_STATUSES.map((value) => ({ value, label: value, active: true, defaultValue: false })),
	},
	{
		objectApiName: "Lead",
		fieldApiName: "Rating",
		label: "Rating",
		dataType: "picklist",
		updateable: true,
		calculated: false,
		required: false,
		picklistValues: LEAD_RATINGS.map((value) => ({ value, label: value, active: true, defaultValue: false })),
	},
	{
		objectApiName: "Lead",
		fieldApiName: "LeadSource",
		label: "Lead Source",
		dataType: "picklist",
		updateable: true,
		calculated: false,
		required: false,
		picklistValues: LEAD_SOURCES.map((value) => ({ value, label: value, active: true, defaultValue: false })),
	},
	{ objectApiName: "Lead", fieldApiName: "OwnerId", label: "Owner ID", dataType: "string", updateable: true, calculated: false, required: true },
	{ objectApiName: "Lead", fieldApiName: "LastModifiedDate", label: "Last Modified", dataType: "datetime", updateable: false, calculated: true, required: false },
];
