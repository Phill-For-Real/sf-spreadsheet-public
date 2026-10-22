import { test, expect } from "@playwright/test";

/**
 * E2E journeys against the production build (served statically — see
 * playwright.config.ts). Mock mode is gated off whenever `import.meta.env.PROD`
 * is true (see data/repositories/createRepository.ts), which it always is in
 * a production build — so these tests exercise the app shell and navigation,
 * not live data editing. The full editing/save/undo journey is covered by
 * the Vitest + React Testing Library suite (src/tests/*.test.ts), which runs
 * against mock mode directly without needing a browser.
 */
test.describe("Spreadsheet Workbench navigation", () => {
	test("Home page links to the Spreadsheet Workbench", async ({ page }) => {
		await page.goto("/");
		const workbenchLink = page.getByRole("button", { name: "Open Spreadsheet Workbench" });
		await expect(workbenchLink).toBeVisible();
	});

	test("Workbench shell renders with object selector and does not silently enable mock mode", async ({ page }) => {
		await page.goto("/workbench/opportunities");
		await expect(page.getByRole("heading", { name: "Spreadsheet Workbench" })).toBeVisible();
		await expect(page.getByRole("navigation", { name: "Object selector" })).toBeVisible();
		await expect(page.getByRole("button", { name: "Opportunities" })).toBeVisible();
		await expect(page.getByRole("button", { name: "Accounts" })).toBeVisible();

		// Mock mode must never activate in a production build, even though this
		// is the exact route the mock-mode banner would appear on in dev mode.
		await expect(page.getByText("Mock mode active")).not.toBeVisible();
	});

	test("switching between Opportunities and Accounts tabs updates the active tab", async ({ page }) => {
		await page.goto("/workbench/opportunities");
		await page.getByRole("button", { name: "Accounts" }).click();
		await expect(page).toHaveURL(/\/workbench\/accounts/);
	});

	test("not found route still shows 404 outside the workbench", async ({ page }) => {
		await page.goto("/non-existent-route");
		await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
	});
});
