import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useAutosave, type AutosaveOutcome } from "../hooks/useAutosave";

describe("useAutosave", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("debounces: multiple rapid draftCount increases within the window result in exactly one save call", async () => {
		const save = vi.fn<() => Promise<AutosaveOutcome>>().mockResolvedValue({ successes: [1], failures: [] });
		const { rerender } = renderHook(({ draftCount }) => useAutosave({ draftCount, save, delayMs: 800 }), {
			initialProps: { draftCount: 0 },
		});

		rerender({ draftCount: 1 });
		await act(async () => {
			vi.advanceTimersByTime(300);
		});
		rerender({ draftCount: 2 });
		await act(async () => {
			vi.advanceTimersByTime(300);
		});
		rerender({ draftCount: 3 });

		expect(save).not.toHaveBeenCalled();

		await act(async () => {
			vi.advanceTimersByTime(800);
		});

		expect(save).toHaveBeenCalledTimes(1);
	});

	it("fires the save after the debounce window elapses from the last edit, and reports success status", async () => {
		const save = vi.fn<() => Promise<AutosaveOutcome>>().mockResolvedValue({ successes: [1], failures: [] });
		const { result, rerender } = renderHook(({ draftCount }) => useAutosave({ draftCount, save, delayMs: 800 }), {
			initialProps: { draftCount: 0 },
		});

		rerender({ draftCount: 1 });
		expect(result.current.status).toBe("pending");

		await act(async () => {
			vi.advanceTimersByTime(800);
		});

		expect(save).toHaveBeenCalledTimes(1);
		expect(result.current.status).toBe("success");
		expect(result.current.message).toBe("All changes saved");
	});

	it("reports an error status when the save reports failures", async () => {
		const save = vi.fn<() => Promise<AutosaveOutcome>>().mockResolvedValue({ successes: [], failures: [{ message: "nope" }] });
		const { result, rerender } = renderHook(({ draftCount }) => useAutosave({ draftCount, save, delayMs: 800 }), {
			initialProps: { draftCount: 0 },
		});

		rerender({ draftCount: 1 });
		await act(async () => {
			vi.advanceTimersByTime(800);
		});

		expect(result.current.status).toBe("error");
		expect(result.current.message).toContain("failed to save");
	});

	it("a save already in flight defers a concurrent trigger instead of calling save twice", async () => {
		let resolveFirst: (outcome: AutosaveOutcome) => void = () => {};
		const save = vi.fn<() => Promise<AutosaveOutcome>>().mockImplementation(
			() => new Promise((resolve) => { resolveFirst = resolve; }),
		);
		const { result, rerender } = renderHook(({ draftCount }) => useAutosave({ draftCount, save, delayMs: 800 }), {
			initialProps: { draftCount: 0 },
		});

		rerender({ draftCount: 1 });
		await act(async () => {
			vi.advanceTimersByTime(800);
		});
		expect(save).toHaveBeenCalledTimes(1);
		expect(result.current.status).toBe("saving");

		// A second edit arrives while the first save is still in flight.
		rerender({ draftCount: 2 });
		await act(async () => {
			vi.advanceTimersByTime(800);
		});
		// The debounced timer fired again, but since a save is already running,
		// it must not have launched a second concurrent save call.
		expect(save).toHaveBeenCalledTimes(1);

		await act(async () => {
			resolveFirst({ successes: [1], failures: [] });
			// The save's `.then(...).catch(...).finally(...)` chain needs
			// three microtask ticks to fully settle (one per chained
			// callback) before `isSavingRef` actually flips back to false.
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
			// The deferred retry re-schedules itself 100ms later (see
			// useAutosave.ts's runSave) — advance past that too.
			vi.advanceTimersByTime(200);
		});

		expect(save).toHaveBeenCalledTimes(2);
	});

	it("a save() that throws/rejects resolves to an error state instead of hanging in 'saving' forever (FS-26)", async () => {
		const save = vi.fn<() => Promise<AutosaveOutcome>>().mockRejectedValue(new Error("network dropped"));
		const { result, rerender } = renderHook(({ draftCount }) => useAutosave({ draftCount, save, delayMs: 800 }), {
			initialProps: { draftCount: 0 },
		});

		rerender({ draftCount: 1 });
		await act(async () => {
			vi.advanceTimersByTime(800);
			// Let the rejected promise's .then()/.catch()/.finally() chain settle.
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
		});

		expect(result.current.status).toBe("error");
		expect(result.current.message).toBeTruthy();
	});

	it("after a save() rejection, a later successful save is not blocked by a stuck in-flight flag", async () => {
		const save = vi
			.fn<() => Promise<AutosaveOutcome>>()
			.mockRejectedValueOnce(new Error("network dropped"))
			.mockResolvedValueOnce({ successes: [1], failures: [] });
		const { result, rerender } = renderHook(({ draftCount }) => useAutosave({ draftCount, save, delayMs: 800 }), {
			initialProps: { draftCount: 0 },
		});

		rerender({ draftCount: 1 });
		await act(async () => {
			vi.advanceTimersByTime(800);
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(result.current.status).toBe("error");

		rerender({ draftCount: 2 });
		await act(async () => {
			vi.advanceTimersByTime(800);
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
		});

		expect(save).toHaveBeenCalledTimes(2);
		expect(result.current.status).toBe("success");
	});

	it("flushNow saves immediately, bypassing the debounce timer", async () => {
		const save = vi.fn<() => Promise<AutosaveOutcome>>().mockResolvedValue({ successes: [1], failures: [] });
		const { result, rerender } = renderHook(({ draftCount }) => useAutosave({ draftCount, save, delayMs: 800 }), {
			initialProps: { draftCount: 0 },
		});

		rerender({ draftCount: 1 });
		expect(save).not.toHaveBeenCalled();

		await act(async () => {
			result.current.flushNow();
		});

		expect(save).toHaveBeenCalledTimes(1);
	});
});
