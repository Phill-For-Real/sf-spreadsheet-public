import { describe, expect, it } from "vitest";
import { narrowStatementTypesByCategory } from "../data/financialSpread/statementTypeNarrowing";

const ALL_ACCOUNT_TYPES = ["IncomeStatement", "BalanceSheet", "KeyRatios", "LBO_CashFlow", "LBO_DebtSchedule", "LBO_ReturnsWaterfall", "BorrowingBaseCertificate"];
const ALL_LOCATION_TYPES = ["CRE_NOI_Statement", "KeyRatios", "CRE_Construction_Drawdown"];

describe("narrowStatementTypesByCategory", () => {
	it("narrows an Account/Business spread to Income Statement, Balance Sheet, and Key Ratios only", () => {
		expect(narrowStatementTypesByCategory(ALL_ACCOUNT_TYPES, "Account", "Business")).toEqual(["IncomeStatement", "BalanceSheet", "KeyRatios"]);
	});

	it("narrows an Account/Leveraged_Buyout spread to only the 3 LBO statement types", () => {
		expect(narrowStatementTypesByCategory(ALL_ACCOUNT_TYPES, "Account", "Leveraged_Buyout")).toEqual(["LBO_CashFlow", "LBO_DebtSchedule", "LBO_ReturnsWaterfall"]);
	});

	it("narrows an Account/Asset_Based_Lending spread to only Borrowing Base Certificate (Key Ratios dropped — none of its formulas apply)", () => {
		expect(narrowStatementTypesByCategory(ALL_ACCOUNT_TYPES, "Account", "Asset_Based_Lending")).toEqual(["BorrowingBaseCertificate"]);
	});

	it("falls back to Business for an unrecognized Account category", () => {
		expect(narrowStatementTypesByCategory(ALL_ACCOUNT_TYPES, "Account", "SomeFutureCategory")).toEqual(["IncomeStatement", "BalanceSheet", "KeyRatios"]);
	});

	it("narrows a Location/CRE_NOI spread to CRE_NOI_Statement plus Key Ratios", () => {
		expect(narrowStatementTypesByCategory(ALL_LOCATION_TYPES, "Location", "CRE_NOI")).toEqual(["CRE_NOI_Statement", "KeyRatios"]);
	});

	it("narrows a Location/CRE_Construction_Drawdown spread to only the drawdown statement (Key Ratios dropped — no NOI exists yet)", () => {
		expect(narrowStatementTypesByCategory(ALL_LOCATION_TYPES, "Location", "CRE_Construction_Drawdown")).toEqual(["CRE_Construction_Drawdown"]);
	});

	it("falls back to CRE_NOI for an unrecognized Location category", () => {
		expect(narrowStatementTypesByCategory(ALL_LOCATION_TYPES, "Location", "SomeFutureCategory")).toEqual(["CRE_NOI_Statement", "KeyRatios"]);
	});

	it("narrows a Contact/Guarantor spread to only Personal Financial Statement (Key Ratios dropped — none of its formulas reference PFS codes)", () => {
		const contactTypes = ["PersonalFinancialStatement", "KeyRatios"];
		expect(narrowStatementTypesByCategory(contactTypes, "Contact", "Guarantor")).toEqual(["PersonalFinancialStatement"]);
	});

	it("falls back to Guarantor for an unrecognized Contact category", () => {
		const contactTypes = ["PersonalFinancialStatement", "KeyRatios"];
		expect(narrowStatementTypesByCategory(contactTypes, "Contact", "SomeFutureCategory")).toEqual(["PersonalFinancialStatement"]);
	});
});
