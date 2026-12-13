#!/usr/bin/env node
/**
 * Cross-platform launcher for the in-browser demo.
 *
 * POSIX shells accept `DEMO=1 react-router build`, but Windows does not. Keep the
 * environment setup here so the package scripts work on every supported OS.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const command = process.argv[2];
if (command !== "dev" && command !== "build") {
	console.error("Usage: node scripts/demo.mjs <dev|build>");
	process.exit(1);
}

const root = fileURLToPath(new URL("..", import.meta.url));
const env = { ...process.env, DEMO: "1" };
if (command === "build" && !env.DEMO_BASE) env.DEMO_BASE = "/EdgeMail/";

const cli = fileURLToPath(new URL("../node_modules/@react-router/dev/bin.cjs", import.meta.url));
const result = spawnSync(process.execPath, [cli, command], {
	cwd: root,
	env,
	stdio: "inherit",
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

if (command === "build") {
	copyFileSync(new URL("../build/client/index.html", import.meta.url), new URL("../build/client/404.html", import.meta.url));
}
