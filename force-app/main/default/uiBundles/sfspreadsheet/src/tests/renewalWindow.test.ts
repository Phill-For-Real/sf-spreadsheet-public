import { describe, it, expect } from "vitest";
import { computeRenewalWindow } from "../editing/renewalWindow";

describe("computeRenewalWindow", () => {
	const today = new Date("2025-01-01");

	it("returns 'Expired' for a date in the past", () => {
		const window = computeRenewalWindow("2024-12-31", today);
		expect(window).toBe("Expired");
	});

	it("returns '0-30 days' for a date 10 days from now", () => {
		const window = computeRenewalWindow("2025-01-11", today);
		expect(window).toBe("0-30 days");
	});

	it("returns '0-30 days' for today exactly", () => {
		const window = computeRenewalWindow("2025-01-01", today);
		expect(window).toBe("0-30 days");
	});

	it("returns '0-30 days' for 30 days from now (inclusive boundary)", () => {
		const window = computeRenewalWindow("2025-01-31", today);
		expect(window).toBe("0-30 days");
	});

	it("returns '31-90 days' for 31 days from now", () => {
		const window = computeRenewalWindow("2025-02-01", today);
		expect(window).toBe("31-90 days");
	});

	it("returns '31-90 days' for a date 60 days from now", () => {
		const window = computeRenewalWindow("2025-03-02", today);
		expect(window).toBe("31-90 days");
	});

	it("returns '31-90 days' for 90 days from now (inclusive boundary)", () => {
		const window = computeRenewalWindow("2025-04-01", today);
		expect(window).toBe("31-90 days");
	});

	it("returns '91+ days' for 91 days from now", () => {
		const window = computeRenewalWindow("2025-04-03", today);
		expect(window).toBe("91+ days");
	});

	it("returns '91+ days' for a date 200 days from now", () => {
		const window = computeRenewalWindow("2025-08-19", today);
		expect(window).toBe("91+ days");
	});

	it("returns 'No End Date' for null endDate", () => {
		const window = computeRenewalWindow(null, today);
		expect(window).toBe("No End Date");
	});

	it("returns 'No End Date' for undefined endDate", () => {
		const window = computeRenewalWindow(undefined, today);
		expect(window).toBe("No End Date");
	});

	it("returns 'No End Date' for an invalid date string", () => {
		const window = computeRenewalWindow("not-a-date", today);
		expect(window).toBe("No End Date");
	});

	it("ignores time component and uses only the date", () => {
		const window1 = computeRenewalWindow("2025-01-11T23:59:59Z", today);
		const window2 = computeRenewalWindow("2025-01-11T00:00:00Z", today);
		expect(window1).toBe(window2);
		expect(window1).toBe("0-30 days");
	});
});
