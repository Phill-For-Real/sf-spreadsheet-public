/**
 * Mock mode is a development-only convenience, never a production fallback.
 * It activates only when explicitly requested via `?mock=1` in the URL or
 * the `VITE_SPREADSHEET_MOCK_MODE=1` build-time env var, AND the build is
 * not a production build (`import.meta.env.PROD` is false, i.e. `vite dev`
 * or `vite preview` of a dev build) — so a stray query param can never
 * silently flip a deployed production UIBundle into mock mode. See
 * `components/layout/MockModeBanner.tsx` for the visible on-screen indicator
 * required whenever this is active.
 */
export function isMockModeActive(): boolean {
	if (import.meta.env.PROD) return false;

	const envFlag = import.meta.env.VITE_SPREADSHEET_MOCK_MODE === "1";
	const urlFlag = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("mock") === "1";

	return envFlag || urlFlag;
}
