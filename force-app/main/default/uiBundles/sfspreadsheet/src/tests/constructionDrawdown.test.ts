import { describe, expect, it } from "vitest";
import { calculateCumulativeDrawPaid, type ConstructionDrawItem } from "../editing/constructionDrawdown";

function drawItem(overrides: Partial<ConstructionDrawItem> = {}): ConstructionDrawItem {
	return {
		periodId: "period-1",
		costCode: "HC_SITE",
		drawPaid: 0,
		paymentDate: null,
		drawApproved: 0,
		...overrides,
	};
}

describe("calculateCumulativeDrawPaid", () => {
	it("AT-030's literal gate: prior funded 100, current approved 50, current paid 0 — cumulative paid remains 100, not 150", () => {
		const periodSequenceById = new Map([
			["period-prior", 1],
			["period-current", 2],
		]);
		const drawItems: ConstructionDrawItem[] = [
			drawItem({ periodId: "period-prior", drawPaid: 100, paymentDate: "2024-01-31", drawApproved: 100 }),
			// This period: approved 50, but NOT yet paid (paymentDate null, drawPaid 0) —
			// the exact shape AT-030 specifies.
			drawItem({ periodId: "period-current", drawPaid: 0, paymentDate: null, drawApproved: 50 }),
		];

		const result = calculateCumulativeDrawPaid(drawItems, "period-current", periodSequenceById);

		expect(result).toBe(100);
	});

	it("counts a paid draw in the period it was actually paid, once that period arrives", () => {
		const periodSequenceById = new Map([
			["period-prior", 1],
			["period-current", 2],
		]);
		const drawItems: ConstructionDrawItem[] = [
			drawItem({ periodId: "period-prior", drawPaid: 100, paymentDate: "2024-01-31" }),
			drawItem({ periodId: "period-current", drawPaid: 50, paymentDate: "2024-02-28" }),
		];

		const result = calculateCumulativeDrawPaid(drawItems, "period-current", periodSequenceById);

		expect(result).toBe(150);
	});

	it("never counts an item with a null paymentDate, regardless of drawPaid — approval/entry error should not silently inflate the total", () => {
		const periodSequenceById = new Map([["period-current", 1]]);
		const drawItems: ConstructionDrawItem[] = [drawItem({ periodId: "period-current", drawPaid: 999, paymentDate: null })];

		const result = calculateCumulativeDrawPaid(drawItems, "period-current", periodSequenceById);

		expect(result).toBe(0);
	});

	it("sums across multiple cost codes within the same period — CUMUL_DRAW is a spread-level total, not scoped to one cost code", () => {
		const periodSequenceById = new Map([["period-current", 1]]);
		const drawItems: ConstructionDrawItem[] = [
			drawItem({ periodId: "period-current", costCode: "HC_SITE", drawPaid: 30, paymentDate: "2024-01-15" }),
			drawItem({ periodId: "period-current", costCode: "SC_ARCH", drawPaid: 20, paymentDate: "2024-01-20" }),
		];

		const result = calculateCumulativeDrawPaid(drawItems, "period-current", periodSequenceById);

		expect(result).toBe(50);
	});

	it("excludes a later period's paid draw from an earlier period's cumulative total — a roll-forward must not look ahead", () => {
		const periodSequenceById = new Map([
			["period-1", 1],
			["period-2", 2],
		]);
		const drawItems: ConstructionDrawItem[] = [
			drawItem({ periodId: "period-1", drawPaid: 40, paymentDate: "2024-01-31" }),
			drawItem({ periodId: "period-2", drawPaid: 60, paymentDate: "2024-02-28" }),
		];

		const result = calculateCumulativeDrawPaid(drawItems, "period-1", periodSequenceById);

		expect(result).toBe(40);
	});

	it("returns 0 for an unrecognized period id rather than throwing or summing everything", () => {
		const periodSequenceById = new Map([["period-1", 1]]);
		const drawItems: ConstructionDrawItem[] = [drawItem({ periodId: "period-1", drawPaid: 999, paymentDate: "2024-01-31" })];

		const result = calculateCumulativeDrawPaid(drawItems, "period-unknown", periodSequenceById);

		expect(result).toBe(0);
	});

	it("returns 0 for an empty draw-item list (a period with no Construction_Draw_Item__c rows yet)", () => {
		const periodSequenceById = new Map([["period-1", 1]]);
		expect(calculateCumulativeDrawPaid([], "period-1", periodSequenceById)).toBe(0);
	});
});
