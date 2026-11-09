/**
 * Types for the financial spreading domain: Income Statement / Balance
 * Sheet / Personal Financial Statement grids where rows are line items
 * drawn from a reusable Financial_Line_Item__mdt template and columns are
 * periods (Financial_Period__c). This is the transpose of the flat
 * object-grid domain in types/record.ts and types/query.ts — kept as its
 * own parallel type system rather than forced into RecordRepository,
 * because the persistence shape genuinely differs (a save here creates/
 * updates many small child records, not one record's field map).
 */

/**
 * Identifies the entity actually being underwritten — the Account (business)
 * or Contact (guarantor) that a spread's financials belong to. Deliberately
 * shaped like RecordKey in types/record.ts for pattern consistency, but not
 * reused directly since this is a distinct domain.
 *
 * Today only "Account" and "Contact" are valid objectApiName values (see
 * data/financialSpread/subjectFieldResolver.ts), but nothing in this type —
 * or anything that consumes it — assumes that. Adding a third subject type
 * means adding one lookup field on Financial_Spread__c, one
 * Spread_Subject_Mapping__mdt row, and one case in the resolver; this type
 * itself never changes.
 */
export interface SubjectRef {
	objectApiName: string;
	recordId: string;
}

/**
 * Display details for a subject entity (Account, Contact, or Location).
 * Used to show identifying information in the spread workbench UI.
 */
export interface SubjectDetails {
	objectApiName: string;
	recordId: string;
	displayName: string;
	/** Primary descriptive fields, object-specific (e.g., Industry for Account, Email for Contact). */
	fields: Record<string, string | null>;
}

/**
 * Display details for a linked Asset (inventory, equipment, etc.).
 * Used to show identifying information in the ABL NOLV Waterfall workbench UI.
 */
export interface LinkedAsset {
	assetId: string;
	name: string;
	description: string | null;
	/** Additional context fields for display (e.g., SerialNumber, Model, AssetStatus). */
	fields: Record<string, string | null>;
}

/**
 * Which generic "shape" a `Financial_Detail_Item__c` row uses — drives which
 * of `detail1`/`detail2`/`detail3` the UI labels/renders and which summary
 * line item it's meant to aggregate into. See `Financial_Detail_Item__c`'s
 * `Detail_Type__c` field description for the full rationale (one generic
 * object serving two different itemized-detail use cases, rather than two
 * bespoke objects).
 */
export type DetailType = "Rent_Roll_Tenant" | "HNW_Holding";

/**
 * One itemized detail row under a period — a Rent Roll tenant (Detail_Type__c
 * = "Rent_Roll_Tenant", summing into CRE_NOI_Statement's REV_GPR) or an HNW
 * holding (Detail_Type__c = "HNW_Holding", summing into
 * PersonalFinancialStatement's PFS_REAL_ESTATE or PFS_INVESTMENTS, picked via
 * `targetLineItemCode`). `detail1`/`detail2`/`detail3` are generic secondary
 * fields whose meaning depends on `detailType` — see DetailItemList.tsx for
 * the label mapping.
 */
/** Occupied/Vacant/Unavailable — NF-101 (A10, FS-10/FS-22). See `Occupancy_Status__c`'s field description. Null for HNW_Holding/SponsorCashFlow rows. */
export type OccupancyStatus = "Occupied" | "Vacant" | "Unavailable";

/** SqFt/SqM — NF-100 (A10, FS-10/FS-22). See `Area_Unit__c`'s field description. */
export type AreaUnit = "SqFt" | "SqM";

/** Monthly/Quarterly/Annual — NF-106 (A10, FS-10/FS-22). See `Rent_Frequency__c`'s field description. */
export type RentFrequency = "Monthly" | "Quarterly" | "Annual";

export interface FinancialDetailItem {
	detailItemId: string;
	periodId: string;
	detailType: DetailType;
	targetLineItemCode: string;
	itemName: string;
	amount: number;
	detail1: string | null;
	detail2: string | null;
	detail3: string | null;
	/**
	 * NF-098 through NF-107 (A10, FS-10/FS-22) — typed rent-roll fields
	 * replacing the ad-hoc Detail_1/2/3__c free-text encoding. All optional/
	 * undefined for HNW_Holding/SponsorCashFlow rows and for existing
	 * Rent_Roll_Tenant rows predating this field set; see
	 * cre-noi-contract.md section 2. Optional (not `| null`-required) so
	 * every pre-existing FinancialDetailItem literal in mocks/tests/mappers
	 * remains valid without modification — this is a strictly additive
	 * schema extension, consistent with every other agent's "no existing
	 * shape breaks" discipline this round. `unitIdentifier`/`leaseEnd` are
	 * NOT a rename of detail1/detail2/detail3 — both the old free-text
	 * fields and these new typed ones are populated on new
	 * Rent_Roll_Tenant rows during the transition (see each field's own
	 * .field-meta.xml description).
	 */
	unitIdentifier?: string | null;
	lettableArea?: number | null;
	areaUnit?: AreaUnit | null;
	occupancyStatus?: OccupancyStatus | null;
	leaseStart?: string | null;
	leaseEnd?: string | null;
	marketRent?: number | null;
	rentFrequency?: RentFrequency | null;
	freeRentStart?: string | null;
	freeRentEnd?: string | null;
}

/** The fields needed to create a new FinancialDetailItem, without record identity — the shape `createDetailItem` accepts. */
export interface NewDetailItemInput {
	detailType: DetailType;
	targetLineItemCode: string;
	itemName: string;
	amount: number;
	detail1?: string | null;
	detail2?: string | null;
	detail3?: string | null;
	unitIdentifier?: string | null;
	lettableArea?: number | null;
	areaUnit?: AreaUnit | null;
	occupancyStatus?: OccupancyStatus | null;
	leaseStart?: string | null;
	leaseEnd?: string | null;
	marketRent?: number | null;
	rentFrequency?: RentFrequency | null;
	freeRentStart?: string | null;
	freeRentEnd?: string | null;
}

/**
 * The fields that can change on an already-existing FinancialDetailItem —
 * the shape `updateDetailItem` accepts. Deliberately excludes `detailType`
 * and `targetLineItemCode`: both are set once at creation (which summary
 * row a detail item feeds) and are never edited by this app's UI.
 */
export interface UpdateDetailItemInput {
	itemName?: string;
	amount?: number;
	detail1?: string | null;
	detail2?: string | null;
	detail3?: string | null;
	unitIdentifier?: string | null;
	lettableArea?: number | null;
	areaUnit?: AreaUnit | null;
	occupancyStatus?: OccupancyStatus | null;
	leaseStart?: string | null;
	leaseEnd?: string | null;
	marketRent?: number | null;
	rentFrequency?: RentFrequency | null;
	freeRentStart?: string | null;
	freeRentEnd?: string | null;
}

export type SpreadStatus = "Draft" | "In Review" | "Finalized";

export interface SpreadSummary {
	spreadId: string;
	subject: SubjectRef;
	relatedOpportunityId?: string;
	statementCategory: string;
	status: SpreadStatus;
	label: string;
	/** Set when this spread rolls up into another spread (Parent_Spread__c) — this spread is a "child" contributing to a consolidation. */
	parentSpreadId?: string;
	/** True once SpreadConsolidationService has aggregated at least one set of child spreads onto this spread. A consolidated spread's grid is strictly read-only — see FinancialStatementWorkbench.tsx — because its values are a computed roll-up, not something a user should hand-edit (an edit would just be silently overwritten by the next "Generate Consolidation" run). */
	isConsolidated: boolean;
}

export type PeriodType = "Historical" | "Interim" | "Projected";

export type Scenario = "Base" | "Downside" | "Stress" | "Upside";

export interface Period {
	periodId: string;
	spreadId: string;
	label: string;
	endDate: string;
	periodType: PeriodType;
	sequence: number;
	scenario: Scenario;
}

/** One cell: a line item's value for one period. `lineValueId` is undefined when the value hasn't been saved yet (pure draft, no backing record). */
export interface LineValue {
	lineValueId?: string;
	periodId: string;
	lineItemCode: string;
	value: number | null;
}

export type RowType = "LineItem" | "SectionHeader" | "Subtotal" | "Total";

/** One row of a statement template, sourced from Financial_Line_Item__mdt. */
export interface LineItemTemplateRow {
	statementType: string;
	code: string;
	label: string;
	sortOrder: number;
	indentLevel: number;
	rowType: RowType;
	isCalculated: boolean;
	isEditable: boolean;
	formula: string | null;
	/**
	 * True for a row whose value is the sum of matching `Financial_Detail_Item__c`
	 * child records (filtered by `Target_Line_Item_Code__c`) for the period,
	 * rather than entered directly or derived from `formula` — see
	 * `evaluateRowForPeriod`'s detail-aggregation branch in
	 * financialGridColumnBuilder.tsx. Implies `isCalculated: true`. Defaults to
	 * `false` (every row kind that existed before this field was added).
	 */
	isDetailAggregated?: boolean;
}

export interface NewSpreadInput {
	label: string;
	statementCategory: string;
	relatedOpportunityId?: string;
}

export interface NewPeriodInput {
	label: string;
	endDate: string;
	periodType: PeriodType;
	sequence: number;
	scenario?: Scenario;
}

/** One pending edit to a single cell, keyed by period + line item code (the financial-grid equivalent of RecordChange). */
export interface LineValueChange {
	periodId: string;
	lineItemCode: string;
	/** The existing Financial_Line_Value__c ID, if one already exists for this (period, code) pair — determines Create vs. Update. */
	existingLineValueId?: string;
	newValue: number | null;
}

export interface LineValueSaveFailure {
	periodId: string;
	lineItemCode: string;
	message: string;
}

export interface LineValueSaveResult {
	successes: { periodId: string; lineItemCode: string; lineValueId: string }[];
	failures: LineValueSaveFailure[];
}

export interface ConsolidationResult {
	success: boolean;
	periodsWritten: number;
	lineValuesWritten: number;
	message: string;
}

/**
 * Global growth-rate assumptions for one spread's "Projected" periods,
 * backed by `Financial_Assumption__c` (master-detail to
 * `Financial_Spread__c` — see force-app/main/default/objects/
 * Financial_Assumption__c for the field-level justification). One record
 * per spread, not per period: the three drivers apply uniformly to every
 * Projected period on the spread, per the feature spec's "global growth-
 * rate assumptions" framing — see editing/projectionEngine.ts for how they
 * drive the actual per-period calculation.
 *
 * Each driver is `number | null` (a whole/fractional percent, e.g. `5` for
 * 5%, matching the field's Percent type) rather than a fraction, so the UI
 * and the stored value agree on units without a conversion step. `null`
 * means "not set yet" — a Projected period's driven line item then has no
 * computed value (renders blank) rather than silently assuming 0% growth.
 */
export interface FinancialAssumptions {
	/** The backing Financial_Assumption__c ID, or undefined if this spread has no assumptions record yet (nothing entered). */
	assumptionId?: string;
	spreadId: string;
	revenueGrowthPercent: number | null;
	cogsPercentOfRevenue: number | null;
	opexGrowthPercent: number | null;
}

/** The three driver values alone, without record identity — the shape the assumptions panel edits and `saveAssumptions` accepts. */
export interface AssumptionsInput {
	revenueGrowthPercent: number | null;
	cogsPercentOfRevenue: number | null;
	opexGrowthPercent: number | null;
}

/**
 * The data-access contract for financial spreading, parallel to
 * RecordRepository (types/query.ts) but intentionally separate — see this
 * file's header comment. Implemented by both a real Salesforce-backed
 * repository and a mock repository, exactly like the flat-grid domain.
 */
export interface FinancialSpreadRepository {
	listSpreadsForSubject(subject: SubjectRef): Promise<SpreadSummary[]>;
	/** Lists the most recently modified spreads across every subject, for the Financial Spreading landing page's "Recent spreads" list — org-wide, not scoped to the current user. When `category` is given, restricts to spreads of that Statement_Category__c only (e.g. so clicking the "Business" Home tile doesn't surface CRE/LBO/etc. spreads alongside it). */
	listRecentSpreads(limit?: number, category?: string): Promise<SpreadSummary[]>;
	/** Loads one spread's own summary (including its subject) by ID — needed by the workbench page, which is reached by spreadId alone and must resolve which subject/statement types apply before it can render anything. */
	getSpread(spreadId: string): Promise<SpreadSummary | null>;
	loadSpread(spreadId: string): Promise<{ periods: Period[]; values: LineValue[] }>;
	getApplicableStatementTypes(subjectObjectApiName: string): Promise<string[]>;
	getLineItemTemplate(statementType: string): Promise<LineItemTemplateRow[]>;
	createSpread(subject: SubjectRef, input: NewSpreadInput): Promise<SpreadSummary>;
	createPeriod(spreadId: string, input: NewPeriodInput): Promise<Period>;
	/** Permanently deletes a period and (via Financial_Period__c's master-detail relationship) every Financial_Line_Value__c cell under it. Irreversible — callers must confirm with the user before calling this. */
	deletePeriod(periodId: string): Promise<void>;
	saveLineValues(changes: LineValueChange[]): Promise<LineValueSaveResult>;
	/** Loads the spread's single assumptions record, or null if nothing has been entered yet. */
	getAssumptions(spreadId: string): Promise<FinancialAssumptions | null>;
	/** Creates or updates the spread's single assumptions record (Create when `existingAssumptionId` is omitted, Update otherwise — same create-vs-update branching convention as `LineValueChange`). */
	saveAssumptions(spreadId: string, input: AssumptionsInput, existingAssumptionId?: string): Promise<FinancialAssumptions>;
	/**
	 * Lists Business-category spreads eligible to be picked as a
	 * consolidation child of `excludeSpreadId` (the spread being created, or
	 * the already-created parent) — i.e. candidates for the "Consolidate
	 * Child Accounts" picker, optionally narrowed by `searchTerm` matched
	 * against the spread's own label (same type-ahead idiom as
	 * subjectSearchService.ts). Deliberately not scoped to any particular
	 * Account hierarchy (see Parent_Spread__c's field description): the
	 * picker lists spreads by label, and the user decides which ones belong
	 * together.
	 */
	listConsolidationCandidates(excludeSpreadId: string, searchTerm?: string): Promise<SpreadSummary[]>;
	/**
	 * Aggregates the given child spreads' Financial_Line_Value__c data
	 * (grouped by matching period label/end date and line item code, summed)
	 * onto `parentSpreadId`, marking it as a consolidated (read-only) parent
	 * and linking each child's Parent_Spread__c back to it. Idempotent: a
	 * second run with the same or an expanded child set re-sums and
	 * upserts rather than duplicating periods/values.
	 */
	consolidateSpread(parentSpreadId: string, childSpreadIds: string[]): Promise<ConsolidationResult>;
	/**
	 * Loads identifying and contextual display details for a subject
	 * (Account, Contact, or Location) by ID, for the spread workbench UI
	 * to show who/what is actually being spread without requiring navigation away.
	 */
	getSubjectDetails(subject: SubjectRef): Promise<SubjectDetails | null>;
	/**
	 * Creates a new scenario for a spread by cloning all Base scenario periods
	 * and their line values into a new scenario. Returns a summary of what was created.
	 */
	cloneScenario(spreadId: string, targetScenario: Scenario): Promise<{ periodsCreated: number; valuesCloned: number }>;
	/**
	 * Loads the linked Asset for a spread (if Primary_Asset__c is populated),
	 * returning basic identifying and descriptive fields for display.
	 * Returns null if no Asset is linked or the spread doesn't exist.
	 */
	getLinkedAsset(spreadId: string): Promise<LinkedAsset | null>;
	/** Batch-loads every itemized detail row (Rent Roll tenants, HNW holdings) across the given periods, mirroring loadSpread's own batch-by-period-ids shape for line values — one query when the workbench loads, not N. */
	getDetailItemsForPeriods(periodIds: string[]): Promise<FinancialDetailItem[]>;
	/** Creates one itemized detail row under a period. */
	createDetailItem(periodId: string, input: NewDetailItemInput): Promise<FinancialDetailItem>;
	/** Updates one or more fields of an already-existing itemized detail row. */
	updateDetailItem(detailItemId: string, input: UpdateDetailItemInput): Promise<FinancialDetailItem>;
	/** Permanently deletes one itemized detail row — does not affect the period or any other detail row. Callers should re-derive the target summary line item's aggregated value afterward (it's computed live, not stored). */
	deleteDetailItem(detailItemId: string): Promise<void>;
}
