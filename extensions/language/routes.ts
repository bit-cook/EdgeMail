import { Hono } from "hono";
import { z } from "zod";
import type { LanguageSettings, LanguageSettingsUpdate, UiLanguage } from "../../shared/extensions";
import { type AppEnv, parseBody } from "../../workers/api/common";
import { getRegistry } from "../../workers/registry/RegistryDO";

const SettingsBody = z.object({
	enabled: z.boolean().optional(),
	language: z.enum(["zh", "en"]).optional(),
});

interface StoredLanguage {
	language?: UiLanguage;
}

/** Each user's interface language. Existing local choices stay untouched until the first save. */
export async function getLanguageSettings(env: Env, email: string): Promise<LanguageSettings> {
	const row = await getRegistry(env).getUserExtension(email, "language");
	if (!row) return { enabled: true, language: "zh", configured: false };
	let stored: StoredLanguage = {};
	try {
		stored = JSON.parse(row.settings) as StoredLanguage;
	} catch {
		// A corrupted row should not prevent the user from opening settings.
	}
	return { enabled: row.enabled, language: stored.language === "en" ? "en" : "zh", configured: true };
}

export async function saveLanguageSettings(env: Env, email: string, update: LanguageSettingsUpdate): Promise<LanguageSettings> {
	const current = await getLanguageSettings(env, email);
	const enabled = update.enabled ?? current.enabled;
	const language = update.language ?? current.language;
	await getRegistry(env).saveUserExtension(email, "language", {
		enabled,
		settings: JSON.stringify({ language } satisfies StoredLanguage),
		secret: null,
	});
	return { enabled, language, configured: true };
}

export const languageRoutes = new Hono<AppEnv>();

languageRoutes.get("/", async (c) => c.json<LanguageSettings>(await getLanguageSettings(c.env, c.get("identity").email)));

languageRoutes.put("/", async (c) => {
	const update = await parseBody(c.req.raw, SettingsBody);
	return c.json<LanguageSettings>(await saveLanguageSettings(c.env, c.get("identity").email, update));
});
