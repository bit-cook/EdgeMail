import { normalizeAddress } from "../../shared/address";
import { getResendConfig } from "../../extensions/resend/routes";
import { getMailbox } from "../mailbox/MailboxDO";
import { getRegistry } from "../registry/RegistryDO";
import { handleInbound, MAX_INBOUND_BYTES } from "./inbound";
import { fetchResendReceivedEmail, verifyResendWebhook } from "./resend";
import { splitSubaddress } from "./subaddress";

interface ReceivedEvent {
	type?: string;
	data?: {
		email_id?: string;
		from?: string;
		to?: string[];
		subject?: string;
		message_id?: string;
	};
}

/** Public Resend webhook. It resolves the mailbox, verifies Svix, then reuses the normal inbound pipeline. */
export async function handleResendInbound(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
	if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
	const payload = await request.text();
	let event: ReceivedEvent;
	try {
		event = JSON.parse(payload) as ReceivedEvent;
	} catch {
		return new Response("Invalid JSON", { status: 400 });
	}
	if (event.type !== "email.received") return Response.json({ ok: true });
	const recipient = event.data?.to?.[0];
	const emailId = event.data?.email_id;
	if (!recipient || !emailId) return new Response("Missing recipient or email id", { status: 400 });

	const resolved = await getRegistry(env).resolveRecipient(splitSubaddress(recipient).address);
	if (!resolved) {
		console.warn("Resend inbound unknown recipient", recipient);
		return Response.json({ ok: true });
	}
	const mailbox = getMailbox(env, resolved.mailbox.id);
	const user = new URL(request.url).searchParams.get("user");
	const credentials = user ? await getResendConfig(env, user) : await mailbox.getResendCredentials();
	if (!credentials) return new Response("Resend is not configured for this user", { status: 401 });
	const valid = await verifyResendWebhook(
		payload,
		{
			id: request.headers.get("svix-id"),
			timestamp: request.headers.get("svix-timestamp"),
			signature: request.headers.get("svix-signature"),
		},
		credentials.webhookSecret ?? "",
	);
	if (!valid) return new Response("Invalid webhook signature", { status: 400 });

	const received = await fetchResendReceivedEmail(credentials.apiKey, emailId);
	if (!received.raw?.download_url) return new Response("Raw email is not available", { status: 502 });
	const rawResponse = await fetch(received.raw.download_url);
	if (!rawResponse.ok) throw new Error(`Couldn't download Resend raw email (${rawResponse.status})`);
	const raw = new Uint8Array(await rawResponse.arrayBuffer());
	if (raw.byteLength > MAX_INBOUND_BYTES) return new Response("Message too large", { status: 413 });

	await handleInbound(
		{
			from: normalizeAddress(event.data?.from ?? received.from),
			to: normalizeAddress(recipient),
			raw: new Response(raw).body!,
			rawSize: raw.byteLength,
			setReject: (reason) => console.warn("Resend inbound rejected", reason),
		},
		env,
		ctx,
	);
	return Response.json({ ok: true });
}
