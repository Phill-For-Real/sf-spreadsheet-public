import type { FinancialAssumptions, Period, LineValue, PeriodType, Scenario, SpreadStatus, SpreadSummary } from "../../types/financialSpread";
import { subjectFromSpreadFields } from "../financialSpread/subjectFieldResolver";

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
		label: node.Spread_Label__c?.value ?? "",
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
		label: node.Period_Label__c?.value ?? "",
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
