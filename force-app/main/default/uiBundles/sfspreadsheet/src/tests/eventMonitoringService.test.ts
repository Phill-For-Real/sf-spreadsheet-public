import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getEventLogs, getEventLogPayload, EventLogNotFoundError } from "../data/eventMonitoringService";

// Mock the @salesforce/sdk-data module
vi.mock("@salesforce/sdk-data", () => ({
	createDataSDK: vi.fn(),
}));

import { createDataSDK } from "@salesforce/sdk-data";

describe("eventMonitoringService", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe("getEventLogs", () => {
		it("should fetch the event log summary list successfully", async () => {
			const mockData = [
				{ id: "0AT1", eventType: "ApiEvent", logDate: "2026-10-28", logFileLength: 1024 },
				{ id: "0AT2", eventType: "ReportExport", logDate: "2026-10-29", logFileLength: 2048 },
			];

			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				json: () => Promise.resolve(mockData),
			});

			const mockSdk = { fetch: mockFetch };
			(createDataSDK as any).mockResolvedValue(mockSdk);

			const result = await getEventLogs();

			expect(result).toEqual(mockData);
			expect(mockFetch).toHaveBeenCalledWith("/services/apexrest/EventMonitoring");
		});

		it("should return an empty array when the org has no event logs", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				json: () => Promise.resolve([]),
			});

			const mockSdk = { fetch: mockFetch };
			(createDataSDK as any).mockResolvedValue(mockSdk);

			const result = await getEventLogs();

			expect(result).toEqual([]);
		});

		it("should throw an error when the response is not ok", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: false,
				status: 403,
			});

			const mockSdk = { fetch: mockFetch };
			(createDataSDK as any).mockResolvedValue(mockSdk);

			await expect(getEventLogs()).rejects.toThrow("Event Monitoring request failed: 403");
		});

		it("should throw an error when there is no response", async () => {
			const mockFetch = vi.fn().mockResolvedValue(null);

			const mockSdk = { fetch: mockFetch };
			(createDataSDK as any).mockResolvedValue(mockSdk);

			await expect(getEventLogs()).rejects.toThrow("Event Monitoring request failed: no response");
		});

		it("should throw an error when fetch is undefined", async () => {
			const mockSdk = { fetch: undefined };
			(createDataSDK as any).mockResolvedValue(mockSdk);

			await expect(getEventLogs()).rejects.toThrow("Event Monitoring request failed: no response");
		});
	});

	describe("getEventLogPayload", () => {
		it("should fetch a single log payload successfully, URL-encoding the id", async () => {
			const mockData = {
				id: "0AT1",
				eventType: "ApiEvent",
				fieldNames: "EVENT_TYPE,TIMESTAMP,RUN_TIME",
				csvContent: "EVENT_TYPE,TIMESTAMP,RUN_TIME\nApiEvent,20261028,100",
			};

			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				json: () => Promise.resolve(mockData),
			});

			const mockSdk = { fetch: mockFetch };
			(createDataSDK as any).mockResolvedValue(mockSdk);

			const result = await getEventLogPayload("0AT1");

			expect(result).toEqual(mockData);
			expect(mockFetch).toHaveBeenCalledWith("/services/apexrest/EventMonitoring?mode=log&id=0AT1");
		});

		it("should throw an error when the response is not ok", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: false,
				status: 500,
				json: () => Promise.reject(new Error("no body")),
			});

			const mockSdk = { fetch: mockFetch };
			(createDataSDK as any).mockResolvedValue(mockSdk);

			await expect(getEventLogPayload("0AT1")).rejects.toThrow("Event Monitoring log request failed: 500");
		});

		it("should surface the server's own error message when the response body has one", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: false,
				status: 502,
				json: () => Promise.resolve({ error: "Could not retrieve this log's content: 502" }),
			});

			const mockSdk = { fetch: mockFetch };
			(createDataSDK as any).mockResolvedValue(mockSdk);

			await expect(getEventLogPayload("0AT1")).rejects.toThrow("Could not retrieve this log's content: 502");
		});

		it("should throw EventLogNotFoundError (not a generic Error) on a 404, so the UI can show a calm message instead of an error alert", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: false,
				status: 404,
				json: () =>
					Promise.resolve({
						error: "No EventLogFile found for id 0AT1. It may have rotated out of retention since the log list was loaded — refresh the list and try again.",
					}),
			});

			const mockSdk = { fetch: mockFetch };
			(createDataSDK as any).mockResolvedValue(mockSdk);

			await expect(getEventLogPayload("0AT1")).rejects.toBeInstanceOf(EventLogNotFoundError);
			await expect(getEventLogPayload("0AT1")).rejects.toThrow("rotated out of retention");
		});

		it("should throw EventLogNotFoundError with a sensible default message on a 404 with no parseable body", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: false,
				status: 404,
				json: () => Promise.reject(new Error("no body")),
			});

			const mockSdk = { fetch: mockFetch };
			(createDataSDK as any).mockResolvedValue(mockSdk);

			await expect(getEventLogPayload("0AT1")).rejects.toBeInstanceOf(EventLogNotFoundError);
			await expect(getEventLogPayload("0AT1")).rejects.toThrow("no longer available");
		});

		it("should throw an error when there is no response", async () => {
			const mockFetch = vi.fn().mockResolvedValue(null);

			const mockSdk = { fetch: mockFetch };
			(createDataSDK as any).mockResolvedValue(mockSdk);

			await expect(getEventLogPayload("0AT1")).rejects.toThrow("Event Monitoring log request failed: no response");
		});

		it("should throw an error when fetch is undefined", async () => {
			const mockSdk = { fetch: undefined };
			(createDataSDK as any).mockResolvedValue(mockSdk);

			await expect(getEventLogPayload("0AT1")).rejects.toThrow("Event Monitoring log request failed: no response");
		});
	});
});
