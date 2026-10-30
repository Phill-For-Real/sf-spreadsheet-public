import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getSetupAuditTrail } from "../data/setupAuditTrailService";

// Mock the @salesforce/sdk-data module
vi.mock("@salesforce/sdk-data", () => ({
	createDataSDK: vi.fn(),
}));

import { createDataSDK } from "@salesforce/sdk-data";

describe("setupAuditTrailService", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("should fetch Setup Audit Trail records successfully", async () => {
		const mockData = [
			{
				id: "001",
				createdDate: "2026-10-30T10:00:00.000Z",
				createdByName: "Admin User",
				action: "Create",
				section: "Manage Users",
				display: "Created user: testuser@example.com",
				delegateUser: null,
			},
			{
				id: "002",
				createdDate: "2026-10-29T15:30:00.000Z",
				createdByName: "Platform Admin",
				action: "Update",
				section: "Security",
				display: "Updated password policy",
				delegateUser: "Delegate User",
			},
		];

		const mockFetch = vi.fn().mockResolvedValue({
			ok: true,
			json: () => Promise.resolve(mockData),
		});

		const mockSdk = {
			fetch: mockFetch,
		};

		(createDataSDK as any).mockResolvedValue(mockSdk);

		const result = await getSetupAuditTrail();

		expect(result).toEqual(mockData);
		expect(mockFetch).toHaveBeenCalledWith("/services/apexrest/SetupAuditTrail");
	});

	it("should throw an error when the response is not ok", async () => {
		const mockFetch = vi.fn().mockResolvedValue({
			ok: false,
			status: 403,
		});

		const mockSdk = {
			fetch: mockFetch,
		};

		(createDataSDK as any).mockResolvedValue(mockSdk);

		await expect(getSetupAuditTrail()).rejects.toThrow(
			"Setup Audit Trail request failed: 403",
		);
	});

	it("should throw an error when there is no response", async () => {
		const mockFetch = vi.fn().mockResolvedValue(null);

		const mockSdk = {
			fetch: mockFetch,
		};

		(createDataSDK as any).mockResolvedValue(mockSdk);

		await expect(getSetupAuditTrail()).rejects.toThrow(
			"Setup Audit Trail request failed: no response",
		);
	});

	it("should throw an error when fetch is undefined", async () => {
		const mockSdk = {
			fetch: undefined,
		};

		(createDataSDK as any).mockResolvedValue(mockSdk);

		await expect(getSetupAuditTrail()).rejects.toThrow(
			"Setup Audit Trail request failed: no response",
		);
	});
});
