import { describe, it, expect } from "vitest";
import {
	buildAutomationMatrix,
	getObjectsWithAutomations,
	type MatrixExecutionContext,
} from "../utils/executionArchitectureMatrix";
import type { ExecutionArchitectureRecord } from "../data/executionArchitectureService";

describe("buildAutomationMatrix", () => {
	it("creates empty rows for objects with no automations", () => {
		const records: ExecutionArchitectureRecord[] = [];
		const matrix = buildAutomationMatrix(records);
		expect(matrix).toEqual([]);
	});

	it("groups a single trigger correctly", () => {
		const records: ExecutionArchitectureRecord[] = [
			{
				id: "trigger1",
				automationType: "ApexTrigger",
				name: "AccountTrigger",
				objectApiName: "Account",
				executionContext: "BeforeInsert",
				status: "Active",
			},
		];

		const matrix = buildAutomationMatrix(records);
		expect(matrix).toHaveLength(1);
		expect(matrix[0].objectApiName).toBe("Account");
		expect(matrix[0].cells.BeforeInsert.triggerCount).toBe(1);
		expect(matrix[0].cells.BeforeInsert.triggers).toHaveLength(1);
		expect(matrix[0].riskLevel).toBe("none");
	});

	it("detects error risk when multiple triggers on same object/context", () => {
		const records: ExecutionArchitectureRecord[] = [
			{
				id: "trigger1",
				automationType: "ApexTrigger",
				name: "AccountTrigger1",
				objectApiName: "Account",
				executionContext: "BeforeInsert",
				status: "Active",
			},
			{
				id: "trigger2",
				automationType: "ApexTrigger",
				name: "AccountTrigger2",
				objectApiName: "Account",
				executionContext: "BeforeInsert",
				status: "Active",
			},
		];

		const matrix = buildAutomationMatrix(records);
		expect(matrix[0].cells.BeforeInsert.triggerCount).toBe(2);
		expect(matrix[0].riskLevel).toBe("error");
		expect(matrix[0].hasRisk).toBe(true);
	});

	it("detects warning risk when trigger and flow on same before context", () => {
		const records: ExecutionArchitectureRecord[] = [
			{
				id: "trigger1",
				automationType: "ApexTrigger",
				name: "AccountTrigger",
				objectApiName: "Account",
				executionContext: "BeforeInsert",
				status: "Active",
			},
			{
				id: "flow1",
				automationType: "Flow",
				name: "AccountFlow",
				objectApiName: "Account",
				executionContext: "BeforeSave",
				status: "Active",
			},
		];

		const matrix = buildAutomationMatrix(records);
		// BeforeSave maps to both BeforeInsert and BeforeUpdate
		expect(matrix[0].cells.BeforeInsert.triggerCount).toBe(1);
		expect(matrix[0].cells.BeforeInsert.flowCount).toBe(1);
		expect(matrix[0].riskLevel).toBe("warning");
		expect(matrix[0].hasRisk).toBe(true);
	});

	it("maps Flow BeforeSave to both BeforeInsert and BeforeUpdate", () => {
		const records: ExecutionArchitectureRecord[] = [
			{
				id: "flow1",
				automationType: "Flow",
				name: "AccountFlow",
				objectApiName: "Account",
				executionContext: "BeforeSave",
				status: "Active",
			},
		];

		const matrix = buildAutomationMatrix(records);
		expect(matrix[0].cells.BeforeInsert.flowCount).toBe(1);
		expect(matrix[0].cells.BeforeUpdate.flowCount).toBe(1);
		expect(matrix[0].cells.AfterInsert.flowCount).toBe(0);
	});

	it("maps Flow AfterSave to both AfterInsert and AfterUpdate", () => {
		const records: ExecutionArchitectureRecord[] = [
			{
				id: "flow1",
				automationType: "Flow",
				name: "AccountFlow",
				objectApiName: "Account",
				executionContext: "AfterSave",
				status: "Active",
			},
		];

		const matrix = buildAutomationMatrix(records);
		expect(matrix[0].cells.AfterInsert.flowCount).toBe(1);
		expect(matrix[0].cells.AfterUpdate.flowCount).toBe(1);
		expect(matrix[0].cells.BeforeInsert.flowCount).toBe(0);
	});

	it("sorts objects alphabetically", () => {
		const records: ExecutionArchitectureRecord[] = [
			{
				id: "t1",
				automationType: "ApexTrigger",
				name: "ZebraTrigger",
				objectApiName: "Zebra__c",
				executionContext: "BeforeInsert",
				status: "Active",
			},
			{
				id: "t2",
				automationType: "ApexTrigger",
				name: "AppleTrigger",
				objectApiName: "Apple__c",
				executionContext: "BeforeInsert",
				status: "Active",
			},
		];

		const matrix = buildAutomationMatrix(records);
		expect(matrix).toHaveLength(2);
		expect(matrix[0].objectApiName).toBe("Apple__c");
		expect(matrix[1].objectApiName).toBe("Zebra__c");
	});

	it("initializes all context cells even when empty", () => {
		const records: ExecutionArchitectureRecord[] = [
			{
				id: "t1",
				automationType: "ApexTrigger",
				name: "AccountTrigger",
				objectApiName: "Account",
				executionContext: "BeforeInsert",
				status: "Active",
			},
		];

		const matrix = buildAutomationMatrix(records);
		const row = matrix[0];
		const contexts: MatrixExecutionContext[] = [
			"BeforeInsert",
			"AfterInsert",
			"BeforeUpdate",
			"AfterUpdate",
			"BeforeDelete",
			"AfterDelete",
		];
		for (const context of contexts) {
			expect(row.cells[context]).toBeDefined();
			expect(row.cells[context].triggerCount).toBeGreaterThanOrEqual(0);
			expect(row.cells[context].flowCount).toBeGreaterThanOrEqual(0);
		}
	});
});

describe("getObjectsWithAutomations", () => {
	it("returns empty array for no records", () => {
		const result = getObjectsWithAutomations([]);
		expect(result).toEqual([]);
	});

	it("returns sorted unique objects", () => {
		const records: ExecutionArchitectureRecord[] = [
			{
				id: "t1",
				automationType: "ApexTrigger",
				name: "Trigger1",
				objectApiName: "Zebra__c",
				executionContext: "BeforeInsert",
				status: "Active",
			},
			{
				id: "t2",
				automationType: "ApexTrigger",
				name: "Trigger2",
				objectApiName: "Apple__c",
				executionContext: "BeforeInsert",
				status: "Active",
			},
			{
				id: "t3",
				automationType: "ApexTrigger",
				name: "Trigger3",
				objectApiName: "Zebra__c",
				executionContext: "AfterInsert",
				status: "Active",
			},
		];

		const result = getObjectsWithAutomations(records);
		expect(result).toEqual(["Apple__c", "Zebra__c"]);
	});
});
