import { describe, expect, it } from "vitest";
import { MockFinancialSpreadRepository } from "../data/repositories/MockFinancialSpreadRepository";

describe("MockFinancialSpreadRepository: subject-mapping-driven statement types", () => {
	it("an Account subject resolves to the full superset of statement types that could apply to any Account category — narrowing by category happens separately, in narrowStatementTypesByCategory", async () => {
		const repo = new MockFinancialSpreadRepository();
		const types = await repo.getApplicableStatementTypes("Account");
		expect(types).toEqual(["IncomeStatement", "BalanceSheet", "KeyRatios", "CashFlowStatement", "LBO_CashFlow", "LBO_DebtSchedule", "LBO_ReturnsWaterfall", "BorrowingBaseCertificate", "ABL_NOLV_Waterfall"]);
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
	it("seeds demo spreads (Business, LBO Waterfall, and ABL NOLV Waterfall) for the first mock Account", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 3 });
		const demoAccount = repo.accounts[0];

		const spreads = await repo.listSpreadsForSubject({ objectApiName: "Account", recordId: demoAccount.id });
		expect(spreads).toHaveLength(3);

		const businessSpread = spreads.find((s) => s.statementCategory === "Business");
		expect(businessSpread).toBeDefined();

		const lboSpread = spreads.find((s) => s.statementCategory === "Leveraged_Buyout");
		expect(lboSpread).toBeDefined();

		const ablSpread = spreads.find((s) => s.statementCategory === "Asset_Based_Lending");
		expect(ablSpread).toBeDefined();

		// Verify Business spread has data
		const businessData = await repo.loadSpread(businessSpread!.spreadId);
		expect(businessData.periods).toHaveLength(2);
		expect(businessData.values.some((v) => v.lineItemCode === "NET_REVENUE" && v.value !== null)).toBe(true);

		// Verify LBO spread has data
		const lboData = await repo.loadSpread(lboSpread!.spreadId);
		expect(lboData.periods).toHaveLength(4); // Y0, Y1, Y2, Y5
		expect(lboData.values.some((v) => v.lineItemCode === "EBITDA" && v.value !== null)).toBe(true);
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

	it("a freshly created spread is not consolidated", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 1 });
		const account = repo.accounts[0];
		const spread = await repo.createSpread({ objectApiName: "Account", recordId: account.id }, { label: "New Spread", statementCategory: "Business" });
		expect(spread.isConsolidated).toBe(false);
		expect(spread.parentSpreadId).toBeUndefined();
	});

	it("deletePeriod removes the period and its line values, leaving other periods on the spread untouched", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 1 });
		const account = repo.accounts[0];
		const spread = await repo.createSpread({ objectApiName: "Account", recordId: account.id }, { label: "New Spread", statementCategory: "Business" });
		const periodToDelete = await repo.createPeriod(spread.spreadId, { label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1 });
		const periodToKeep = await repo.createPeriod(spread.spreadId, { label: "FY2025", endDate: "2025-12-31", periodType: "Projected", sequence: 2 });
		await repo.saveLineValues([{ periodId: periodToDelete.periodId, lineItemCode: "NET_REVENUE", newValue: 1_000_000 }]);
		await repo.saveLineValues([{ periodId: periodToKeep.periodId, lineItemCode: "NET_REVENUE", newValue: 2_000_000 }]);

		await repo.deletePeriod(periodToDelete.periodId);

		const loaded = await repo.loadSpread(spread.spreadId);
		expect(loaded.periods).toHaveLength(1);
		expect(loaded.periods[0].periodId).toBe(periodToKeep.periodId);
		expect(loaded.values).toHaveLength(1);
		expect(loaded.values[0].periodId).toBe(periodToKeep.periodId);
	});

	it("listRecentSpreads returns spreads ordered by most recent activity first, across every subject", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 3 });
		const [accountA, accountB] = repo.accounts;

		const older = await repo.createSpread({ objectApiName: "Account", recordId: accountA.id }, { label: "Older Spread", statementCategory: "Business" });
		const newer = await repo.createSpread({ objectApiName: "Account", recordId: accountB.id }, { label: "Newer Spread", statementCategory: "Business" });
		// Touch the older spread's activity timestamp again so it's no longer the most recent.
		await repo.createPeriod(older.spreadId, { label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1 });
		await repo.createPeriod(newer.spreadId, { label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1 });

		const recent = await repo.listRecentSpreads(2);
		expect(recent[0].spreadId).toBe(newer.spreadId);
		expect(recent.map((s) => s.spreadId)).toContain(older.spreadId);
	});

	it("listRecentSpreads respects the limit parameter", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 3 });
		for (const account of repo.accounts) {
			await repo.createSpread({ objectApiName: "Account", recordId: account.id }, { label: `Spread for ${account.name}`, statementCategory: "Business" });
		}
		const recent = await repo.listRecentSpreads(1);
		expect(recent).toHaveLength(1);
	});

	it("listRecentSpreads, given a category, returns only that category's spreads (regression: clicking the Business Home tile must not surface CRE/LBO/etc. spreads)", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 3 });
		const [accountA, accountB] = repo.accounts;

		const business = await repo.createSpread({ objectApiName: "Account", recordId: accountA.id }, { label: "Business Spread", statementCategory: "Business" });
		await repo.createSpread({ objectApiName: "Account", recordId: accountB.id }, { label: "LBO Spread", statementCategory: "Leveraged_Buyout" });

		const recent = await repo.listRecentSpreads(10, "Business");
		expect(recent.length).toBeGreaterThan(0);
		expect(recent.every((s) => s.statementCategory === "Business")).toBe(true);
		expect(recent.map((s) => s.spreadId)).toContain(business.spreadId);
	});

	it("listRecentSpreads, given no category, still returns spreads across every category (unscoped fallback for the generic landing page)", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 3 });
		const [accountA, accountB] = repo.accounts;

		await repo.createSpread({ objectApiName: "Account", recordId: accountA.id }, { label: "Business Spread", statementCategory: "Business" });
		await repo.createSpread({ objectApiName: "Account", recordId: accountB.id }, { label: "LBO Spread", statementCategory: "Leveraged_Buyout" });

		const recent = await repo.listRecentSpreads(10);
		const categories = new Set(recent.map((s) => s.statementCategory));
		expect(categories.size).toBeGreaterThan(1);
	});
});

describe("MockFinancialSpreadRepository: listConsolidationCandidates", () => {
	it("lists other Business-category spreads, excluding the given spread and any Guarantor spreads", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 3 });
		const [accountA, accountB] = repo.accounts;

		const spreadA = await repo.createSpread({ objectApiName: "Account", recordId: accountA.id }, { label: "Spread A", statementCategory: "Business" });
		const spreadB = await repo.createSpread({ objectApiName: "Account", recordId: accountB.id }, { label: "Spread B", statementCategory: "Business" });

		const candidates = await repo.listConsolidationCandidates(spreadA.spreadId);
		const candidateIds = candidates.map((c) => c.spreadId);

		expect(candidateIds).toContain(spreadB.spreadId);
		expect(candidateIds).not.toContain(spreadA.spreadId);
		// The seeded demo data includes a Guarantor (Contact) spread — must never appear as a consolidation candidate.
		expect(candidates.every((c) => c.statementCategory === "Business")).toBe(true);
	});

	it("narrows candidates by a case-insensitive label search term", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 2 });
		const [accountA, accountB] = repo.accounts;
		await repo.createSpread({ objectApiName: "Account", recordId: accountA.id }, { label: "Acme Business Spread", statementCategory: "Business" });
		await repo.createSpread({ objectApiName: "Account", recordId: accountB.id }, { label: "Zephyr Holdings Spread", statementCategory: "Business" });

		const candidates = await repo.listConsolidationCandidates("__none__", "acme");
		expect(candidates).toHaveLength(1);
		expect(candidates[0].label).toBe("Acme Business Spread");
	});
});

describe("MockFinancialSpreadRepository: consolidateSpread", () => {
	it("sums matching (period label/date, line item code) values across two child spreads onto the parent", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 3 });
		const [parentAccount, childAccountA, childAccountB] = repo.accounts;

		const parent = await repo.createSpread({ objectApiName: "Account", recordId: parentAccount.id }, { label: "Parent", statementCategory: "Business" });
		const childA = await repo.createSpread({ objectApiName: "Account", recordId: childAccountA.id }, { label: "Child A", statementCategory: "Business" });
		const childB = await repo.createSpread({ objectApiName: "Account", recordId: childAccountB.id }, { label: "Child B", statementCategory: "Business" });

		const childAPeriod = await repo.createPeriod(childA.spreadId, { label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1 });
		const childBPeriod = await repo.createPeriod(childB.spreadId, { label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1 });

		await repo.saveLineValues([
			{ periodId: childAPeriod.periodId, lineItemCode: "NET_REVENUE", newValue: 1_000_000 },
			{ periodId: childAPeriod.periodId, lineItemCode: "COGS", newValue: 400_000 },
			{ periodId: childBPeriod.periodId, lineItemCode: "NET_REVENUE", newValue: 500_000 },
			{ periodId: childBPeriod.periodId, lineItemCode: "COGS", newValue: 150_000 },
		]);

		const result = await repo.consolidateSpread(parent.spreadId, [childA.spreadId, childB.spreadId]);
		expect(result.success).toBe(true);
		expect(result.periodsWritten).toBe(1);
		expect(result.lineValuesWritten).toBe(2);

		const { periods, values } = await repo.loadSpread(parent.spreadId);
		expect(periods).toHaveLength(1);
		expect(periods[0].label).toBe("FY2024");

		const netRevenue = values.find((v) => v.lineItemCode === "NET_REVENUE");
		const cogs = values.find((v) => v.lineItemCode === "COGS");
		expect(netRevenue?.value).toBe(1_500_000);
		expect(cogs?.value).toBe(550_000);

		const updatedParent = await repo.getSpread(parent.spreadId);
		expect(updatedParent?.isConsolidated).toBe(true);

		const updatedChildA = await repo.getSpread(childA.spreadId);
		expect(updatedChildA?.parentSpreadId).toBe(parent.spreadId);
	});

	it("keeps a period whose label/date appears on only one child as its own unsummed value", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 3 });
		const [parentAccount, childAccountA, childAccountB] = repo.accounts;

		const parent = await repo.createSpread({ objectApiName: "Account", recordId: parentAccount.id }, { label: "Parent", statementCategory: "Business" });
		const childA = await repo.createSpread({ objectApiName: "Account", recordId: childAccountA.id }, { label: "Child A", statementCategory: "Business" });
		const childB = await repo.createSpread({ objectApiName: "Account", recordId: childAccountB.id }, { label: "Child B", statementCategory: "Business" });

		const childAPeriod = await repo.createPeriod(childA.spreadId, { label: "FY2023", endDate: "2023-12-31", periodType: "Historical", sequence: 1 });
		// Child B has no FY2023 period at all — only a different period.
		const childBPeriod = await repo.createPeriod(childB.spreadId, { label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1 });

		await repo.saveLineValues([
			{ periodId: childAPeriod.periodId, lineItemCode: "NET_REVENUE", newValue: 300_000 },
			{ periodId: childBPeriod.periodId, lineItemCode: "NET_REVENUE", newValue: 700_000 },
		]);

		await repo.consolidateSpread(parent.spreadId, [childA.spreadId, childB.spreadId]);

		const { periods, values } = await repo.loadSpread(parent.spreadId);
		expect(periods).toHaveLength(2);

		const fy23Period = periods.find((p) => p.label === "FY2023");
		const fy24Period = periods.find((p) => p.label === "FY2024");
		expect(values.find((v) => v.periodId === fy23Period?.periodId)?.value).toBe(300_000);
		expect(values.find((v) => v.periodId === fy24Period?.periodId)?.value).toBe(700_000);
	});

	it("re-running consolidation updates existing parent periods/values in place rather than duplicating them (idempotent)", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 2 });
		const [parentAccount, childAccount] = repo.accounts;

		const parent = await repo.createSpread({ objectApiName: "Account", recordId: parentAccount.id }, { label: "Parent", statementCategory: "Business" });
		const child = await repo.createSpread({ objectApiName: "Account", recordId: childAccount.id }, { label: "Child", statementCategory: "Business" });
		const childPeriod = await repo.createPeriod(child.spreadId, { label: "FY2024", endDate: "2024-12-31", periodType: "Historical", sequence: 1 });

		const firstSave = await repo.saveLineValues([{ periodId: childPeriod.periodId, lineItemCode: "NET_REVENUE", newValue: 100_000 }]);
		await repo.consolidateSpread(parent.spreadId, [child.spreadId]);

		// Child's figure changes (an Update, reusing the existing line value ID —
		// exactly how the real save coordinator does it via
		// financialLineValueRegistry — not a second Create), then consolidation re-runs.
		const existingLineValueId = firstSave.successes[0].lineValueId;
		await repo.saveLineValues([
			{ periodId: childPeriod.periodId, lineItemCode: "NET_REVENUE", newValue: 250_000, existingLineValueId },
		]);
		const secondResult = await repo.consolidateSpread(parent.spreadId, [child.spreadId]);

		expect(secondResult.periodsWritten).toBe(0); // no new period created the second time
		expect(secondResult.lineValuesWritten).toBe(1); // the existing value was updated

		const { periods, values } = await repo.loadSpread(parent.spreadId);
		expect(periods).toHaveLength(1);
		expect(values.find((v) => v.lineItemCode === "NET_REVENUE")?.value).toBe(250_000);
	});
});

describe("MockFinancialSpreadRepository: projection assumptions CRUD", () => {
	it("getAssumptions returns null for a spread with no assumptions entered yet", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 1 });
		const account = repo.accounts[0];
		const spread = await repo.createSpread({ objectApiName: "Account", recordId: account.id }, { label: "Spread", statementCategory: "Business" });

		const assumptions = await repo.getAssumptions(spread.spreadId);
		expect(assumptions).toBeNull();
	});

	it("saveAssumptions with no existing ID creates a new Financial_Assumption__c-equivalent, retrievable via getAssumptions", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 1 });
		const account = repo.accounts[0];
		const spread = await repo.createSpread({ objectApiName: "Account", recordId: account.id }, { label: "Spread", statementCategory: "Business" });

		const saved = await repo.saveAssumptions(spread.spreadId, { revenueGrowthPercent: 5, cogsPercentOfRevenue: 60, opexGrowthPercent: 3 });
		expect(saved.assumptionId).toBeDefined();
		expect(saved.spreadId).toBe(spread.spreadId);

		const loaded = await repo.getAssumptions(spread.spreadId);
		expect(loaded).toEqual(saved);
	});

	it("saveAssumptions with an existing ID updates in place rather than creating a second record", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 1 });
		const account = repo.accounts[0];
		const spread = await repo.createSpread({ objectApiName: "Account", recordId: account.id }, { label: "Spread", statementCategory: "Business" });

		const first = await repo.saveAssumptions(spread.spreadId, { revenueGrowthPercent: 5, cogsPercentOfRevenue: 60, opexGrowthPercent: 3 });
		const second = await repo.saveAssumptions(spread.spreadId, { revenueGrowthPercent: 7, cogsPercentOfRevenue: 58, opexGrowthPercent: 4 }, first.assumptionId);

		expect(second.assumptionId).toBe(first.assumptionId);
		expect(second.revenueGrowthPercent).toBe(7);

		const loaded = await repo.getAssumptions(spread.spreadId);
		expect(loaded?.revenueGrowthPercent).toBe(7);
		expect(loaded?.assumptionId).toBe(first.assumptionId);
	});

	it("assumptions for two different spreads are independent", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 2 });
		const [accountA, accountB] = repo.accounts;
		const spreadA = await repo.createSpread({ objectApiName: "Account", recordId: accountA.id }, { label: "Spread A", statementCategory: "Business" });
		const spreadB = await repo.createSpread({ objectApiName: "Account", recordId: accountB.id }, { label: "Spread B", statementCategory: "Business" });

		await repo.saveAssumptions(spreadA.spreadId, { revenueGrowthPercent: 5, cogsPercentOfRevenue: 60, opexGrowthPercent: 3 });

		const loadedA = await repo.getAssumptions(spreadA.spreadId);
		const loadedB = await repo.getAssumptions(spreadB.spreadId);

		expect(loadedA?.revenueGrowthPercent).toBe(5);
		expect(loadedB).toBeNull();
	});
});

describe("MockFinancialSpreadRepository: CRE_NOI_Statement template for Location subjects", () => {
	it("a Location subject resolves to CRE_NOI_Statement, KeyRatios, and CRE_Construction_Drawdown statement types", async () => {
		const repo = new MockFinancialSpreadRepository();
		const types = await repo.getApplicableStatementTypes("Location");
		expect(types).toEqual(["CRE_NOI_Statement", "KeyRatios", "CRE_Construction_Drawdown"]);
	});

	it("returns the CRE_NOI_Statement template with Revenue, OpEx, and Capital sections", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("CRE_NOI_Statement");

		// Verify key line items exist
		expect(rows.find((r) => r.code === "REV_GPR")).toBeDefined();
		expect(rows.find((r) => r.code === "EGI")).toBeDefined();
		expect(rows.find((r) => r.code === "EXP_TAX")).toBeDefined();
		expect(rows.find((r) => r.code === "NOI")).toBeDefined();
		expect(rows.find((r) => r.code === "CAP_REPLACE")).toBeDefined();
		expect(rows.find((r) => r.code === "NCF")).toBeDefined();
	});

	it("CRE_NOI_Statement rows have correct formulas for Revenue aggregation", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("CRE_NOI_Statement");

		const revGross = rows.find((r) => r.code === "REV_GROSS");
		expect(revGross?.formula).toBe("REV_GPR + REV_REIMB + REV_OTHER");
		expect(revGross?.isCalculated).toBe(true);

		const egi = rows.find((r) => r.code === "EGI");
		expect(egi?.formula).toBe("REV_GROSS - VAC_CREDIT - CONCESS");
		expect(egi?.isCalculated).toBe(true);
	});

	it("CRE_NOI_Statement rows have correct formulas for OpEx and NOI", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("CRE_NOI_Statement");

		const totalOpex = rows.find((r) => r.code === "TOTAL_OPEX");
		expect(totalOpex?.formula).toBe("EXP_TAX + EXP_INS + EXP_UTIL + EXP_MAINT + EXP_MGMT + EXP_GA");
		expect(totalOpex?.isCalculated).toBe(true);

		const noi = rows.find((r) => r.code === "NOI");
		expect(noi?.formula).toBe("EGI - TOTAL_OPEX");
		expect(noi?.rowType).toBe("Total");
		expect(noi?.isCalculated).toBe(true);
	});

	it("CRE_NOI_Statement rows have correct formulas for Capital Costs", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("CRE_NOI_Statement");

		const totalCap = rows.find((r) => r.code === "TOTAL_CAP");
		expect(totalCap?.formula).toBe("CAP_REPLACE + CAP_TI + CAP_LC + CAP_EX");
		expect(totalCap?.isCalculated).toBe(true);

		const ncf = rows.find((r) => r.code === "NCF");
		expect(ncf?.formula).toBe("NOI - TOTAL_CAP");
		expect(ncf?.rowType).toBe("Total");
		expect(ncf?.isCalculated).toBe(true);
	});

	it("all CRE_NOI_Statement rows have consistent indentation and sort order", async () => {
		const repo = new MockFinancialSpreadRepository();
		const rows = await repo.getLineItemTemplate("CRE_NOI_Statement");

		// All rows should be present and in order
		expect(rows.length).toBeGreaterThan(20);

		// Sort order should be monotonically increasing
		const sortOrders = rows.map((r) => r.sortOrder);
		expect(sortOrders).toEqual([...sortOrders].sort((a, b) => a - b));

		// Section headers should have indent level 0
		const sectionHeaders = rows.filter((r) => r.rowType === "SectionHeader");
		expect(sectionHeaders.every((r) => r.indentLevel === 0)).toBe(true);

		// Totals should have indent level 0
		const totals = rows.filter((r) => r.rowType === "Total");
		expect(totals.every((r) => r.indentLevel === 0)).toBe(true);
	});

	it("can create a spread with a Location subject for CRE property underwriting", async () => {
		const repo = new MockFinancialSpreadRepository();
		const locationId = "a0uMOCK000000001AAA";

		const spread = await repo.createSpread(
			{ objectApiName: "Location", recordId: locationId },
			{ label: "Downtown Office Tower", statementCategory: "Property" }
		);

		expect(spread.subject.objectApiName).toBe("Location");
		expect(spread.subject.recordId).toBe(locationId);
		expect(spread.label).toBe("Downtown Office Tower");

		const loaded = await repo.listSpreadsForSubject({ objectApiName: "Location", recordId: locationId });
		expect(loaded).toHaveLength(1);
		expect(loaded[0].spreadId).toBe(spread.spreadId);
	});

	it("can create periods and save line values on a Location spread using CRE_NOI codes", async () => {
		const repo = new MockFinancialSpreadRepository();
		const locationId = "a0uMOCK000000002AAA";

		const spread = await repo.createSpread(
			{ objectApiName: "Location", recordId: locationId },
			{ label: "Industrial Warehouse", statementCategory: "Property" }
		);

		const period = await repo.createPeriod(spread.spreadId, {
			label: "2024",
			endDate: "2024-12-31",
			periodType: "Historical",
			sequence: 1,
		});

		// Save some representative CRE_NOI line items. REV_GPR is deliberately
		// excluded here — it's isDetailAggregated (see
		// Financial_Line_Item.CRENOI_REV_GPR's CMT record), so a real
		// workbench flow never writes it directly via saveLineValues anymore;
		// use REV_REIMB/REV_OTHER instead to keep this "representative save"
		// test accurate to how the app actually saves CRE_NOI line items today.
		const result = await repo.saveLineValues([
			{ periodId: period.periodId, lineItemCode: "REV_REIMB", newValue: 30_000 },
			{ periodId: period.periodId, lineItemCode: "VAC_CREDIT", newValue: -50_000 },
			{ periodId: period.periodId, lineItemCode: "EXP_TAX", newValue: 45_000 },
			{ periodId: period.periodId, lineItemCode: "EXP_INS", newValue: 20_000 },
		]);

		expect(result.failures).toHaveLength(0);
		expect(result.successes.length).toBe(4);

		const loaded = await repo.loadSpread(spread.spreadId);
		expect(loaded.values).toHaveLength(4);
		expect(loaded.values.some((v) => v.lineItemCode === "REV_REIMB" && v.value === 30_000)).toBe(true);
	});
});

describe("MockFinancialSpreadRepository: linked Asset integration", () => {
	it("seeds an ABL NOLV Waterfall demo spread with a linked Asset for the first Account", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 3 });
		const demoAccount = repo.accounts[0];

		const spreads = await repo.listSpreadsForSubject({ objectApiName: "Account", recordId: demoAccount.id });
		const ablSpread = spreads.find((s) => s.statementCategory === "Asset_Based_Lending");
		expect(ablSpread).toBeDefined();
		expect(ablSpread?.label).toContain("ABL NOLV Waterfall");
	});

	it("getLinkedAsset returns the linked Asset for an ABL spread with one linked", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 1 });
		const demoAccount = repo.accounts[0];

		const spreads = await repo.listSpreadsForSubject({ objectApiName: "Account", recordId: demoAccount.id });
		const ablSpread = spreads.find((s) => s.statementCategory === "Asset_Based_Lending");
		expect(ablSpread).toBeDefined();

		const asset = await repo.getLinkedAsset(ablSpread!.spreadId);
		expect(asset).not.toBeNull();
		expect(asset?.assetId).toBeDefined();
		expect(asset?.name).toBeDefined();
		expect(typeof asset?.name).toBe("string");
		expect(asset?.fields?.Status).not.toBeUndefined();
	});

	it("getLinkedAsset returns null for a spread with no linked Asset", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 1 });
		const account = repo.accounts[0];

		const newSpread = await repo.createSpread({ objectApiName: "Account", recordId: account.id }, { label: "No Asset", statementCategory: "Business" });
		const asset = await repo.getLinkedAsset(newSpread.spreadId);
		expect(asset).toBeNull();
	});

	it("getLinkedAsset returns null for a non-existent spread", async () => {
		const repo = new MockFinancialSpreadRepository();
		const asset = await repo.getLinkedAsset("__does_not_exist__");
		expect(asset).toBeNull();
	});
});

describe("MockFinancialSpreadRepository: itemized detail items (Rent Roll tenants / HNW holdings)", () => {
	async function createTestPeriod() {
		const repo = new MockFinancialSpreadRepository();
		const locationId = "a0uMOCK000000003AAA";
		const spread = await repo.createSpread({ objectApiName: "Location", recordId: locationId }, { label: "Test CRE Spread", statementCategory: "CRE_NOI" });
		const period = await repo.createPeriod(spread.spreadId, { label: "2026", endDate: "2026-12-31", periodType: "Historical", sequence: 1 });
		return { repo, period };
	}

	it("creates a detail item and returns it with a real detailItemId and every field round-tripped", async () => {
		const { repo, period } = await createTestPeriod();
		const created = await repo.createDetailItem(period.periodId, {
			detailType: "Rent_Roll_Tenant",
			targetLineItemCode: "REV_GPR",
			itemName: "Acme Retail LLC",
			amount: 120_000,
			detail1: "Suite 100",
			detail2: "5,000 sq ft",
			detail3: "2028-12-31",
		});

		expect(created.detailItemId).toBeTruthy();
		expect(created.periodId).toBe(period.periodId);
		expect(created.detailType).toBe("Rent_Roll_Tenant");
		expect(created.targetLineItemCode).toBe("REV_GPR");
		expect(created.itemName).toBe("Acme Retail LLC");
		expect(created.amount).toBe(120_000);
		expect(created.detail1).toBe("Suite 100");
		expect(created.detail2).toBe("5,000 sq ft");
		expect(created.detail3).toBe("2028-12-31");
	});

	it("defaults detail1/detail2/detail3 to null when omitted, rather than undefined", async () => {
		const { repo, period } = await createTestPeriod();
		const created = await repo.createDetailItem(period.periodId, { detailType: "Rent_Roll_Tenant", targetLineItemCode: "REV_GPR", itemName: "Minimal Tenant", amount: 1_000 });
		expect(created.detail1).toBeNull();
		expect(created.detail2).toBeNull();
		expect(created.detail3).toBeNull();
	});

	it("getDetailItemsForPeriods returns every detail item across the given periods, batched in one call", async () => {
		const { repo, period } = await createTestPeriod();
		const otherPeriod = await repo.createPeriod((await repo.getSpread(period.spreadId))!.spreadId, { label: "2027", endDate: "2027-12-31", periodType: "Historical", sequence: 2 });

		await repo.createDetailItem(period.periodId, { detailType: "Rent_Roll_Tenant", targetLineItemCode: "REV_GPR", itemName: "Tenant A", amount: 100_000 });
		await repo.createDetailItem(period.periodId, { detailType: "Rent_Roll_Tenant", targetLineItemCode: "REV_GPR", itemName: "Tenant B", amount: 200_000 });
		await repo.createDetailItem(otherPeriod.periodId, { detailType: "Rent_Roll_Tenant", targetLineItemCode: "REV_GPR", itemName: "Tenant C", amount: 300_000 });

		const items = await repo.getDetailItemsForPeriods([period.periodId, otherPeriod.periodId]);
		expect(items).toHaveLength(3);
		expect(items.map((i) => i.itemName).sort()).toEqual(["Tenant A", "Tenant B", "Tenant C"]);
	});

	it("getDetailItemsForPeriods excludes items belonging to a period not in the requested list", async () => {
		const { repo, period } = await createTestPeriod();
		const otherPeriod = await repo.createPeriod((await repo.getSpread(period.spreadId))!.spreadId, { label: "2027", endDate: "2027-12-31", periodType: "Historical", sequence: 2 });
		await repo.createDetailItem(period.periodId, { detailType: "Rent_Roll_Tenant", targetLineItemCode: "REV_GPR", itemName: "In scope", amount: 100_000 });
		await repo.createDetailItem(otherPeriod.periodId, { detailType: "Rent_Roll_Tenant", targetLineItemCode: "REV_GPR", itemName: "Out of scope", amount: 200_000 });

		const items = await repo.getDetailItemsForPeriods([period.periodId]);
		expect(items).toHaveLength(1);
		expect(items[0].itemName).toBe("In scope");
	});

	it("deleteDetailItem permanently removes exactly that item and no others", async () => {
		const { repo, period } = await createTestPeriod();
		const keep = await repo.createDetailItem(period.periodId, { detailType: "Rent_Roll_Tenant", targetLineItemCode: "REV_GPR", itemName: "Keep Me", amount: 100_000 });
		const remove = await repo.createDetailItem(period.periodId, { detailType: "Rent_Roll_Tenant", targetLineItemCode: "REV_GPR", itemName: "Remove Me", amount: 200_000 });

		await repo.deleteDetailItem(remove.detailItemId);

		const items = await repo.getDetailItemsForPeriods([period.periodId]);
		expect(items).toHaveLength(1);
		expect(items[0].detailItemId).toBe(keep.detailItemId);
	});

	it("updateDetailItem changes only the given fields, leaving everything else untouched", async () => {
		const { repo, period } = await createTestPeriod();
		const created = await repo.createDetailItem(period.periodId, {
			detailType: "Rent_Roll_Tenant",
			targetLineItemCode: "REV_GPR",
			itemName: "Acme Retail LLC",
			amount: 120_000,
			detail1: "Suite 100",
			detail2: "5,000 sq ft",
			detail3: "2028-12-31",
		});

		const updated = await repo.updateDetailItem(created.detailItemId, { amount: 150_000 });

		expect(updated.detailItemId).toBe(created.detailItemId);
		expect(updated.amount).toBe(150_000);
		expect(updated.itemName).toBe("Acme Retail LLC");
		expect(updated.detail1).toBe("Suite 100");
		expect(updated.detail2).toBe("5,000 sq ft");
		expect(updated.detail3).toBe("2028-12-31");
		expect(updated.detailType).toBe("Rent_Roll_Tenant");
		expect(updated.targetLineItemCode).toBe("REV_GPR");

		const [reloaded] = await repo.getDetailItemsForPeriods([period.periodId]);
		expect(reloaded.amount).toBe(150_000);
	});

	it("updateDetailItem can update multiple fields in one call", async () => {
		const { repo, period } = await createTestPeriod();
		const created = await repo.createDetailItem(period.periodId, { detailType: "Rent_Roll_Tenant", targetLineItemCode: "REV_GPR", itemName: "Old Name", amount: 100_000 });

		const updated = await repo.updateDetailItem(created.detailItemId, { itemName: "New Name", amount: 110_000, detail1: "Suite 200" });

		expect(updated.itemName).toBe("New Name");
		expect(updated.amount).toBe(110_000);
		expect(updated.detail1).toBe("Suite 200");
	});

	it("updateDetailItem throws for an unknown detailItemId rather than silently no-op'ing", async () => {
		const { repo } = await createTestPeriod();
		await expect(repo.updateDetailItem("a3ZMOCK00000000AAA", { amount: 1 })).rejects.toThrow();
	});

	it("deletePeriod cascades to its detail items (master-detail), mirroring the existing line-value cascade", async () => {
		const { repo, period } = await createTestPeriod();
		await repo.createDetailItem(period.periodId, { detailType: "Rent_Roll_Tenant", targetLineItemCode: "REV_GPR", itemName: "Cascades Away", amount: 100_000 });

		await repo.deletePeriod(period.periodId);

		const items = await repo.getDetailItemsForPeriods([period.periodId]);
		expect(items).toHaveLength(0);
	});

	it("an HNW_Holding item correctly round-trips a PFS_INVESTMENTS target distinct from PFS_REAL_ESTATE", async () => {
		const repo = new MockFinancialSpreadRepository();
		const contactId = "003MOCK000000099AAA";
		const spread = await repo.createSpread({ objectApiName: "Contact", recordId: contactId }, { label: "Test Guarantor Spread", statementCategory: "Guarantor" });
		const period = await repo.createPeriod(spread.spreadId, { label: "Current", endDate: "2026-12-31", periodType: "Historical", sequence: 1 });

		await repo.createDetailItem(period.periodId, { detailType: "HNW_Holding", targetLineItemCode: "PFS_REAL_ESTATE", itemName: "Primary Residence", amount: 500_000 });
		await repo.createDetailItem(period.periodId, { detailType: "HNW_Holding", targetLineItemCode: "PFS_INVESTMENTS", itemName: "Brokerage", amount: 200_000 });

		const items = await repo.getDetailItemsForPeriods([period.periodId]);
		const realEstate = items.filter((i) => i.targetLineItemCode === "PFS_REAL_ESTATE");
		const investments = items.filter((i) => i.targetLineItemCode === "PFS_INVESTMENTS");
		expect(realEstate).toHaveLength(1);
		expect(investments).toHaveLength(1);
		expect(realEstate[0].amount).toBe(500_000);
		expect(investments[0].amount).toBe(200_000);
	});
});

describe("MockFinancialSpreadRepository: linked Asset integration", () => {
	it("seeds an ABL NOLV Waterfall demo spread with a linked Asset for the first Account", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 3 });
		const demoAccount = repo.accounts[0];

		const spreads = await repo.listSpreadsForSubject({ objectApiName: "Account", recordId: demoAccount.id });
		const ablSpread = spreads.find((s) => s.statementCategory === "Asset_Based_Lending");
		expect(ablSpread).toBeDefined();
		expect(ablSpread?.label).toContain("ABL NOLV Waterfall");
	});

	it("getLinkedAsset returns the linked Asset for an ABL spread with one linked", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 1 });
		const demoAccount = repo.accounts[0];

		const spreads = await repo.listSpreadsForSubject({ objectApiName: "Account", recordId: demoAccount.id });
		const ablSpread = spreads.find((s) => s.statementCategory === "Asset_Based_Lending");
		expect(ablSpread).toBeDefined();

		const asset = await repo.getLinkedAsset(ablSpread!.spreadId);
		expect(asset).not.toBeNull();
		expect(asset?.assetId).toBeDefined();
		expect(asset?.name).toBeDefined();
		expect(typeof asset?.name).toBe("string");
		expect(asset?.fields?.Status).not.toBeUndefined();
	});

	it("getLinkedAsset returns null for a spread with no linked Asset", async () => {
		const repo = new MockFinancialSpreadRepository({ accountCount: 1 });
		const account = repo.accounts[0];

		const newSpread = await repo.createSpread({ objectApiName: "Account", recordId: account.id }, { label: "No Asset", statementCategory: "Business" });
		const asset = await repo.getLinkedAsset(newSpread.spreadId);
		expect(asset).toBeNull();
	});

	it("getLinkedAsset returns null for a non-existent spread", async () => {
		const repo = new MockFinancialSpreadRepository();
		const asset = await repo.getLinkedAsset("__does_not_exist__");
		expect(asset).toBeNull();
	});
});
