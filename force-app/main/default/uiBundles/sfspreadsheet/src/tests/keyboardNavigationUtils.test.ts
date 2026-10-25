import { describe, it, expect } from "vitest";
import type { FinancialGridRowData } from "../components/FinancialStatementGrid/financialGridColumnBuilder";
import type { Period } from "../types/financialSpread";
import {
	isRowEditable,
	findNextEditableRowDown,
	findNextEditableRowUp,
	normalizeRange,
	rangeToPositions,
	gridToTsv,
	tsvToGrid,
	isTypeToEditKey,
} from "../hooks/keyboardNavigationUtils";

describe("keyboardNavigationUtils", () => {
	const createRow = (overrides: Partial<FinancialGridRowData> = {}): FinancialGridRowData => ({
		code: "TEST",
		label: "Test Row",
		rowType: "LineItem",
		indentLevel: 0,
		sortOrder: 0,
		isCalculated: false,
		isEditable: true,
		formula: null,
		statementType: "IncomeStatement",
		...overrides,
	});

	const createPeriod = (overrides: Partial<Period> = {}): Period => ({
		periodId: "P1",
		label: "2024-01",
		sequence: 1,
		periodType: "Historical",
		spreadId: "S1",
		endDate: "2024-01-31",
		scenario: "Base",
		...overrides,
	});

	describe("isRowEditable", () => {
		it("returns true for a standard editable LineItem row", () => {
			const row = createRow();
			const period = createPeriod();
			expect(isRowEditable(row, period)).toBe(true);
		});

		it("returns false for a SectionHeader row", () => {
			const row = createRow({ rowType: "SectionHeader" });
			const period = createPeriod();
			expect(isRowEditable(row, period)).toBe(false);
		});

		it("returns false for a calculated row (Subtotal/Total)", () => {
			const row = createRow({ isCalculated: true });
			const period = createPeriod();
			expect(isRowEditable(row, period)).toBe(false);
		});

		it("returns false for a row marked non-editable", () => {
			const row = createRow({ isEditable: false });
			const period = createPeriod();
			expect(isRowEditable(row, period)).toBe(false);
		});

		it("returns false for a row with no data", () => {
			const period = createPeriod();
			expect(isRowEditable(undefined, period)).toBe(false);
		});

		it("returns false for a projected period driving a projection-driven row", () => {
			const row = createRow({ code: "REVENUE" });
			const period = createPeriod({ periodType: "Projected" });
			expect(isRowEditable(row, period)).toBe(false);
		});

		it("returns true for a projected period with a non-driven row", () => {
			const row = createRow({ code: "OTHER_LINE_ITEM" });
			const period = createPeriod({ periodType: "Projected" });
			expect(isRowEditable(row, period)).toBe(true);
		});
	});

	describe("findNextEditableRowDown", () => {
		it("finds the next editable row below", () => {
			const rows = [
				createRow({ code: "R1", sortOrder: 0 }),
				createRow({ code: "R2", sortOrder: 1, isCalculated: true }), // Skip (calculated)
				createRow({ code: "R3", sortOrder: 2 }),
			];
			const period = createPeriod();
			const result = findNextEditableRowDown(0, rows, period);
			expect(result).toBe(2); // Skip index 1 (calculated), find 2
		});

		it("returns null when no editable row exists below", () => {
			const rows = [
				createRow({ code: "R1", sortOrder: 0 }),
				createRow({ code: "R2", sortOrder: 1, isCalculated: true }),
			];
			const period = createPeriod();
			const result = findNextEditableRowDown(1, rows, period);
			expect(result).toBe(null);
		});

		it("skips section headers and totals", () => {
			const rows = [
				createRow({ code: "R1", sortOrder: 0 }),
				createRow({ code: "HEADER", sortOrder: 1, rowType: "SectionHeader" }),
				createRow({ code: "R2", sortOrder: 2 }),
			];
			const period = createPeriod();
			const result = findNextEditableRowDown(0, rows, period);
			expect(result).toBe(2);
		});
	});

	describe("findNextEditableRowUp", () => {
		it("finds the next editable row above", () => {
			const rows = [
				createRow({ code: "R1", sortOrder: 0 }),
				createRow({ code: "R2", sortOrder: 1, isCalculated: true }),
				createRow({ code: "R3", sortOrder: 2 }),
			];
			const period = createPeriod();
			const result = findNextEditableRowUp(2, rows, period);
			expect(result).toBe(0); // Skip index 1 (calculated), find 0
		});

		it("returns null when no editable row exists above", () => {
			const rows = [
				createRow({ code: "R1", sortOrder: 0, isCalculated: true }),
				createRow({ code: "R2", sortOrder: 1 }),
			];
			const period = createPeriod();
			const result = findNextEditableRowUp(1, rows, period);
			expect(result).toBe(null);
		});
	});

	describe("normalizeRange", () => {
		it("normalizes a range with proper row and column ordering", () => {
			const range = {
				startRowIndex: 2,
				endRowIndex: 0,
				startColId: "COL2",
				endColId: "COL0",
			};
			const periodIds = ["COL0", "COL1", "COL2"];
			const result = normalizeRange(range, periodIds);
			expect(result.startRowIndex).toBe(0);
			expect(result.endRowIndex).toBe(2);
			expect(result.startColId).toBe("COL0");
			expect(result.endColId).toBe("COL2");
		});

		it("handles already-normalized ranges", () => {
			const range = {
				startRowIndex: 0,
				endRowIndex: 2,
				startColId: "COL0",
				endColId: "COL2",
			};
			const periodIds = ["COL0", "COL1", "COL2"];
			const result = normalizeRange(range, periodIds);
			expect(result).toEqual(range);
		});
	});

	describe("rangeToPositions", () => {
		it("converts a range to individual cell positions", () => {
			const range = {
				startRowIndex: 0,
				endRowIndex: 1,
				startColId: "COL0",
				endColId: "COL1",
			};
			const periodIds = ["COL0", "COL1", "COL2"];
			const result = rangeToPositions(range, periodIds);

			expect(result).toHaveLength(4);
			expect(result).toContainEqual({ rowIndex: 0, colId: "COL0" });
			expect(result).toContainEqual({ rowIndex: 0, colId: "COL1" });
			expect(result).toContainEqual({ rowIndex: 1, colId: "COL0" });
			expect(result).toContainEqual({ rowIndex: 1, colId: "COL1" });
		});

		it("handles single-cell ranges", () => {
			const range = {
				startRowIndex: 0,
				endRowIndex: 0,
				startColId: "COL0",
				endColId: "COL0",
			};
			const periodIds = ["COL0", "COL1", "COL2"];
			const result = rangeToPositions(range, periodIds);

			expect(result).toHaveLength(1);
			expect(result[0]).toEqual({ rowIndex: 0, colId: "COL0" });
		});
	});

	describe("gridToTsv", () => {
		it("converts grid positions to TSV", () => {
			const positions = [
				{ rowIndex: 0, colId: "P1" },
				{ rowIndex: 0, colId: "P2" },
				{ rowIndex: 1, colId: "P1" },
				{ rowIndex: 1, colId: "P2" },
			];
			const rows = [createRow({ code: "R1" }), createRow({ code: "R2" })];
			const periods = [
				createPeriod({ periodId: "P1", label: "2024-01" }),
				createPeriod({ periodId: "P2", label: "2024-02" }),
			];
			const getCellValue = (row: FinancialGridRowData, period: Period) =>
				row.code === "R1" && period.periodId === "P1"
					? "100"
					: row.code === "R1" && period.periodId === "P2"
						? "200"
						: "0";

			const result = gridToTsv(positions, rows, periods, getCellValue);
			expect(result).toBe("100\t200\n0\t0");
		});
	});

	describe("tsvToGrid", () => {
		it("parses TSV data back to a 2D grid", () => {
			const tsv = "100\t200\n300\t400";
			const result = tsvToGrid(tsv);
			expect(result).toEqual([
				["100", "200"],
				["300", "400"],
			]);
		});

		it("handles escaped tabs and newlines", () => {
			const tsv = "100\\t200\t300\\n400";
			const result = tsvToGrid(tsv);
			expect(result).toEqual([["100\t200", "300\n400"]]);
		});

		it("handles single-row TSV", () => {
			const tsv = "100\t200\t300";
			const result = tsvToGrid(tsv);
			expect(result).toEqual([["100", "200", "300"]]);
		});
	});

	describe("isTypeToEditKey", () => {
		it("returns true for alphanumeric keys", () => {
			const event = new KeyboardEvent("keydown", { key: "A" });
			expect(isTypeToEditKey(event)).toBe(true);
		});

		it("returns true for digits", () => {
			const event = new KeyboardEvent("keydown", { key: "5" });
			expect(isTypeToEditKey(event)).toBe(true);
		});

		it("returns true for minus and decimal point", () => {
			expect(isTypeToEditKey(new KeyboardEvent("keydown", { key: "-" }))).toBe(true);
			expect(isTypeToEditKey(new KeyboardEvent("keydown", { key: "." }))).toBe(true);
		});

		it("returns false for special keys with modifiers", () => {
			const event = new KeyboardEvent("keydown", { key: "A", ctrlKey: true });
			expect(isTypeToEditKey(event)).toBe(false);
		});

		it("returns false for non-alphanumeric keys", () => {
			expect(isTypeToEditKey(new KeyboardEvent("keydown", { key: "Enter" }))).toBe(false);
			expect(isTypeToEditKey(new KeyboardEvent("keydown", { key: "Tab" }))).toBe(false);
			expect(isTypeToEditKey(new KeyboardEvent("keydown", { key: "!" }))).toBe(false);
		});
	});
});
