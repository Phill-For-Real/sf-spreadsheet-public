import type { FieldMetadata } from "../types/record";

/**
 * Hand-authored field metadata for mock mode, shaped to match what the real
 * Salesforce UI API object-info endpoint would return (updateable,
 * calculated, required, length, picklistValues). Mirrors the actual
 * standard-field editability rules on Opportunity/Account in a stock org:
 * system fields (Id, LastModifiedDate, OwnerId's display name) are read-only,
 * formula/rollup fields don't exist here since we stick to plain standard
 * fields, and Probability is a real editable number field (not auto-derived
 * from Stage in standard Salesforce, so no special cross-field rule is
 * invented — it is validated as a 0-100 percent like any other).
 */

const OPPORTUNITY_STAGES = [
	{ value: "Prospecting", label: "Prospecting", active: true, defaultValue: true },
	{ value: "Qualification", label: "Qualification", active: true, defaultValue: false },
	{ value: "Needs Analysis", label: "Needs Analysis", active: true, defaultValue: false },
	{ value: "Value Proposition", label: "Value Proposition", active: true, defaultValue: false },
	{ value: "Id. Decision Makers", label: "Id. Decision Makers", active: true, defaultValue: false },
	{ value: "Perception Analysis", label: "Perception Analysis", active: true, defaultValue: false },
	{ value: "Proposal/Price Quote", label: "Proposal/Price Quote", active: true, defaultValue: false },
	{ value: "Negotiation/Review", label: "Negotiation/Review", active: true, defaultValue: false },
	{ value: "Closed Won", label: "Closed Won", active: true, defaultValue: false },
	{ value: "Closed Lost", label: "Closed Lost", active: true, defaultValue: false },
];

const ACCOUNT_INDUSTRIES = [
	"Technology",
	"Banking",
	"Insurance",
	"Healthcare",
	"Retail",
	"Manufacturing",
	"Energy",
	"Telecommunications",
].map((value) => ({ value, label: value, active: true, defaultValue: false }));

const ACCOUNT_TYPES = [
	"Prospect",
	"Customer - Direct",
	"Customer - Channel",
	"Channel Partner / Reseller",
	"Other",
].map((value) => ({ value, label: value, active: true, defaultValue: false }));

export const OPPORTUNITY_FIELD_METADATA: FieldMetadata[] = [
	{
		objectApiName: "Opportunity",
		fieldApiName: "Name",
		label: "Opportunity Name",
		dataType: "string",
		updateable: true,
		calculated: false,
		required: true,
		length: 120,
	},
	{
		objectApiName: "Opportunity",
		fieldApiName: "Account.Name",
		label: "Account Name",
		dataType: "string",
		updateable: false,
		calculated: false,
		required: false,
		relationshipName: "Account",
		referenceToObject: "Account",
	},
	{
		objectApiName: "Opportunity",
		fieldApiName: "StageName",
		label: "Stage",
		dataType: "picklist",
		updateable: true,
		calculated: false,
		required: true,
		picklistValues: OPPORTUNITY_STAGES,
	},
	{
		objectApiName: "Opportunity",
		fieldApiName: "Amount",
		label: "Amount",
		dataType: "currency",
		updateable: true,
		calculated: false,
		required: false,
	},
	{
		objectApiName: "Opportunity",
		fieldApiName: "CloseDate",
		label: "Close Date",
		dataType: "date",
		updateable: true,
		calculated: false,
		required: true,
	},
	{
		objectApiName: "Opportunity",
		fieldApiName: "Probability",
		label: "Probability",
		dataType: "percent",
		updateable: true,
		calculated: false,
		required: false,
	},
	{
		objectApiName: "Opportunity",
		fieldApiName: "NextStep",
		label: "Next Step",
		dataType: "string",
		updateable: true,
		calculated: false,
		required: false,
		length: 255,
	},
	{
		objectApiName: "Opportunity",
		fieldApiName: "Owner.Name",
		label: "Opportunity Owner",
		dataType: "string",
		updateable: false,
		calculated: false,
		required: false,
		relationshipName: "Owner",
		referenceToObject: "User",
	},
	{
		objectApiName: "Opportunity",
		fieldApiName: "LastModifiedDate",
		label: "Last Modified Date",
		dataType: "datetime",
		updateable: false,
		calculated: false,
		required: false,
	},
];

export const ACCOUNT_FIELD_METADATA: FieldMetadata[] = [
	{
		objectApiName: "Account",
		fieldApiName: "Name",
		label: "Account Name",
		dataType: "string",
		updateable: true,
		calculated: false,
		required: true,
		length: 255,
	},
	{
		objectApiName: "Account",
		fieldApiName: "Industry",
		label: "Industry",
		dataType: "picklist",
		updateable: true,
		calculated: false,
		required: false,
		picklistValues: ACCOUNT_INDUSTRIES,
	},
	{
		objectApiName: "Account",
		fieldApiName: "Type",
		label: "Type",
		dataType: "picklist",
		updateable: true,
		calculated: false,
		required: false,
		picklistValues: ACCOUNT_TYPES,
	},
	{
		objectApiName: "Account",
		fieldApiName: "Phone",
		label: "Phone",
		dataType: "string",
		updateable: true,
		calculated: false,
		required: false,
		length: 40,
	},
	{
		objectApiName: "Account",
		fieldApiName: "Website",
		label: "Website",
		dataType: "string",
		updateable: true,
		calculated: false,
		required: false,
		length: 255,
	},
	{
		objectApiName: "Account",
		fieldApiName: "Owner.Name",
		label: "Owner",
		dataType: "string",
		updateable: false,
		calculated: false,
		required: false,
		relationshipName: "Owner",
		referenceToObject: "User",
	},
	{
		objectApiName: "Account",
		fieldApiName: "LastModifiedDate",
		label: "Last Modified Date",
		dataType: "datetime",
		updateable: false,
		calculated: false,
		required: false,
	},
];
