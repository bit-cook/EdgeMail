import { chromium, type FullConfig } from "@playwright/test";
import { startFakeLlm } from "./fake-llm";

/**
 * Starts the fake AI provider for the AI Assistant tests (stopped by the returned teardown).
 * Opens the app once before the tests, so Vite finishes optimising dependencies (which
 * reloads the page) before any test is watching.
 */
export default async function globalSetup(config: FullConfig) {
	const llm = await startFakeLlm();
	const teardown = () => new Promise<void>((resolve) => llm.close(() => resolve()));
	// The sandbox-safe E2E mode disables Vite's dependency optimizer, so there
	// are no optimized dependencies to warm up and no reload to wait for.
	if (process.env.E2E_NO_OPTIMIZE === "1") return teardown;
	const { baseURL, launchOptions } = config.projects[0]!.use;
	const browser = await chromium.launch(launchOptions);
	const page = await browser.newPage({ baseURL });
	for (let attempt = 0; attempt < 3; attempt++) {
		await page.goto("/");
		await page.waitForLoadState("networkidle");
		await page.waitForTimeout(1500);
	}
	await browser.close();
	return teardown;
}
