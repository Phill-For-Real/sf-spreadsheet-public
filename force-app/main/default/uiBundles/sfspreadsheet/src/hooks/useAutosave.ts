import { useCallback, useEffect, useRef, useState } from "react";

export type AutosaveStatus = "idle" | "pending" | "saving" | "success" | "error";

const DEFAULT_DELAY_MS = 800;

export interface AutosaveOutcome {
	successes: unknown[];
	failures: unknown[];
}

export interface UseAutosaveOptions {
	/** Current count of unsaved cells/records — re-arms the debounce timer whenever this increases. */
	draftCount: number;
	/** Saves every currently-dirty cell in one batch (e.g. `saveChanges`/`saveFinancialChanges`), reading a live snapshot of drafts at call time. */
	save: () => Promise<AutosaveOutcome>;
	delayMs?: number;
}

export interface UseAutosaveResult {
	status: AutosaveStatus;
	message?: string;
	/** Saves immediately, bypassing the debounce timer — for "about to navigate away" call sites. Best-effort: does not block the caller on the result. */
	flushNow: () => void;
}

/**
 * Debounces `save()` so edits persist automatically ~`delayMs` after the
 * user stops typing, instead of requiring a manual "Save Changes" click.
 * Shared by both grid domains (flat object grids and financial spreading
 * grids) since both already expose a batch-save coordinator
 * (`editing/saveCoordinator.ts`, `editing/financialSaveCoordinator.ts`)
 * that reads a live snapshot of the draft store at call time — autosave
 * only needed a debounce trigger layered on top, not a save-path rewrite.
 *
 * Guards against overlapping saves: if `save()` is still in flight when
 * the timer fires again (or `flushNow()` is called), the new trigger
 * re-schedules itself a short interval later rather than firing a second
 * concurrent `save()` call, since a concurrent call would read an
 * overlapping draft snapshot and could double-send the same cell.
 *
 * `save` and `runSave` are kept in refs, written from `useEffect` (never
 * during render) and read from the `setTimeout` callbacks, so the
 * self-rescheduling retry below can call "the latest runSave" without
 * referencing a not-yet-declared `const` or mutating a ref mid-render.
 */
export function useAutosave({ draftCount, save, delayMs = DEFAULT_DELAY_MS }: UseAutosaveOptions): UseAutosaveResult {
	const [status, setStatus] = useState<AutosaveStatus>("idle");
	const [message, setMessage] = useState<string | undefined>(undefined);

	const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	const isSavingRef = useRef(false);
	const saveRef = useRef(save);
	const runSaveRef = useRef<() => void>(() => {});
	const previousDraftCountRef = useRef(draftCount);

	useEffect(() => {
		saveRef.current = save;
	}, [save]);

	const runSave = useCallback(() => {
		if (isSavingRef.current) {
			// A save is already in flight — try again shortly rather than
			// firing a second concurrent save against an overlapping draft
			// snapshot.
			timerRef.current = setTimeout(() => runSaveRef.current(), 100);
			return;
		}

		isSavingRef.current = true;
		setStatus("saving");
		setMessage(undefined);

		void saveRef
			.current()
			.then((outcome) => {
				if (outcome.failures.length === 0 && outcome.successes.length === 0) {
					// Nothing was actually dirty by the time the save ran (e.g.
					// the user reverted every pending edit back to its original
					// value before the timer fired) — stay quiet rather than
					// claiming anything was saved.
					setStatus("idle");
					setMessage(undefined);
					return;
				}
				if (outcome.failures.length === 0) {
					setStatus("success");
					setMessage("All changes saved");
				} else {
					setStatus("error");
					setMessage(`${outcome.failures.length} change${outcome.failures.length === 1 ? "" : "s"} failed to save`);
				}
			})
			.catch(() => {
				// `save()` is documented (`UseAutosaveOptions.save`) to resolve
				// with an AutosaveOutcome, but a thrown/rejected call (a network
				// drop, an unexpected SDK exception) was previously swallowed by
				// this `.then()`-only chain: `isSavingRef` would never reset,
				// permanently wedging every later cell edit's autosave in
				// "saving" forever (FS-26's "visible pending/saved/failed/
				// conflict states" requirement — a stuck spinner is none of
				// those, it is a silent hang). The user's draft is untouched
				// either way (this hook never clears drafts itself; the save
				// plan's own caller does that only after a confirmed success),
				// so the safe, honest signal here is the same "error" state a
				// reported per-cell failure gets, not a crash and not silence.
				setStatus("error");
				setMessage("Save failed unexpectedly. Your changes are preserved — try again.");
			})
			.finally(() => {
				isSavingRef.current = false;
			});
	}, []);

	useEffect(() => {
		runSaveRef.current = runSave;
	}, [runSave]);

	const flushNow = useCallback(() => {
		clearTimeout(timerRef.current);
		runSaveRef.current();
	}, []);

	useEffect(() => {
		const previous = previousDraftCountRef.current;
		previousDraftCountRef.current = draftCount;

		if (draftCount === 0) {
			clearTimeout(timerRef.current);
			return;
		}

		if (draftCount > previous) {
			setStatus("pending");
			clearTimeout(timerRef.current);
			timerRef.current = setTimeout(() => runSaveRef.current(), delayMs);
		}
	}, [draftCount, delayMs]);

	useEffect(() => () => clearTimeout(timerRef.current), []);

	return { status, message, flushNow };
}
