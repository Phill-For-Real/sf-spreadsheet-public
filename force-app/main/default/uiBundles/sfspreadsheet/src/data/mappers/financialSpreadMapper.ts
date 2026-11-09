import type { DetailType, FinancialAssumptions, FinancialDetailItem, Period, LineValue, PeriodType, Scenario, SpreadStatus, SpreadSummary } from "../../types/financialSpread";
import { subjectFromSpreadFields } from "../financialSpread/subjectFieldResolver";

/**
 * Salesforce's UI API GraphQL response HTML-entity-encodes special
 * characters (confirmed: a Text field containing a literal "&" comes back
 * as "&amp;" in the GraphQL response's own `value`, not just `displayValue`)
 * even for plain Text fields with no rich-text formatting involved. None of
 * this app's rendering ever double-escapes (React's JSX text interpolation
 * is already safe), so without this decode step the raw entity text renders
 * literally on screen instead of the character it represents.
 */
function decodeHtmlEntities(value: string): string {
	return value
		.replace(/&amp;/g, "&")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'");
}

interface GraphQLFieldValue<T = unknown> {
	value?: T | null;
}

export interface SpreadNode {
	Id: string;
	Account__c?: GraphQLFieldValue<string> | null;
	Contact__c?: GraphQLFieldValue<string> | null;
	Related_Opportunity__c?: GraphQLFieldValue<string> | null;
	Statement_Category__c?: GraphQLFieldValue<string> | null;
	Status__c?: GraphQLFieldValue<string> | null;
	Spread_Label__c?: GraphQLFieldValue<string> | null;
	Parent_Spread__c?: GraphQLFieldValue<string> | null;
	Is_Consolidated__c?: GraphQLFieldValue<boolean> | null;
}

export function mapSpreadNode(node: SpreadNode): SpreadSummary {
	return {
		spreadId: node.Id,
		subject: subjectFromSpreadFields(node),
		relatedOpportunityId: node.Related_Opportunity__c?.value ?? undefined,
		statementCategory: node.Statement_Category__c?.value ?? "",
		status: (node.Status__c?.value as SpreadStatus | undefined) ?? "Draft",
		label: node.Spread_Label__c?.value ? decodeHtmlEntities(node.Spread_Label__c.value) : "",
		parentSpreadId: node.Parent_Spread__c?.value ?? undefined,
		isConsolidated: node.Is_Consolidated__c?.value ?? false,
	};
}

export interface PeriodNode {
	Id: string;
	Financial_Spread__c?: GraphQLFieldValue<string> | null;
	Period_Label__c?: GraphQLFieldValue<string> | null;
	Period_End_Date__c?: GraphQLFieldValue<string> | null;
	Period_Type__c?: GraphQLFieldValue<string> | null;
	Sequence__c?: GraphQLFieldValue<number> | null;
	Scenario__c?: GraphQLFieldValue<string> | null;
}

export function mapPeriodNode(node: PeriodNode): Period {
	return {
		periodId: node.Id,
		spreadId: node.Financial_Spread__c?.value ?? "",
		label: node.Period_Label__c?.value ? decodeHtmlEntities(node.Period_Label__c.value) : "",
		endDate: node.Period_End_Date__c?.value ?? "",
		periodType: (node.Period_Type__c?.value as PeriodType | undefined) ?? "Historical",
		sequence: node.Sequence__c?.value ?? 0,
		scenario: (node.Scenario__c?.value as Scenario | undefined) ?? "Base",
	};
}

export interface LineValueNode {
	Id: string;
	Financial_Period__c?: GraphQLFieldValue<string> | null;
	Line_Item_Code__c?: GraphQLFieldValue<string> | null;
	Value__c?: GraphQLFieldValue<number> | null;
}

export function mapLineValueNode(node: LineValueNode): LineValue {
	return {
		lineValueId: node.Id,
		periodId: node.Financial_Period__c?.value ?? "",
		lineItemCode: node.Line_Item_Code__c?.value ?? "",
		value: node.Value__c?.value ?? null,
	};
}

export interface AssumptionNode {
	Id: string;
	Financial_Spread__c?: GraphQLFieldValue<string> | null;
	Revenue_Growth_Percent__c?: GraphQLFieldValue<number> | null;
	COGS_Percent_Of_Revenue__c?: GraphQLFieldValue<number> | null;
	OpEx_Growth_Percent__c?: GraphQLFieldValue<number> | null;
}

export function mapAssumptionNode(node: AssumptionNode): FinancialAssumptions {
	return {
		assumptionId: node.Id,
		spreadId: node.Financial_Spread__c?.value ?? "",
		revenueGrowthPercent: node.Revenue_Growth_Percent__c?.value ?? null,
		cogsPercentOfRevenue: node.COGS_Percent_Of_Revenue__c?.value ?? null,
		opexGrowthPercent: node.OpEx_Growth_Percent__c?.value ?? null,
	};
}

export interface DetailItemNode {
	Id: string;
	Financial_Period__c?: GraphQLFieldValue<string> | null;
	Detail_Type__c?: GraphQLFieldValue<string> | null;
	Target_Line_Item_Code__c?: GraphQLFieldValue<string> | null;
	Item_Name__c?: GraphQLFieldValue<string> | null;
	Amount__c?: GraphQLFieldValue<number> | null;
	Detail_1__c?: GraphQLFieldValue<string> | null;
	Detail_2__c?: GraphQLFieldValue<string> | null;
	Detail_3__c?: GraphQLFieldValue<string> | null;
	/** NF-098 through NF-107 (A10, FS-10/FS-22) — see cre-noi-contract.md section 2. All optional: absent on existing rows/queries that haven't been updated to request them yet, not deployed as of this pass. */
	Unit_Identifier__c?: GraphQLFieldValue<string> | null;
	Lettable_Area__c?: GraphQLFieldValue<number> | null;
	Area_Unit__c?: GraphQLFieldValue<string> | null;
	Occupancy_Status__c?: GraphQLFieldValue<string> | null;
	Lease_Start__c?: GraphQLFieldValue<string> | null;
	Lease_End__c?: GraphQLFieldValue<string> | null;
	Market_Rent__c?: GraphQLFieldValue<number> | null;
	Rent_Frequency__c?: GraphQLFieldValue<string> | null;
	Free_Rent_Start__c?: GraphQLFieldValue<string> | null;
	Free_Rent_End__c?: GraphQLFieldValue<string> | null;
}

export function mapDetailItemNode(node: DetailItemNode): FinancialDetailItem {
	return {
		detailItemId: node.Id,
		periodId: node.Financial_Period__c?.value ?? "",
		detailType: (node.Detail_Type__c?.value as DetailType | undefined) ?? "Rent_Roll_Tenant",
		targetLineItemCode: node.Target_Line_Item_Code__c?.value ?? "",
		itemName: node.Item_Name__c?.value ? decodeHtmlEntities(node.Item_Name__c.value) : "",
		amount: node.Amount__c?.value ?? 0,
		detail1: node.Detail_1__c?.value ? decodeHtmlEntities(node.Detail_1__c.value) : null,
		detail2: node.Detail_2__c?.value ? decodeHtmlEntities(node.Detail_2__c.value) : null,
		detail3: node.Detail_3__c?.value ? decodeHtmlEntities(node.Detail_3__c.value) : null,
		unitIdentifier: node.Unit_Identifier__c?.value ? decodeHtmlEntities(node.Unit_Identifier__c.value) : null,
		lettableArea: node.Lettable_Area__c?.value ?? null,
		areaUnit: (node.Area_Unit__c?.value as FinancialDetailItem["areaUnit"]) ?? null,
		occupancyStatus: (node.Occupancy_Status__c?.value as FinancialDetailItem["occupancyStatus"]) ?? null,
		leaseStart: node.Lease_Start__c?.value ?? null,
		leaseEnd: node.Lease_End__c?.value ?? null,
		marketRent: node.Market_Rent__c?.value ?? null,
		rentFrequency: (node.Rent_Frequency__c?.value as FinancialDetailItem["rentFrequency"]) ?? null,
		freeRentStart: node.Free_Rent_Start__c?.value ?? null,
		freeRentEnd: node.Free_Rent_End__c?.value ?? null,
	};
}
