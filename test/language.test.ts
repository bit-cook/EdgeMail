import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { LanguageSettings } from "../shared/extensions";

const BASE = "http://localhost";
const call = (path: string, init?: RequestInit) => exports.default.fetch(new Request(`${BASE}${path}`, init));
const save = (body: unknown) =>
	call("/api/extensions/language", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(async (response) => ({
		status: response.status,
		body: (await response.json()) as LanguageSettings,
	}));

describe("the language extension", () => {
	it("saves the interface language and keeps it when sync is turned off", async () => {
		const saved = await save({ enabled: true, language: "en" });
		expect(saved.status).toBe(200);
		expect(saved.body).toEqual({ enabled: true, language: "en", configured: true });

		const off = await save({ enabled: false });
		expect(off.body).toEqual({ enabled: false, language: "en", configured: true });

		const read = (await (await call("/api/extensions/language")).json()) as LanguageSettings;
		expect(read.language).toBe("en");
		expect(read.configured).toBe(true);
	});

	it("rejects an unsupported language", async () => {
		expect((await save({ language: "fr" })).status).toBe(400);
	});
});
