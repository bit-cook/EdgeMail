import { reactRouter } from "@react-router/dev/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

/** `pnpm dev` signs you in without Cloudflare Access. .dev.vars overrides these. */
const DEV_VARS = {
	AUTH_MODE: "dev",
	DEV_USER_EMAIL: "alice@example.com",
	ADMIN_EMAILS: "alice@example.com",
	// Only protects keys stored in local dev state. Production sets its own secret.
	ENCRYPTION_KEY: "local-development-only-not-secret",
	// Lets local dev and the end-to-end tests exercise Open Tracking.
	TRACKING_SECRET: "local-development-only-tracking-secret",
};

/** `DEMO=1`: the static showcase with fake data (app/demo/), no Worker. */
const demo = !!process.env.DEMO;
/** The full end-to-end suite runs many requests as the single dev user. */
const e2eLimits = process.env.E2E
	? [
			{ name: "API_LIMITER", namespace_id: "41001", simple: { limit: 100_000, period: 60 as const } },
			{ name: "HEAVY_LIMITER", namespace_id: "41002", simple: { limit: 100_000, period: 60 as const } },
			{ name: "AI_LIMITER", namespace_id: "41003", simple: { limit: 100_000, period: 60 as const } },
			{ name: "TRACK_LIMITER", namespace_id: "41004", simple: { limit: 100_000, period: 60 as const } },
		]
	: undefined;

export default defineConfig(({ command }) => ({
	base: demo ? (process.env.DEMO_BASE ?? "/") : "/",
	define: demo ? { "import.meta.env.VITE_DEMO": JSON.stringify("1") } : undefined,
	// The sandbox blocks Vite's bulk cleanup of optimized dependency temp dirs.
	// E2E serves modules directly instead of running the dependency optimizer.
	optimizeDeps: process.env.E2E_NO_OPTIMIZE === "1" ? { noDiscovery: true, include: ["react", "react-dom", "zustand"] } : undefined,
	plugins: [
		!demo &&
			cloudflare({
				viteEnvironment: { name: "ssr" },
				// The sandbox's local inspector proxy is unreliable; E2E does not need it.
				inspectorPort: process.env.E2E ? false : undefined,
				// The end-to-end tests run against their own, throwaway local state.
				persistState: process.env.E2E ? { path: ".wrangler/e2e-state" } : true,
				// …and need nothing remote (their AI provider is a local fake), so they run without a Cloudflare login.
				remoteBindings: !process.env.E2E,
				config:
					command === "serve"
						? (config) => {
								// The plugin merges the returned config with the file by concatenating arrays,
								// so clear the file's limits before returning the E2E ones. Otherwise the
								// production 600/min is the first binding and the suite rate-limits itself.
								if (e2eLimits) config.ratelimits = [];
								return { vars: { ...config.vars, ...DEV_VARS }, ...(e2eLimits ? { ratelimits: e2eLimits } : {}) };
							}
						: undefined,
			}),
		tailwindcss(),
		reactRouter(),
	],
	resolve: {
		tsconfigPaths: true,
		...(process.env.E2E_NO_OPTIMIZE === "1"
			? {
					alias: [
						{ find: "@vercel/oidc", replacement: fileURLToPath(new URL("./e2e/stubs/vercel-oidc.ts", import.meta.url)) },
						{ find: /^use-sync-external-store(?:\/.*)?$/, replacement: fileURLToPath(new URL("./e2e/stubs/use-sync-external-store.ts", import.meta.url)) },
						{ find: /^throttleit$/, replacement: fileURLToPath(new URL("./e2e/stubs/throttleit.ts", import.meta.url)) },
					],
				}
			: {}),
	},
}));
