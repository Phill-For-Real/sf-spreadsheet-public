import { describe, expect, it } from "vitest";
import { MockFinancialSpreadRepository } from "../data/repositories/MockFinancialSpreadRepository";

describe("MockFinancialSpreadRepository: subject-mapping-driven statement types", () => {
	it("an Account subject resolves to the Business statement types (Income Statement + Balance Sheet) plus Key Ratios", async () => {
		const repo = new MockFinancialSpreadRepository();
		const types = await repo.getApplicableStatementTypes("Account");
		expect(types).toEqual(["IncomeStatement", "BalanceSheet", "KeyRatios"]);
	});

	it("a Contact subject resolves to the Personal Financial Statement type plus Key Ratios", async () => {
		const repo = new MockFinancialSpreadRepository();
		const types = await repo.getApplicableStatementTypes("Contact");
		expect(types).toEqual(["PersonalFinancialStatement", "KeyRatios"]);
	});

	it("an unmapped subject object type resolves to no statement types rather than throwing", async () => {
		const repo = new MockFinancialSpreadRepository();
		const types = await repo.getApplicableStatementTypes("SomeFutureObject__c");
		expect(types).toEqual([]);
	});
});

describe("MockFinancialSpreadRepository: line item templates", () => {
	it("returns the Income Statement template with a working subtotal formula", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("IncomeStatement");

		const grossProfit = rows.find((r) => r.code === "GROSS_PROFIT");
		expect(grossProfit).toBeDefined();
		expect(grossProfit?.isCalculated).toBe(true);
		expect(grossProfit?.formula).toBe("NET_REVENUE - COGS");
	});

	it("returns rows sorted the same order they were authored in (ascending sortOrder)", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("BalanceSheet");
		const sortOrders = rows.map((r) => r.sortOrder);
		expect(sortOrders).toEqual([...sortOrders].sort((a, b) => a - b));
	});
});

describe("MockFinancialSpreadRepository: spreads, periods, and seeded demo data", () => {
	it("seeds one demo Business spread for the first mock Account with two historical periods and real values", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 3 });
		const demoAccount = repo.accounts[0];

		const spreads = await repo.listSpreadsForSubject({ objectApiName: "Account", recordId: demoAccount.id });
		expect(spreads).toHaveLength(1);
		expect(spreads[0].statementCategory).toBe("Business");

		const { periods, values } = await repo.loadSpread(spreads[0].spreadId);
		expect(periods).toHaveLength(2);
		expect(values.some((v) => v.lineItemCode === "NET_REVENUE" && v.value !== null)).toBe(true);
	});

	it("seeds one demo Guarantor spread for the first mock Contact", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 3 });
		const demoContact = repo.contacts[0];

		const spreads = await repo.listSpreadsForSubject({ objectApiName: "Contact", recordId: demoContact.id });
		expect(spreads).toHaveLength(1);
		expect(spreads[0].statementCategory).toBe("Guarantor");
	});

	it("createSpread and createPeriod add new records retrievable through loadSpread", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 1 });
		const account = repo.accounts[0];

		const spread = await repo.createSpread({ objectApiName: "Account", recordId: account.id }, { label: "New Spread", statementCategory: "Business" });
		const period = await repo.createPeriod(spread.spreadId, { label: "FY2025", endDate: "2025-12-31", periodType: "Projected", sequence: 1 });

		const loaded = await repo.loadSpread(spread.spreadId);
		expect(loaded.periods).toHaveLength(1);
		expect(loaded.periods[0].periodId).toBe(period.periodId);
	});
});
