import { domainOf, normalizeAddress } from "../../shared/address";

const API = "https://api.resend.com";

export interface ResendDomain {
	id: string;
	name: string;
	status: string;
	created_at?: string;
	region?: string;
}

export interface ResendWebhook {
	id: string;
	endpoint: string;
	events: string[];
	signing_secret?: string;
}

export interface ResendReceivedEmail {
	id: string;
	from: string;
	to: string[];
	cc?: string[];
	bcc?: string[];
	subject: string | null;
	message_id: string | null;
	html?: string | null;
	text?: string | null;
	raw?: { download_url: string; expires_at: string } | null;
}

export class ResendError extends Error {
	constructor(
		message: string,
		readonly status: number,
		readonly retryable = false,
		readonly code?: string,
	) {
		super(message);
		this.name = "ResendError";
	}
}

async function request<T>(apiKey: string, path: string, init?: RequestInit): Promise<T> {
	const response = await fetch(`${API}${path}`, {
		...init,
		headers: {
			Authorization: `Bearer ${apiKey}`,
			"Content-Type": "application/json",
			...init?.headers,
		},
	});
	if (!response.ok) {
		const body = (await response.json().catch(() => null)) as { message?: string; name?: string } | null;
		throw new ResendError(body?.message ?? `Resend request failed (${response.status})`, response.status, response.status === 429 || response.status >= 500, body?.name);
	}
	return (await response.json()) as T;
}

/** Checks the key and returns the domains available to it. */
export async function validateResendApiKey(apiKey: string): Promise<ResendDomain[]> {
	try {
		const result = await request<{ data: ResendDomain[] }>(apiKey, "/domains");
		return result.data ?? [];
	} catch (error) {
		// Sending-only keys are valid but cannot read the domain list.
		if (error instanceof ResendError && (error.status === 403 || (error.status === 401 && error.code === "restricted_api_key"))) return [];
		throw error;
	}
}

/** Creates the inbound webhook once, or reuses the matching endpoint. */
export async function ensureResendWebhook(apiKey: string, endpoint: string): Promise<ResendWebhook> {
	const listed = await request<{ data: ResendWebhook[] }>(apiKey, "/webhooks");
	const existing = (listed.data ?? []).find((webhook) => webhook.endpoint === endpoint && webhook.events.includes("email.received"));
	if (existing) {
		if (!existing.signing_secret) {
			const detail = await request<ResendWebhook>(apiKey, `/webhooks/${encodeURIComponent(existing.id)}`);
			return { ...existing, ...detail };
		}
		return existing;
	}
	return request<ResendWebhook>(apiKey, "/webhooks", {
		method: "POST",
		body: JSON.stringify({ endpoint, events: ["email.received"] }),
	});
}

function address(value: string | { name?: string; email: string }): string {
	return typeof value === "string" ? value : value.name ? `${value.name} <${value.email}>` : value.email;
}

function addressList(value: string | { name?: string; email: string } | (string | { name?: string; email: string })[] | undefined): string[] {
	if (!value) return [];
	return (Array.isArray(value) ? value : [value]).map(address);
}

function bytesToBase64(content: ArrayBuffer | ArrayBufferView | string): string {
	if (typeof content === "string") return content;
	const bytes = content instanceof ArrayBuffer ? new Uint8Array(content) : new Uint8Array(content.buffer, content.byteOffset, content.byteLength);
	let binary = "";
	for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(binary);
}

/** Sends through Resend and returns a stable RFC Message-ID for threading and Sent copies. */
export async function sendResendEmail(
	apiKey: string,
	message: EmailMessageBuilder,
	fromEmail?: string | null,
): Promise<EmailSendResult> {
	const from = fromEmail ?? address(message.from);
	const domain = domainOf(normalizeAddress(from.includes("<") ? from.slice(from.lastIndexOf("<") + 1).replace(/>$/, "") : from));
	const messageId = `<${crypto.randomUUID()}@${domain}>`;
	const headers: Record<string, string> = { ...message.headers, "Message-ID": messageId };
	const attachments = (message.attachments ?? []).map((attachment) => ({
		filename: attachment.filename,
		content: bytesToBase64(attachment.content),
		content_type: attachment.type,
		...(attachment.contentId ? { content_id: attachment.contentId } : {}),
		...(attachment.disposition ? { disposition: attachment.disposition } : {}),
	}));
	const result = await request<{ id: string }>(apiKey, "/emails", {
		method: "POST",
		body: JSON.stringify({
			from,
			to: addressList(message.to),
			...(addressList(message.cc).length ? { cc: addressList(message.cc) } : {}),
			...(addressList(message.bcc).length ? { bcc: addressList(message.bcc) } : {}),
			...(message.replyTo ? { reply_to: address(message.replyTo) } : {}),
			subject: message.subject,
			html: message.html,
			text: message.text,
			headers,
			...(attachments.length ? { attachments } : {}),
		}),
	});
	return { messageId, id: result.id } as EmailSendResult;
}

/** Resend's raw received message, including attachments. */
export async function fetchResendReceivedEmail(apiKey: string, emailId: string): Promise<ResendReceivedEmail> {
	return request<ResendReceivedEmail>(apiKey, `/emails/receiving/${encodeURIComponent(emailId)}`);
}

function base64UrlToBytes(value: string): Uint8Array {
	const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
	const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
	return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

function bytesToBase64Url(bytes: Uint8Array): string {
	let binary = "";
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Svix signature verification used by Resend webhooks. */
export async function verifyResendWebhook(
	payload: string,
	headers: { id: string | null; timestamp: string | null; signature: string | null },
	secret: string,
): Promise<boolean> {
	if (!headers.id || !headers.timestamp || !headers.signature || !secret) return false;
	const timestamp = Number(headers.timestamp);
	if (!Number.isFinite(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300) return false;
	const encoded = secret.startsWith("whsec_") ? secret.slice("whsec_".length) : secret;
	let key: CryptoKey;
	try {
		key = await crypto.subtle.importKey("raw", base64UrlToBytes(encoded).buffer as ArrayBuffer, { name: "HMAC", hash: "SHA-256" }, false, ["verify", "sign"]);
	} catch {
		return false;
	}
	const signed = new TextEncoder().encode(`${headers.id}.${headers.timestamp}.${payload}`);
	const expected = bytesToBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, signed.buffer as ArrayBuffer)));
	return headers.signature.split(" ").some((part) => {
		const [, candidate] = part.split(",", 2);
		if (!candidate) return false;
		try {
			return bytesToBase64Url(base64UrlToBytes(candidate)) === expected;
		} catch {
			return false;
		}
	});
}
