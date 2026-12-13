import type { DeliveryStatus, EmailAddress, MessageDetail, ThreadDetail, ThreadNote, ThreadSummary } from "./api";

/**
 * Offline mail can outlive a deployment. Older cached conversations may miss
 * fields that newer screens assume exist, so normalize at the API boundary
 * instead of letting one stale snapshot take down the whole reader.
 */
function record(value: unknown): Record<string, unknown> | null {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown, fallback = ""): string {
	return typeof value === "string" ? value : fallback;
}

function number(value: unknown, fallback: number): number {
	return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function nullableNumber(value: unknown): number | null {
	return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function boolean(value: unknown): boolean {
	return value === true;
}

function stringArray(value: unknown): string[] {
	return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
}

function emailAddress(value: unknown): EmailAddress {
	const entry = record(value);
	return { name: text(entry?.name), address: text(entry?.address) };
}

function emailAddresses(value: unknown): EmailAddress[] {
	return Array.isArray(value) ? value.map(emailAddress) : [];
}

function attachment(value: unknown): MessageDetail["attachments"][number] | null {
	const entry = record(value);
	if (!entry || typeof entry.id !== "string") return null;
	return {
		...entry,
		id: entry.id,
		filename: text(entry.filename),
		mimeType: text(entry.mimeType, "application/octet-stream"),
		size: number(entry.size, 0),
		contentId: typeof entry.contentId === "string" ? entry.contentId : null,
		disposition: entry.disposition === "inline" ? "inline" : "attachment",
	};
}

function message(value: unknown, index: number): MessageDetail {
	const entry = record(value) ?? {};
	const spam = record(entry.spamSignals);
	const tracking = record(entry.openTracking);
	const delivery = record(entry.delivery);
	const auth = record(entry.authResults);
	return {
		...entry,
		id: text(entry.id, `message-${index}`),
		threadId: text(entry.threadId),
		messageId: typeof entry.messageId === "string" ? entry.messageId : null,
		from: emailAddress(entry.from),
		to: emailAddresses(entry.to),
		cc: emailAddresses(entry.cc),
		bcc: emailAddresses(entry.bcc),
		replyTo: emailAddresses(entry.replyTo),
		subject: text(entry.subject),
		snippet: text(entry.snippet),
		sentAt: number(entry.sentAt, Date.now()),
		receivedAt: number(entry.receivedAt, Date.now()),
		text: typeof entry.text === "string" ? entry.text : null,
		html: typeof entry.html === "string" ? entry.html : null,
		labelIds: stringArray(entry.labelIds),
		attachments: Array.isArray(entry.attachments) ? entry.attachments.map(attachment).filter((entry): entry is NonNullable<typeof entry> => entry !== null) : [],
		authResults: auth
			? {
					spf: typeof auth.spf === "string" ? auth.spf : null,
					dkim: typeof auth.dkim === "string" ? auth.dkim : null,
					dmarc: typeof auth.dmarc === "string" ? auth.dmarc : null,
				}
			: null,
		spamSignals: spam
			? {
					blocked: boolean(spam.blocked),
					authentication: boolean(spam.authentication),
					reasons: stringArray(spam.reasons),
				}
			: null,
		openTracking: tracking
			? {
					opens: number(tracking.opens, 0),
					firstOpenedAt: nullableNumber(tracking.firstOpenedAt),
					lastOpenedAt: nullableNumber(tracking.lastOpenedAt),
				}
			: null,
		delivery: delivery
			? {
					status: (delivery.status ?? null) as DeliveryStatus | null,
					opened: boolean(delivery.opened),
					clicked: boolean(delivery.clicked),
				}
			: null,
		deliveredTo: typeof entry.deliveredTo === "string" ? entry.deliveredTo : null,
		hasRaw: boolean(entry.hasRaw),
	};
}

function thread(value: unknown, threadId: string): ThreadSummary {
	const entry = record(value) ?? {};
	return {
		...entry,
		id: text(entry.id, threadId),
		subject: text(entry.subject),
		snippet: text(entry.snippet),
		participants: emailAddresses(entry.participants),
		messageCount: number(entry.messageCount, 0),
		hasAttachments: boolean(entry.hasAttachments),
		lastMessageAt: number(entry.lastMessageAt, Date.now()),
		labelIds: stringArray(entry.labelIds),
		unread: boolean(entry.unread),
		snoozedUntil: nullableNumber(entry.snoozedUntil),
		scheduledFor: nullableNumber(entry.scheduledFor),
		deliveryStatus: (entry.deliveryStatus ?? null) as ThreadSummary["deliveryStatus"],
		opened: boolean(entry.opened),
		clicked: boolean(entry.clicked),
		assignedTo: typeof entry.assignedTo === "string" ? entry.assignedTo : null,
	};
}

function note(value: unknown): ThreadNote | null {
	const entry = record(value);
	if (!entry || typeof entry.id !== "string") return null;
	return {
		...entry,
		id: entry.id,
		threadId: text(entry.threadId),
		author: text(entry.author),
		body: text(entry.body),
		mentions: stringArray(entry.mentions),
		createdAt: number(entry.createdAt, Date.now()),
	};
}

/** Fill every field the reader relies on, even when the source is an old offline snapshot. */
export function normalizeThreadDetail(value: unknown, threadId: string): ThreadDetail {
	const entry = record(value);
	if (!entry) throw new Error("Invalid conversation data");
	return {
		thread: thread(entry.thread, threadId),
		messages: Array.isArray(entry.messages) ? entry.messages.map(message) : [],
		earlierCursor: typeof entry.earlierCursor === "string" ? entry.earlierCursor : null,
		notes: Array.isArray(entry.notes) ? entry.notes.map(note).filter((entry): entry is NonNullable<typeof entry> => entry !== null) : [],
	};
}
