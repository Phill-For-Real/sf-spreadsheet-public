import type { SubjectRef } from "../../types/financialSpread";

/**
 * The one place in the app that knows Financial_Spread__c has a concrete
 * Account__c/Contact__c lookup pair rather than a generic "subject" field —
 * Salesforce has no verified, general-purpose "Lookup to any object"
 * mechanism for custom objects, so this adapter is the deliberate seam
 * where that limitation is contained. Every other layer (repository,
 * save coordinator, UI) speaks only in terms of `SubjectRef`.
 *
 * Adding a third subject type later means: add a new Lookup field on
 * Financial_Spread__c, add a case here, add Spread_Subject_Mapping__mdt
 * rows for it — nothing else in the app changes.
 */

const SUBJECT_FIELD_BY_OBJECT: Record<string, string> = {
	Account: "Account__c",
	Contact: "Contact__c",
	Location: "Location__c",
};

export function subjectFieldFor(objectApiName: string): string {
	const field = SUBJECT_FIELD_BY_OBJECT[objectApiName];
	if (!field) {
		throw new Error(`No subject lookup field configured for object "${objectApiName}". Supported: ${Object.keys(SUBJECT_FIELD_BY_OBJECT).join(", ")}.`);
	}
	return field;
}

export function isKnownSubjectObject(objectApiName: string): boolean {
	return objectApiName in SUBJECT_FIELD_BY_OBJECT;
}

/**
 * Resolves a loaded Financial_Spread__c GraphQL node back into a SubjectRef,
 * by checking whichever subject lookup field is actually populated. Exactly
 * one of Account__c/Contact__c is non-null on any valid spread record — see
 * the Exactly_One_Subject validation rule — so the first populated field
 * wins.
 */
export function subjectFromSpreadFields(fields: {
	Account__c?: { value?: string | null } | null;
	Contact__c?: { value?: string | null } | null;
	Location__c?: { value?: string | null } | null;
}): SubjectRef {
	const accountId = fields.Account__c?.value;
	if (accountId) return { objectApiName: "Account", recordId: accountId };

	const contactId = fields.Contact__c?.value;
	if (contactId) return { objectApiName: "Contact", recordId: contactId };

	const locationId = fields.Location__c?.value;
	if (locationId) return { objectApiName: "Location", recordId: locationId };

	throw new Error("Financial_Spread__c record has neither Account__c, Contact__c, nor Location__c populated — this should be impossible under the subject validation rule.");
}
