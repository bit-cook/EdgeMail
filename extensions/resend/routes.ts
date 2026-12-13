import { Hono } from "hono";
import { z } from "zod";
import { normalizeAddress } from "../../shared/address";
import type { ResendSettings, ResendSettingsUpdate } from "../../shared/extensions";
import { type AppEnv, parseBody } from "../../workers/api/common";
import { canStoreSecrets, openSecret, sealSecret } from "../../workers/lib/crypto";
import { HttpError } from "../../workers/lib/http";
import { getRegistry } from "../../workers/registry/RegistryDO";
import { ensureResendWebhook, ResendError, validateResendApiKey } from "../../workers/email/resend";

const SettingsBody = z.object({
	enabled: z.boolean().optional(),
	apiKey: z.string().trim().max(500).nullable().optional(),
});

interface StoredResendSettings {
	keyHint: string | null;
	webhookId: string | null;
	webhookSecret: string | null;
	webhookConfigured: boolean;
}

const DEFAULTS: StoredResendSettings = { keyHint: null, webhookId: null, webhookSecret: null, webhookConfigured: false };
const secretContext = (email: string) => `resend-key:${normalizeAddress(email)}`;

async function load(env: Env, email: string) {
	const row = await getRegistry(env).getUserExtension(email, "resend");
	const stored: StoredResendSettings = { ...DEFAULTS, ...(row ? (JSON.parse(row.settings) as Partial<StoredResendSettings>) : {}) };
	return { enabled: row?.enabled ?? false, stored, secret: row?.secret ?? null };
}

function view(env: Env, enabled: boolean, stored: StoredResendSettings, secret: string | null): ResendSettings {
	return {
		enabled,
		hasApiKey: secret !== null,
		keyHint: secret ? stored.keyHint : null,
		webhookConfigured: secret ? stored.webhookConfigured : false,
		canStoreKeys: canStoreSecrets(env),
	};
}

export async function getResendSettings(env: Env, email: string): Promise<ResendSettings> {
	const { enabled, stored, secret } = await load(env, email);
	return view(env, enabled, stored, secret);
}

export interface ResendConfig {
	apiKey: string;
	webhookSecret: string | null;
	webhookId: string | null;
}

/** The user's decrypted Resend config, or null when the extension is off or incomplete. */
export async function getResendConfig(env: Env, email: string): Promise<ResendConfig | null> {
	const { enabled, stored, secret } = await load(env, email);
	if (!enabled || !secret) return null;
	const context = secretContext(email);
	const apiKey = await openSecret(env, secret, context);
	if (!apiKey) return null;
	const webhookSecret = stored.webhookSecret ? await openSecret(env, stored.webhookSecret, context) : null;
	return { apiKey, webhookSecret, webhookId: stored.webhookId };
}

export async function saveResendSettings(env: Env, email: string, update: ResendSettingsUpdate, origin: string): Promise<ResendSettings> {
	const current = await load(env, email);
	const next: StoredResendSettings = { ...current.stored };
	let secret = current.secret;

	if (update.apiKey === null) {
		secret = null;
		next.keyHint = null;
		next.webhookId = null;
		next.webhookSecret = null;
		next.webhookConfigured = false;
	} else if (update.apiKey) {
		try {
			await validateResendApiKey(update.apiKey);
			const endpoint = `${origin}/internal/resend/inbound?user=${encodeURIComponent(normalizeAddress(email))}`;
			const webhook = await ensureResendWebhook(update.apiKey, endpoint);
			const context = secretContext(email);
			secret = await sealSecret(env, update.apiKey, context);
			next.keyHint = update.apiKey.length > 8 ? update.apiKey.slice(-4) : null;
			next.webhookId = webhook.id;
			next.webhookSecret = webhook.signing_secret ? await sealSecret(env, webhook.signing_secret, context) : null;
			next.webhookConfigured = Boolean(webhook.signing_secret);
		} catch (error) {
			if (error instanceof ResendError) throw new HttpError(400, error.message);
			throw error;
		}
	}

	const enabled = update.enabled ?? (update.apiKey ? true : current.enabled);
	await getRegistry(env).saveUserExtension(email, "resend", { enabled, settings: JSON.stringify(next), secret });
	return view(env, enabled, next, secret);
}

export const resendRoutes = new Hono<AppEnv>();

resendRoutes.get("/", async (c) => c.json<ResendSettings>(await getResendSettings(c.env, c.get("identity").email)));

resendRoutes.put("/", async (c) => {
	const update = await parseBody(c.req.raw, SettingsBody);
	const origin = new URL(c.env.APP_ORIGIN?.trim() || c.req.url).origin;
	return c.json<ResendSettings>(await saveResendSettings(c.env, c.get("identity").email, update, origin));
});
