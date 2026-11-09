import { beforeEach, describe, expect, it } from "vitest";
import { FinancialLineValueRegistry } from "../editing/financialLineValueRegistry";

describe("FinancialLineValueRegistry: known-id tracking", () => {
	let registry: FinancialLineValueRegistry;

	beforeEach(() => {
		registry = new FinancialLineValueRegistry();
	});

	it("returns undefined for a cell with no known record yet", () => {
		expect(registry.get("period-1", "NET_REVENUE")).toBeUndefined();
	});

	it("returns the registered id for a known cell, scoped by both periodId and lineItemCode", () => {
		registry.set("period-1", "NET_REVENUE", "lv-1");

		expect(registry.get("period-1", "NET_REVENUE")).toBe("lv-1");
		expect(registry.get("period-1", "COGS")).toBeUndefined();
		expect(registry.get("period-2", "NET_REVENUE")).toBeUndefined();
	});

	it("clear() removes every known id", () => {
		registry.set("period-1", "NET_REVENUE", "lv-1");
		registry.clear();

		expect(registry.get("period-1", "NET_REVENUE")).toBeUndefined();
	});
});

describe("FinancialLineValueRegistry: Create idempotency (FS-26, NF-019)", () => {
	let registry: FinancialLineValueRegistry;

	beforeEach(() => {
		registry = new FinancialLineValueRegistry();
	});

	it("hasPendingCreate is false before any Create has been started for a cell", () => {
		expect(registry.hasPendingCreate("period-1", "NET_REVENUE")).toBe(false);
	});

	it("beginCreate marks the cell as having a pending Create", () => {
		registry.beginCreate("period-1", "NET_REVENUE");

		expect(registry.hasPendingCreate("period-1", "NET_REVENUE")).toBe(true);
	});

	it("beginCreate returns the SAME key on a second call for the same still-unresolved cell — the retry case", () => {
		const first = registry.beginCreate("period-1", "NET_REVENUE");
		const second = registry.beginCreate("period-1", "NET_REVENUE");

		expect(second).toBe(first);
	});

	it("beginCreate returns a DIFFERENT key for a different cell", () => {
		const a = registry.beginCreate("period-1", "NET_REVENUE");
		const b = registry.beginCreate("period-1", "COGS");

		expect(a).not.toBe(b);
	});

	it("resolveCreate clears the pending marker, so the cell is no longer reported as a retry", () => {
		registry.beginCreate("period-1", "NET_REVENUE");
		registry.resolveCreate("period-1", "NET_REVENUE");

		expect(registry.hasPendingCreate("period-1", "NET_REVENUE")).toBe(false);
	});

	it("after resolveCreate, a later beginCreate for the same cell mints a FRESH key, not the old one — a genuinely new edit should not inherit a stale retry key", () => {
		const first = registry.beginCreate("period-1", "NET_REVENUE");
		registry.resolveCreate("period-1", "NET_REVENUE");
		const second = registry.beginCreate("period-1", "NET_REVENUE");

		expect(second).not.toBe(first);
	});

	it("clear() also clears every pending Create marker", () => {
		registry.beginCreate("period-1", "NET_REVENUE");
		registry.clear();

		expect(registry.hasPendingCreate("period-1", "NET_REVENUE")).toBe(false);
	});

	it("a cell with a KNOWN id (already saved once) is never reported as having a pending Create, even if one was started before the id was known", () => {
		// Realistic ordering: beginCreate() fires before the network call: the
		// response comes back, set() records the real id, resolveCreate()
		// clears the marker — hasPendingCreate must reflect the end state.
		registry.beginCreate("period-1", "NET_REVENUE");
		registry.set("period-1", "NET_REVENUE", "lv-1");
		registry.resolveCreate("period-1", "NET_REVENUE");

		expect(registry.get("period-1", "NET_REVENUE")).toBe("lv-1");
		expect(registry.hasPendingCreate("period-1", "NET_REVENUE")).toBe(false);
	});
});
