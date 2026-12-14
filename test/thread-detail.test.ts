import { describe, expect, it } from "vitest";
import { normalizeThreadDetail } from "../shared/thread-detail";

describe("normalizeThreadDetail", () => {
	it("fills fields missing from an older offline conversation snapshot", () => {
		const normalized = normalizeThreadDetail(
			{
				thread: { id: "thread-1", subject: "Hello", labelIds: ["INBOX"] },
				messages: [
					{
						id: "message-1",
						threadId: "thread-1",
						from: { address: "sender@example.test" },
						labelIds: ["INBOX"],
					},
				],
				earlierCursor: null,
			},
			"thread-1",
		);

		expect(normalized.notes).toEqual([]);
		expect(normalized.thread.participants).toEqual([]);
		expect(normalized.thread.assignedTo).toBeNull();
		expect(normalized.messages[0]).toMatchObject({
			from: { name: "", address: "sender@example.test" },
			to: [],
			cc: [],
			bcc: [],
			replyTo: [],
			attachments: [],
			spamSignals: null,
			openTracking: null,
			delivery: null,
			hasRaw: false,
		});
	});

	it("normalizes nested optional data instead of passing malformed values to the reader", () => {
		const normalized = normalizeThreadDetail(
			{
				thread: { id: "thread-1", participants: null, labelIds: "INBOX" },
				messages: [
					{
						id: "message-1",
						from: null,
						attachments: [{ id: "attachment-1", filename: "note.txt" }],
						spamSignals: { blocked: true, authentication: false },
						openTracking: { opens: "2", firstOpenedAt: "bad", lastOpenedAt: null },
					},
				],
				notes: [{ id: "note-1", author: "alice@example.com", body: "Context", mentions: null }],
			},
			"thread-1",
		);

		expect(normalized.thread.labelIds).toEqual([]);
		expect(normalized.messages[0]?.from).toEqual({ name: "", address: "" });
		expect(normalized.messages[0]?.attachments[0]).toMatchObject({
			id: "attachment-1",
			filename: "note.txt",
			mimeType: "application/octet-stream",
			disposition: "attachment",
		});
		expect(normalized.messages[0]?.spamSignals).toEqual({ blocked: true, authentication: false, reasons: [] });
		expect(normalized.messages[0]?.openTracking).toEqual({ opens: 0, firstOpenedAt: null, lastOpenedAt: null });
		expect(normalized.notes[0]?.mentions).toEqual([]);
	});

	it("rejects a response that is not a conversation object", () => {
		expect(() => normalizeThreadDetail(null, "thread-1")).toThrow("Invalid conversation data");
		expect(() => normalizeThreadDetail([], "thread-1")).toThrow("Invalid conversation data");
	});
});
