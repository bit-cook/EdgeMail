import { afterEach, describe, expect, it, vi } from "vitest";
import { ensureResendWebhook, sendResendEmail, validateResendApiKey, verifyResendWebhook } from "../workers/email/resend";
import { defaultResendTransport } from "../workers/email/outbound";

afterEach(() => vi.unstubAllGlobals());

function base64Url(bytes: Uint8Array): string {
	return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function signature(secret: string, id: string, timestamp: string, payload: string): Promise<string> {
	const encoded = secret.replace(/^whsec_/, "").replace(/-/g, "+").replace(/_/g, "/");
	const key = await crypto.subtle.importKey("raw", Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
	return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${timestamp}.${payload}`)))));
}

describe("default Resend transport", () => {
	it("is disabled without an installation-wide key", () => {
		expect(defaultResendTransport({} as Env, { name: "", address: "admin@example.com" })).toBeNull();
	});

	it("uses the default key for allowed domains and their subdomains", () => {
		const env = { RESEND_API_KEY: "re_default", RESEND_DOMAINS: "example.com", RESEND_FROM_EMAIL: "mail@example.com" } as unknown as Env;
		expect(defaultResendTransport(env, { name: "", address: "admin@example.com" })).toEqual({ apiKey: "re_default", fromEmail: "mail@example.com" });
		expect(defaultResendTransport(env, { name: "", address: "admin@mail.example.com" })).toEqual({ apiKey: "re_default", fromEmail: "mail@example.com" });
	});

	it("keeps Cloudflare for domains that are not verified in Resend", () => {
		const env = { RESEND_API_KEY: "re_default", RESEND_DOMAINS: "example.com" } as unknown as Env;
		expect(defaultResendTransport(env, { name: "", address: "admin@other.example" })).toBeNull();
	});

	it("allows every domain when no allowlist is configured", () => {
		const env = { RESEND_API_KEY: "re_default" } as unknown as Env;
		expect(defaultResendTransport(env, { name: "", address: "admin@other.example" })).toEqual({ apiKey: "re_default", fromEmail: null });
	});
});

describe("Resend transport", () => {
	it("sends a Resend payload with base64 attachments and a stable Message-ID", async () => {
		const calls: { url: string; init?: RequestInit }[] = [];
		vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
			calls.push({ url, init });
			return Response.json({ id: "email_123" });
		});
		const result = await sendResendEmail(
			"re_test",
			{
				from: { name: "EdgeMail", email: "admin@example.com" },
				to: ["person@example.com"],
				cc: [],
				bcc: [],
				subject: "Hello",
				html: "<p>Hello</p>",
				text: "Hello",
				headers: { "In-Reply-To": "<parent@example.com>" },
				attachments: [{ filename: "note.txt", type: "text/plain", content: new TextEncoder().encode("hi").buffer, disposition: "attachment" }],
			},
			"mail@example.com",
		);
		expect(result.messageId).toMatch(/^<[^>]+@example\.com>$/);
		expect(calls).toHaveLength(1);
		expect(calls[0]!.url).toBe("https://api.resend.com/emails");
		const body = JSON.parse(String(calls[0]!.init?.body)) as Record<string, unknown>;
		expect(body.from).toBe("mail@example.com");
		expect(body.to).toEqual(["person@example.com"]);
		expect(body.headers).toMatchObject({ "In-Reply-To": "<parent@example.com>", "Message-ID": result.messageId });
		expect(body.attachments).toEqual([{ filename: "note.txt", content: "aGk=", content_type: "text/plain", disposition: "attachment" }]);
	});

	it("verifies Svix signatures and rejects tampering or stale timestamps", async () => {
		const secret = `whsec_${base64Url(crypto.getRandomValues(new Uint8Array(32)))}`;
		const payload = JSON.stringify({ type: "email.received", data: { email_id: "e1" } });
		const id = "msg_1";
		const timestamp = String(Math.floor(Date.now() / 1000));
		const sig = await signature(secret, id, timestamp, payload);
		const headers = { id, timestamp, signature: `v1,${sig}` };
		expect(await verifyResendWebhook(payload, headers, secret)).toBe(true);
		expect(await verifyResendWebhook(`${payload} `, headers, secret)).toBe(false);
		expect(await verifyResendWebhook(payload, { ...headers, timestamp: String(Number(timestamp) - 600) }, secret)).toBe(false);
	});

	it("reuses an existing inbound webhook", async () => {
		const fetchMock = vi.fn(async () => Response.json({ data: [{ id: "wh_1", endpoint: "https://mail.example.com/internal/resend/inbound", events: ["email.received"], signing_secret: "whsec_test" }] }));
		vi.stubGlobal("fetch", fetchMock);
		const webhook = await ensureResendWebhook("re_test", "https://mail.example.com/internal/resend/inbound");
		expect(webhook.id).toBe("wh_1");
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("surfaces invalid API keys", async () => {
		vi.stubGlobal("fetch", async () => Response.json({ message: "Invalid API key" }, { status: 401 }));
		await expect(validateResendApiKey("re_bad")).rejects.toThrow("Invalid API key");
	});
});
