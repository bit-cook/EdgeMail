import { useI18n } from "~/lib/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Download, Pencil, ShieldAlert, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import {
	type AliasIdentity,
	type BlockedSender,
	type FilterActions,
	type FilterPreview,
	type Label,
	type MailboxSettings,
	type MailboxUsage,
	type MailboxRole,
	type MailFilter,
	type Member,
	type RetentionPreview,
	type RetentionRunResult,
	type RetentionSettings,
	RETENTION_CHOICES,
	UNDO_SEND_CHOICES,
	type VacationSettings,
} from "../../../shared/api";
import { normalizeAddress } from "../../../shared/address";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label as FieldLabel } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { apiFetch, apiFileUrl, queryKeys, useMailboxMembers, useMe } from "~/lib/api";
import { settingsKey, useSettings } from "~/lib/compose-store";
import { DevicePanel } from "./DevicePanel";
import { ConfirmDialog } from "./LabelDialog";

export type SettingsTab = "general" | "vacation" | "filters" | "device";

/** The static demo has no service worker or push. */
const showDevice = !import.meta.env.VITE_DEMO;

interface SettingsPanelProps {
	mailboxId: string;
	address: string;
	/** The mailbox's aliases, for per-alias writing identities. */
	aliases?: string[];
	aliasNames?: Record<string, string>;
	labels: Label[] | undefined;
	/** A read-only delegate sees only their own device settings. */
	readOnly?: boolean;
}

const textareaClass =
	"w-full resize-y rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

const pad = (n: number) => String(n).padStart(2, "0");
const toDay = (ms: number | null) => {
	if (ms === null) return "";
	const d = new Date(ms);
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
/** First and last moment of a local calendar day. */
const dayStart = (day: string) => (day ? new Date(`${day}T00:00:00`).getTime() : null);
const dayEnd = (day: string) => (day ? new Date(`${day}T23:59:59.999`).getTime() : null);

const filtersKey = (mailboxId: string) => [...queryKeys.mailbox(mailboxId), "filters"] as const;

/** Per-mailbox settings as a page: writing, the vacation responder and filters. */
export function SettingsPanel({ mailboxId, address, aliases = [], aliasNames, labels, readOnly = false }: SettingsPanelProps) {
	const { t } = useI18n();
	const { data } = useSettings(mailboxId);
	const { data: me } = useMe();
	const myRole = me?.mailboxes.find((mailbox) => mailbox.id === mailboxId)?.role;
	const queryClient = useQueryClient();
	const [params, setParams] = useSearchParams();
	const tabs: SettingsTab[] = readOnly
		? showDevice
			? ["device"]
			: []
		: showDevice
			? ["general", "vacation", "filters", "device"]
			: ["general", "vacation", "filters"];
	const requested = params.get("tab") as SettingsTab | null;
	const current: SettingsTab = requested && tabs.includes(requested) ? requested : (tabs[0] ?? "general");
	const filterQuery = params.get("q") ?? undefined;
	const [signature, setSignature] = useState("");
	const [undoSendSeconds, setUndoSendSeconds] = useState(5);
	const [spamFilter, setSpamFilter] = useState(true);
	const [screener, setScreener] = useState(false);
	const [agentSend, setAgentSend] = useState<MailboxSettings["agentSend"]>("approve");
	const [allowedRecipients, setAllowedRecipients] = useState<string[]>([]);
	const [aliasIdentities, setAliasIdentities] = useState<Record<string, AliasIdentity>>({});
	const [defaultFrom, setDefaultFrom] = useState("");
	const [vacation, setVacation] = useState<VacationSettings | null>(null);
	const [firstDay, setFirstDay] = useState("");
	const [lastDay, setLastDay] = useState("");
	const [saving, setSaving] = useState(false);
	/** A tab the person asked for while the form had unsaved edits. */
	const [pendingTab, setPendingTab] = useState<SettingsTab | null>(null);

	// The tab is in the URL, so banners and "Create filter" can link straight to one.
	const selectTab = (value: string) => {
		const next = new URLSearchParams(params);
		if (value === "general") next.delete("tab");
		else next.set("tab", value);
		if (value !== "filters") next.delete("q");
		setParams(next, { replace: true });
	};

	useEffect(() => {
		if (!data) return;
		setSignature(data.signature);
		setUndoSendSeconds(data.undoSendSeconds);
		setSpamFilter(data.spamFilter ?? true);
		setScreener(data.screener ?? false);
		setAgentSend(data.agentSend ?? "approve");
		setAllowedRecipients(data.allowedRecipients ?? []);
		setAliasIdentities(data.aliasIdentities ?? {});
		setDefaultFrom(data.defaultFrom ?? "");
		setVacation(data.vacation);
		setFirstDay(toDay(data.vacation.startAt));
		setLastDay(toDay(data.vacation.endAt));
	}, [data]);

	/** Edits on the shared General/Vacation form that are not saved yet. */
	const dirty =
		!!data &&
		!!vacation &&
		(signature !== data.signature ||
			undoSendSeconds !== data.undoSendSeconds ||
			spamFilter !== (data.spamFilter ?? true) ||
			screener !== (data.screener ?? false) ||
			agentSend !== (data.agentSend ?? "approve") ||
			JSON.stringify(allowedRecipients) !== JSON.stringify(data.allowedRecipients ?? []) ||
			JSON.stringify(aliasIdentities) !== JSON.stringify(data.aliasIdentities ?? {}) ||
			defaultFrom !== (data.defaultFrom ?? "") ||
			JSON.stringify(vacation) !== JSON.stringify(data.vacation) ||
			firstDay !== toDay(data.vacation.startAt) ||
			lastDay !== toDay(data.vacation.endAt));

	const discardChanges = () => {
		if (!data) return;
		setSignature(data.signature);
		setUndoSendSeconds(data.undoSendSeconds);
		setSpamFilter(data.spamFilter ?? true);
		setScreener(data.screener ?? false);
		setAgentSend(data.agentSend ?? "approve");
		setAllowedRecipients(data.allowedRecipients ?? []);
		setAliasIdentities(data.aliasIdentities ?? {});
		setDefaultFrom(data.defaultFrom ?? "");
		setVacation(data.vacation);
		setFirstDay(toDay(data.vacation.startAt));
		setLastDay(toDay(data.vacation.endAt));
	};

	const vacationError =
		vacation?.enabled && !vacation.message.trim()
			? "Write a message to turn the responder on."
			: firstDay && lastDay && firstDay > lastDay
				? "The last day is before the first day."
				: null;

	const submit = async (e: React.FormEvent) => {
			e.preventDefault();
		if (!vacation || vacationError) return;
		setSaving(true);
		try {
			const identities = Object.fromEntries(
				Object.entries(aliasIdentities).flatMap(([address, identity]) => {
					const replyTo = identity.replyTo?.trim() ? normalizeAddress(identity.replyTo.trim()) : null;
					if (identity.signature === undefined && !replyTo) return [];
					return [[normalizeAddress(address), { ...(identity.signature === undefined ? {} : { signature: identity.signature }), replyTo }]];
				}),
			) as Record<string, AliasIdentity>;
			const saved = await apiFetch<MailboxSettings>(`/mailboxes/${mailboxId}/settings`, {
				method: "PATCH",
				body: JSON.stringify({
					signature,
					undoSendSeconds,
					spamFilter,
					screener,
					agentSend,
					allowedRecipients,
					vacation: { ...vacation, startAt: dayStart(firstDay), endAt: dayEnd(lastDay) },
					aliasIdentities: identities,
					defaultFrom: defaultFrom ? normalizeAddress(defaultFrom) : null,
				}),
			});
			queryClient.setQueryData(settingsKey(mailboxId), saved);
			toast(t("Settings saved."));
		} catch (err) {
			toast.error(t("Couldn't save settings: {message}", { message: (err as Error).message }));
		} finally {
			setSaving(false);
		}
	};

	const setVac = <K extends keyof VacationSettings>(key: K, value: VacationSettings[K]) => setVacation((v) => (v ? { ...v, [key]: value } : v));
	const setAliasIdentity = (alias: string, patch: Partial<AliasIdentity>) =>
		setAliasIdentities((all) => {
			const key = normalizeAddress(alias);
			const next: AliasIdentity = { ...(all[key] ?? { replyTo: null }), ...patch };
			return { ...all, [key]: next };
		});

	return (
		<Tabs
			value={current}
			onValueChange={(value) => {
				if (dirty && value !== current) {
					setPendingTab(value as SettingsTab);
					return;
				}
				selectTab(value);
			}}
			className="flex min-h-0 flex-1 flex-col"
		>
			<div className="border-b px-4 pt-3">
				<TabsList className="h-auto justify-start gap-1 bg-transparent p-0">
					{!readOnly && <TabsTrigger value="general" className="gap-1.5 rounded-t-md rounded-b-none px-3 py-2">{t("General")}</TabsTrigger>}
					{!readOnly && <TabsTrigger value="vacation" className="gap-1.5 rounded-t-md rounded-b-none px-3 py-2">{t("Vacation")}</TabsTrigger>}
					{!readOnly && <TabsTrigger value="filters" className="gap-1.5 rounded-t-md rounded-b-none px-3 py-2">{t("Filters")}</TabsTrigger>}
					{showDevice && <TabsTrigger value="device" className="gap-1.5 rounded-t-md rounded-b-none px-3 py-2">{t("This device")}</TabsTrigger>}
				</TabsList>
			</div>

			<div className="min-h-0 flex-1 overflow-y-auto overflow-anchor-none overscroll-none bg-mail-surface p-4">
				<p className="mb-4 text-sm text-muted-foreground">
					{current === "device"
						? t("For {address}, in this browser only.", { address })
						: readOnly
							? t("For {address}. This mailbox is read-only for you.", { address })
							: t("For {address}. Mailbox rules are shared. Your signature, default From and alias identities are yours.", { address })}
				</p>

				{current !== "filters" && current !== "device" && (
					data ? (
					<form id="settings-form" onSubmit={submit}>
						<TabsContent value="general" className="grid gap-5 pt-3">
							<div className="grid gap-2">
								<FieldLabel htmlFor="signature">{t("Signature")}</FieldLabel>
								<textarea
									id="signature"
									rows={5}
									maxLength={10_000}
									value={signature}
									onChange={(e) => setSignature(e.target.value)}
									placeholder={"Jane Doe\nExample Inc."}
									className={textareaClass}
								/>
								<p className="text-xs text-muted-foreground">
									{t("Added below new messages and replies, after a \"-- \" line. This signature is yours; other people who open the mailbox have their own. Aliases can have their own signature below.")}
								</p>
							</div>
							{aliases.length > 0 && (
								<section className="grid gap-3 rounded-lg border p-3" aria-labelledby="alias-identity-heading">
									<div>
										<h3 id="alias-identity-heading" className="text-sm font-medium">
											{t("Alias identities")}
										</h3>
										<p className="mt-0.5 text-xs text-muted-foreground">
											{t("Each alias can write with its own signature and Reply-To. These are yours, not the mailbox's.")}
											{t("Replies still go from the address the message was sent to.")}
										</p>
									</div>
									<div className="grid gap-2">
										<FieldLabel htmlFor="default-from">{t("New messages start from")}</FieldLabel>
										<select
											id="default-from"
											value={defaultFrom}
											onChange={(e) => setDefaultFrom(e.target.value)}
											className="h-8 max-w-md rounded-md border bg-transparent px-2 text-sm"
										>
											<option value="">{t("Mailbox address <{address}>", { address })}</option>
											{aliases.map((alias) => (
												<option key={alias} value={alias}>
													{`${aliasNames?.[alias] || address} <${alias}>`}
												</option>
											))}
										</select>
									</div>
									<div className="grid gap-3">
										{aliases.map((alias) => {
												const identity = aliasIdentities[normalizeAddress(alias)] ?? { replyTo: null };
											const custom = identity.signature !== undefined;
											return (
												<div key={alias} className="grid gap-2 rounded-md border p-2.5">
													<div className="truncate text-sm font-medium" title={alias}>
														{alias}
														{aliasNames?.[alias] ? <span className="text-muted-foreground"> · {aliasNames[alias]}</span> : null}
													</div>
													<div className="grid gap-1.5">
														<FieldLabel htmlFor={`alias-signature-${alias}`}>{t("Signature")}</FieldLabel>
														<select
															id={`alias-signature-${alias}`}
															aria-label={t("Signature for {alias}", { alias })}
															value={custom ? "custom" : "inherit"}
															onChange={(e) =>
																setAliasIdentity(alias, { signature: e.target.value === "custom" ? (identity.signature ?? "") : undefined })
															}
															className="h-8 max-w-md rounded-md border bg-transparent px-2 text-sm"
														>
															<option value="inherit">{t("Same as the mailbox")}</option>
															<option value="custom">{t("Custom")}</option>
														</select>
														{custom && (
															<textarea
																aria-label={t("Custom signature for {alias}", { alias })}
																rows={3}
																maxLength={10_000}
																value={identity.signature ?? ""}
																onChange={(e) => setAliasIdentity(alias, { signature: e.target.value })}
																placeholder={t("Leave empty for no signature from this alias")}
																className={textareaClass}
															/>
														)}
													</div>
													<div className="grid gap-1.5">
														<FieldLabel htmlFor={`alias-reply-to-${alias}`}>{t("Reply-To")}</FieldLabel>
														<Input
															id={`alias-reply-to-${alias}`}
															aria-label={t("Reply-To for {alias}", { alias })}
															value={identity.replyTo ?? ""}
															onChange={(e) => setAliasIdentity(alias, { replyTo: e.target.value || null })}
															placeholder={t("Leave empty to reply from the alias itself")}
														/>
													</div>
												</div>
											);
										})}
									</div>
								</section>
							)}
							<div className="grid gap-2">
								<FieldLabel htmlFor="undo-send">{t("Undo send")}</FieldLabel>
								<div className="flex items-center gap-2 text-sm">
									<span>{t("Send cancellation period:")}</span>
									<select
										id="undo-send"
										value={undoSendSeconds}
										onChange={(e) => setUndoSendSeconds(Number(e.target.value))}
										className="h-8 rounded-md border bg-transparent px-2 text-sm"
									>
										{UNDO_SEND_CHOICES.map((s) => (
											<option key={s} value={s}>
												{s === 0 ? t("Off") : t("{seconds} seconds", { seconds: s })}
											</option>
										))}
									</select>
								</div>
							</div>
							<div className="grid gap-2">
								<FieldLabel htmlFor="agent-send">{t("API token sends")}</FieldLabel>
								<select
									id="agent-send"
									value={agentSend}
									onChange={(e) => setAgentSend(e.target.value as MailboxSettings["agentSend"])}
									className="h-8 max-w-sm rounded-md border bg-transparent px-2 text-sm"
								>
									<option value="approve">{t("Wait for my approval (unless the recipient is allowed)")}</option>
									<option value="draft_only">{t("Only save drafts")}</option>
									<option value="auto">{t("Send automatically")}</option>
								</select>
								<p className="text-xs text-muted-foreground">
									{t("Applies to API tokens and MCP clients. People using the app always send straight away.")}</p>
								{agentSend === "approve" && (
									<AllowedRecipientsEditor value={allowedRecipients} onChange={setAllowedRecipients} />
								)}
							</div>
							<label className="flex items-center justify-between gap-4 text-sm">
								<span>
									<span className="font-medium">{t("Screen first-time senders")}</span>
									<span className="block text-xs text-muted-foreground">
										{t("Mail from someone you have never written to waits in the Screener until you allow or block them.")}</span>
								</span>
								<Switch checked={screener} onCheckedChange={setScreener} aria-label={t("Screen first-time senders")} />
							</label>
							<SpamSection mailboxId={mailboxId} enabled={spamFilter} onEnabledChange={setSpamFilter} />
							{myRole === "owner" && <MembersEditor mailboxId={mailboxId} />}
							<StorageSection mailboxId={mailboxId} />
						</TabsContent>

						<TabsContent value="vacation" className="grid gap-4 pt-3">
							{vacation && (
								<>
									<label className="flex items-center justify-between gap-4 text-sm">
										<span>
											<span className="font-medium">{t("Vacation responder")}</span>
											<span className="block text-xs text-muted-foreground">
												{t("Replies automatically to people who write to you, at most once every 4 days each.")}</span>
										</span>
										<Switch checked={vacation.enabled} onCheckedChange={(c) => setVac("enabled", c)} aria-label={t("Vacation responder")} />
									</label>
									<div className="grid gap-3 sm:grid-cols-2">
										<div className="grid gap-1.5">
											<FieldLabel htmlFor="vacation-first">{t("First day")}</FieldLabel>
											<Input id="vacation-first" type="date" value={firstDay} onChange={(e) => setFirstDay(e.target.value)} />
										</div>
										<div className="grid gap-1.5">
											<FieldLabel htmlFor="vacation-last">{t("Last day (optional)")}</FieldLabel>
											<Input id="vacation-last" type="date" value={lastDay} min={firstDay || undefined} onChange={(e) => setLastDay(e.target.value)} />
										</div>
									</div>
									<div className="grid gap-1.5">
										<FieldLabel htmlFor="vacation-subject">{t("Subject")}</FieldLabel>
										<Input
											id="vacation-subject"
											maxLength={500}
											value={vacation.subject}
											placeholder={t("Re: their subject")}
											onChange={(e) => setVac("subject", e.target.value)}
										/>
									</div>
									<div className="grid gap-1.5">
										<FieldLabel htmlFor="vacation-message">{t("Message")}</FieldLabel>
										<textarea
											id="vacation-message"
											rows={6}
											maxLength={10_000}
											value={vacation.message}
											onChange={(e) => setVac("message", e.target.value)}
											placeholder={t("I'm away until Monday and will reply when I'm back.")}
											className={textareaClass}
										/>
									</div>
									<label className="flex items-center gap-2 text-sm">
										<Checkbox checked={vacation.contactsOnly} onCheckedChange={(c) => setVac("contactsOnly", c === true)} />
										{t("Only send a response to my contacts and people I've written to")}</label>
									{vacationError && (
										<p role="alert" className="text-sm text-destructive">
											{vacationError}
										</p>
									)}
								</>
							)}
						</TabsContent>
					</form>
					) : (
						<p className="pt-3 text-sm text-muted-foreground">{t("Loading…")}</p>
					)
					)}

					<TabsContent value="filters" className="pt-3">
						<FiltersPanel mailboxId={mailboxId} labels={labels} initialQuery={filterQuery} />
					</TabsContent>
					{showDevice && (
						<TabsContent value="device">
							<DevicePanel mailboxId={mailboxId} address={address} />
						</TabsContent>
					)}
					{current !== "filters" && current !== "device" && (
						<div className="mt-6 flex justify-end border-t pt-4">
							<Button type="submit" form="settings-form" disabled={saving || !data || !!vacationError}>
								{t("Save changes")}</Button>
						</div>
					)}
				</div>
			<ConfirmDialog
				open={pendingTab !== null}
				onOpenChange={(open) => {
					if (!open) setPendingTab(null);
				}}
				title={t("Discard unsaved changes?")}
				description={t("The changes on this tab were not saved. Leaving now discards them.")}
				confirmLabel={t("Discard changes")}
				onConfirm={() => {
					const target = pendingTab;
					discardChanges();
					setPendingTab(null);
					if (target) selectTab(target);
				}}
			/>
			</Tabs>
	);
}

function formatBytes(n: number): string {
	const units = ["bytes", "KB", "MB", "GB", "TB"];
	let i = 0;
	while (n >= 1024 && i < units.length - 1) {
		n /= 1024;
		i++;
	}
	const unit = i === 0 && typeof document !== "undefined" && document.documentElement.lang.startsWith("zh") ? "字节" : units[i];
	return `${i === 0 ? n : n.toFixed(n < 10 ? 1 : 0)} ${unit}`;
}

/** Addresses and `@domain` entries tokens may send to without waiting for approval. */
function AllowedRecipientsEditor({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
	const { t } = useI18n();
	const [draft, setDraft] = useState("");
	const add = () => {
		const entry = draft.trim().toLowerCase();
		if (!entry) return;
		onChange([...new Set([...value, entry])]);
		setDraft("");
	};
	return (
		<div className="grid gap-2">
			<p className="text-sm font-medium">{t("Allowed recipients")}</p>
			{value.length > 0 ? (
				<ul className="flex flex-wrap gap-1.5" aria-label={t("Allowed recipients")}>
					{value.map((entry) => (
						<li key={entry} className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 font-mono text-xs">
							{entry}
							<Button
								type="button"
								variant="ghost"
								size="icon-sm"
								className="size-4 rounded-full"
								aria-label={t("Remove {entry}", { entry })}
								onClick={() => onChange(value.filter((v) => v !== entry))}
							>
								<X className="size-3" />
							</Button>
						</li>
					))}
				</ul>
			) : (
				<p className="text-xs text-muted-foreground">{t("Nobody yet: every token send waits for approval.")}</p>
			)}
			<div className="flex items-center gap-2">
				<Input
					aria-label={t("Recipient address or @domain to allow")}
					placeholder="person@example.com or @example.com"
					value={draft}
					onChange={(e) => setDraft(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === "Enter") {
							e.preventDefault();
							add();
						}
					}}
					className="h-8 max-w-sm"
				/>
				<Button type="button" variant="outline" size="sm" disabled={!draft.trim()} onClick={add}>
					{t("Allow")}</Button>
			</div>
		</div>
	);
}

/** Spam filtering and the senders this mailbox blocks. */
function SpamSection({ mailboxId, enabled, onEnabledChange }: { mailboxId: string; enabled: boolean; onEnabledChange: (on: boolean) => void }) {
	const { t } = useI18n();
	const queryClient = useQueryClient();
	const key = [...queryKeys.mailbox(mailboxId), "blocked-senders"] as const;
	const blocked = useQuery({
		queryKey: key,
		queryFn: () => apiFetch<BlockedSender[]>(`/mailboxes/${mailboxId}/blocked-senders`),
	});
	const [value, setValue] = useState("");
	const add = useMutation({
		mutationFn: (v: string) =>
			apiFetch<BlockedSender>(`/mailboxes/${mailboxId}/blocked-senders`, { method: "POST", body: JSON.stringify({ value: v }) }),
		onSuccess: (sender) => {
			toast(t("{address} blocked.", { address: sender.value }));
			setValue("");
			void queryClient.invalidateQueries({ queryKey: key });
		},
		onError: (err) => toast.error(t("Couldn't block the sender: {message}", { message: err.message })),
	});
	const remove = useMutation({
		mutationFn: (id: string) => apiFetch<void>(`/mailboxes/${mailboxId}/blocked-senders/${id}`, { method: "DELETE" }),
		onSuccess: () => {
				toast(t("Sender unblocked."));
			void queryClient.invalidateQueries({ queryKey: key });
		},
		onError: (err) => toast.error(t("Couldn't unblock the sender: {message}", { message: err.message })),
	});

	return (
		<section className="grid gap-3" aria-labelledby="spam-heading">
			<h3 id="spam-heading" className="text-sm font-medium">
				{t("Spam")}</h3>
			<label className="flex items-center justify-between gap-4 text-sm">
				<span>
					<span className="font-medium">{t("Move suspicious mail to Spam")}</span>
					<span className="block text-xs text-muted-foreground">
						{t("Mail from senders that fail SPF, DKIM and DMARC checks goes to Spam instead of the Inbox.")}</span>
				</span>
				<Switch checked={enabled} onCheckedChange={onEnabledChange} aria-label={t("Move suspicious mail to Spam")} />
			</label>
			<div className="grid gap-2">
				<p className="text-sm font-medium">{t("Blocked senders")}</p>
				{blocked.isPending ? (
					<p className="text-sm text-muted-foreground">{t("Loading…")}</p>
				) : blocked.isError ? (
					<p className="text-sm text-destructive">Couldn't load blocked senders: {blocked.error.message}</p>
				) : blocked.data.length === 0 ? (
					<p className="text-sm text-muted-foreground">{t("Nobody is blocked. Mail from blocked senders goes to Spam.")}</p>
				) : (
					<ul className="divide-y rounded-md border">
						{blocked.data.map((b) => (
							<li key={b.id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
								<ShieldAlert className="size-4 shrink-0 text-muted-foreground" aria-hidden />
								<span className="min-w-0 flex-1 truncate font-mono text-xs">
									{b.value}
									{b.kind === "domain" && <span className="ml-1 font-sans text-muted-foreground">{t("(whole domain)")}</span>}
								</span>
								<Button variant="ghost" size="icon-sm" aria-label={t("Unblock {address}", { address: b.value })} onClick={() => remove.mutate(b.id)} disabled={remove.isPending}>
									<Trash2 className="size-4" />
								</Button>
							</li>
						))}
					</ul>
				)}
				<div className="flex items-center gap-2">
					<Input
						aria-label={t("Address or domain to block")}
						placeholder="person@example.com or example.com"
						value={value}
						onChange={(e) => setValue(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Enter") {
								e.preventDefault();
								if (value.trim()) add.mutate(value.trim());
							}
						}}
						className="h-8 max-w-sm"
					/>
					<Button type="button" variant="outline" size="sm" disabled={!value.trim() || add.isPending} onClick={() => add.mutate(value.trim())}>
						{t("Block")}</Button>
				</div>
			</div>
		</section>
	);
}

/** Owners manage who can open this mailbox. The server refuses to remove the last owner. */
function MembersEditor({ mailboxId }: { mailboxId: string }) {
	const { t } = useI18n();
	const { data: members } = useMailboxMembers(mailboxId);
	const queryClient = useQueryClient();
	const [email, setEmail] = useState("");
	const [role, setRole] = useState<MailboxRole>("member");
	const refresh = () => {
		void queryClient.invalidateQueries({ queryKey: queryKeys.members(mailboxId) });
		void queryClient.invalidateQueries({ queryKey: queryKeys.me });
	};
	const save = useMutation({
		mutationFn: ({ address, nextRole }: { address: string; nextRole: MailboxRole }) =>
			apiFetch<Member>(`/mailboxes/${mailboxId}/members/${encodeURIComponent(address)}`, {
				method: "PUT",
				body: JSON.stringify({ role: nextRole }),
			}),
		onSuccess: () => {
			toast(t("Member saved."));
			refresh();
		},
		onError: (err) => toast.error(err.message),
	});
	const remove = useMutation({
		mutationFn: (address: string) =>
			apiFetch(`/mailboxes/${mailboxId}/members/${encodeURIComponent(address)}`, { method: "DELETE" }),
		onSuccess: () => {
			toast(t("Member removed."));
			refresh();
		},
		onError: (err) => toast.error(err.message),
	});
	return (
		<section className="grid gap-3 rounded-lg border p-3" aria-labelledby="members-heading">
			<div>
				<h3 id="members-heading" className="text-sm font-medium">
					{t("People with access")}
				</h3>
				<p className="mt-0.5 text-xs text-muted-foreground">
					{t("Owners and members can send and change mail. A viewer can only read. An owner can manage this list.")}
				</p>
			</div>
			<ul className="divide-y rounded-md border">
				{members?.map((member) => (
					<li key={member.userEmail} className="flex flex-wrap items-center gap-2 p-2 text-sm">
						<span className="min-w-0 flex-1 truncate">{member.userEmail}</span>
						<select
							aria-label={`Role for ${member.userEmail}`}
							value={member.role}
							onChange={(e) => save.mutate({ address: member.userEmail, nextRole: e.target.value as MailboxRole })}
							className="h-8 rounded-md border bg-transparent px-2 text-sm"
						>
							<option value="owner">{t("Owner")}</option>
							<option value="member">{t("Member")}</option>
							<option value="viewer">{t("Viewer")}</option>
						</select>
						<Button type="button" variant="ghost" size="icon-sm" onClick={() => remove.mutate(member.userEmail)} aria-label={t("Remove {address}", { address: member.userEmail })}>
							<X className="size-4" />
						</Button>
					</li>
				))}
			</ul>
			<div className="flex flex-wrap items-end gap-2">
				<div className="grid gap-1.5">
					<FieldLabel htmlFor="member-email">{t("Add a person")}</FieldLabel>
					<Input
						id="member-email"
						type="email"
						placeholder="person@example.com"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						className="h-8 max-w-xs"
					/>
				</div>
				<select
					aria-label={t("Role for the new person")}
					value={role}
					onChange={(e) => setRole(e.target.value as MailboxRole)}
					className="h-8 rounded-md border bg-transparent px-2 text-sm"
				>
					<option value="member">{t("Member")}</option>
					<option value="owner">{t("Owner")}</option>
					<option value="viewer">{t("Viewer")}</option>
				</select>
				<Button
					type="button"
					size="sm"
					disabled={!email.trim() || save.isPending}
					onClick={() => save.mutate({ address: email.trim(), nextRole: role })}
				>
					{t("Add")}
				</Button>
			</div>
		</section>
	);
}

/** How much the mailbox holds, a full export, and the age-based cleanup policy. */
function StorageSection({ mailboxId }: { mailboxId: string }) {
	const { t } = useI18n();
	const usage = useQuery({
		queryKey: [...queryKeys.mailbox(mailboxId), "usage"],
		queryFn: () => apiFetch<MailboxUsage>(`/mailboxes/${mailboxId}/usage`),
	});
	const { data: settings } = useSettings(mailboxId);
	const percent = usage.data ? Math.min(100, (usage.data.databaseBytes / usage.data.databaseLimitBytes) * 100) : 0;
	const messagePercent = usage.data ? Math.min(100, (usage.data.messageBytes / usage.data.messageLimitBytes) * 100) : 0;
	return (
		<section className="grid gap-2" aria-labelledby="storage-heading">
			<h3 id="storage-heading" className="text-sm font-medium">
				{t("Storage")}
			</h3>
			{usage.data ? (
				<>
					<p className="text-sm text-muted-foreground">
						{t(usage.data.messages === 1 ? "{messages} message, {messageSize} of {messageLimit} soft R2 budget. Index and metadata: {databaseSize} of {databaseLimit}." : "{messages} messages, {messageSize} of {messageLimit} soft R2 budget. Index and metadata: {databaseSize} of {databaseLimit}.", {
							messages: usage.data.messages.toLocaleString(),
							messageSize: formatBytes(usage.data.messageBytes),
							messageLimit: formatBytes(usage.data.messageLimitBytes),
							databaseSize: formatBytes(usage.data.databaseBytes),
							databaseLimit: formatBytes(usage.data.databaseLimitBytes),
						})}
					</p>
					{messagePercent >= 80 && (
						<p className="text-sm text-amber-700 dark:text-amber-400">
							{t("This mailbox is using {percent}% of its soft R2 budget. Delete old mail or download an archive to keep storage costs down.", { percent: Math.round(messagePercent) })}
						</p>
					)}
					<div
						className="h-1.5 overflow-hidden rounded-full bg-muted"
						role="progressbar"
						aria-label={t("Mailbox database used")}
						aria-valuenow={Math.round(percent)}
						aria-valuemin={0}
						aria-valuemax={100}
					>
						<div className={percent > 90 ? "h-full bg-destructive" : "h-full bg-primary"} style={{ width: `${Math.max(percent, 1)}%` }} />
					</div>
					<p className="text-xs text-muted-foreground">
						{usage.data.snapshotCount > 0
							? t("{count} snapshots in R2: {size}.", { count: usage.data.snapshotCount, size: formatBytes(usage.data.snapshotBytes) })
							: t("No snapshots are kept for this mailbox.")}
					</p>
				</>
			) : (
				<p className="text-sm text-muted-foreground">{usage.isError ? t("Couldn't load usage.") : t("Loading…")}</p>
			)}
			<div>
				<Button variant="outline" size="sm" asChild>
					<a href={apiFileUrl(`/mailboxes/${mailboxId}/export.mbox`)} download>
						<Download aria-hidden /> {t("Download all mail (.mbox)")}</a>
				</Button>
			</div>
			<p className="text-xs text-muted-foreground">
				{t("Every message except unsent drafts, with its labels, in a file Thunderbird, Apple Mail and most mail tools can import.")}</p>
			{settings && <RetentionControls mailboxId={mailboxId} policy={settings.retention} />}
		</section>
	);
}

/** Age-based cleanup, with a preview before anything moves. */
function RetentionControls({ mailboxId, policy }: { mailboxId: string; policy: RetentionSettings }) {
	const { t } = useI18n();
	const queryClient = useQueryClient();
	const [draft, setDraft] = useState<RetentionSettings>(policy);
	const [confirmOpen, setConfirmOpen] = useState(false);
	useEffect(() => setDraft(policy), [policy]);

	const dirty =
		draft.enabled !== policy.enabled ||
		draft.archiveAfterDays !== policy.archiveAfterDays ||
		draft.trashAfterDays !== policy.trashAfterDays ||
		draft.keepStarred !== policy.keepStarred;
	const error =
		draft.enabled && draft.archiveAfterDays === null && draft.trashAfterDays === null
			? "Choose how old mail should be before it is archived or moved to Trash."
			: draft.archiveAfterDays !== null && draft.trashAfterDays !== null && draft.trashAfterDays < draft.archiveAfterDays
				? "Moving to Trash must be at least as old as moving out of the Inbox."
				: null;

	const save = useMutation({
		mutationFn: () =>
			apiFetch<MailboxSettings>(`/mailboxes/${mailboxId}/settings`, { method: "PATCH", body: JSON.stringify({ retention: draft }) }),
		onSuccess: (saved) => {
			queryClient.setQueryData(settingsKey(mailboxId), saved);
			toast(t("Retention saved."));
		},
		onError: (err) => toast.error(t("Couldn't save retention: {message}", { message: err.message })),
	});
	const preview = useMutation({
		mutationFn: (next: RetentionSettings) =>
			apiFetch<RetentionPreview>(`/mailboxes/${mailboxId}/retention/preview`, {
				method: "POST",
				body: JSON.stringify({
					archiveAfterDays: next.archiveAfterDays,
					trashAfterDays: next.trashAfterDays,
					keepStarred: next.keepStarred,
				}),
			}),
		onError: (err) => toast.error(t("Couldn't preview retention: {message}", { message: err.message })),
	});
	const run = useMutation({
		mutationFn: () => apiFetch<RetentionRunResult>(`/mailboxes/${mailboxId}/retention/run`, { method: "POST" }),
		onSuccess: (result) => {
			const parts = [
				result.archived > 0 ? t("archived {count} conversations", { count: result.archived }) : "",
				result.trashed > 0 ? t("moved {count} to Trash", { count: result.trashed }) : "",
			].filter(Boolean);
			toast(parts.length ? t("Retention {summary}.", { summary: parts.join(t(" and ")) }) : t("Nothing was old enough to move."));
			if (result.more) toast(t("There is more; the rest follows in the background."), { duration: 6000 });
			void queryClient.invalidateQueries({ queryKey: queryKeys.mailbox(mailboxId) });
		},
		onError: (err) => toast.error(t("Couldn't run retention: {message}", { message: err.message })),
	});
	const tested =
		preview.data && preview.variables && JSON.stringify(preview.variables) === JSON.stringify(draft) ? preview.data : null;
	const set = <K extends keyof RetentionSettings>(key: K, value: RetentionSettings[K]) => setDraft((current) => ({ ...current, [key]: value }));

	return (
		<section className="mt-3 grid gap-3 border-t pt-4" aria-labelledby="retention-heading">
			<div>
				<h4 id="retention-heading" className="text-sm font-medium">
					{t("Clean up old mail")}</h4>
				<p className="text-xs text-muted-foreground">
					{t("Runs daily in the background, a batch at a time. It looks at the newest message in a conversation, so an active conversation stays put. Trash is emptied after 30 days.")}
				</p>
			</div>
			<label className="flex items-center justify-between gap-4 text-sm">
				<span className="font-medium">{t("Clean up automatically")}</span>
				<Switch checked={draft.enabled} onCheckedChange={(enabled) => set("enabled", enabled)} aria-label={t("Clean up old mail automatically")} />
			</label>
			<div className="grid gap-3 sm:grid-cols-2">
				<label className="grid gap-1 text-sm">
					<span>{t("Move out of the Inbox after")}</span>
					<select
						aria-label={t("Archive age")}
						value={draft.archiveAfterDays ?? ""}
						disabled={!draft.enabled}
						onChange={(e) => set("archiveAfterDays", e.target.value === "" ? null : Number(e.target.value))}
						className="h-8 rounded-md border bg-transparent px-2 text-sm"
					>
						<option value="">{t("Never")}</option>
						{RETENTION_CHOICES.map((choice) => (
							<option key={choice.days} value={choice.days}>
								{t(choice.label)}
							</option>
						))}
					</select>
				</label>
				<label className="grid gap-1 text-sm">
					<span>{t("Move to Trash after")}</span>
					<select
						aria-label={t("Trash age")}
						value={draft.trashAfterDays ?? ""}
						disabled={!draft.enabled}
						onChange={(e) => set("trashAfterDays", e.target.value === "" ? null : Number(e.target.value))}
						className="h-8 rounded-md border bg-transparent px-2 text-sm"
					>
						<option value="">{t("Never")}</option>
						{RETENTION_CHOICES.map((choice) => (
							<option key={choice.days} value={choice.days}>
								{t(choice.label)}
							</option>
						))}
					</select>
				</label>
			</div>
			<label className="flex items-center gap-2 text-sm">
				<Checkbox checked={draft.keepStarred} onCheckedChange={(checked) => set("keepStarred", checked === true)} />
				{t("Keep starred conversations")}</label>
			<p className="text-xs text-muted-foreground">{t("Snoozed conversations, drafts, Trash, Spam and the Screener are never touched.")}</p>
			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}
			<div className="flex flex-wrap items-center gap-2">
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={!draft.enabled || !!error || preview.isPending}
					onClick={() => preview.mutate(draft)}
				>
					{preview.isPending ? t("Checking…") : t("Preview")}
				</Button>
				<Button type="button" size="sm" disabled={!dirty || !!error || save.isPending} onClick={() => save.mutate()}>
					{save.isPending ? t("Saving…") : t("Save retention")}
				</Button>
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={dirty || !policy.enabled || run.isPending}
					onClick={() => setConfirmOpen(true)}
					title={dirty ? t("Save the policy first") : undefined}
				>
					{run.isPending ? t("Cleaning…") : t("Clean up now")}
				</Button>
			</div>
			{tested && (
				<p role="status" className="text-xs text-muted-foreground">
					{t("Would archive {archive} conversations and move {trash} to Trash ({messages} messages, {size}).", {
						archive: tested.archive.conversations,
						trash: tested.trash.conversations,
						messages: tested.trash.messages,
						size: formatBytes(tested.trash.bytes),
					})}
					{tested.truncated && t(" This counts the first batch only.")}
					{tested.subjects.length > 0 && t(" Oldest: {subjects}", { subjects: tested.subjects.join(" · ") })}
				</p>
			)}
			<ConfirmDialog
				open={confirmOpen}
				onOpenChange={setConfirmOpen}
				title={t("Clean up old mail now?")}
				description={t("Matching conversations will leave the Inbox or move to Trash, where they are emptied after 30 days. The saved policy ({archive}/{trash} days) applies.", { archive: policy.archiveAfterDays ?? t("never"), trash: policy.trashAfterDays ?? t("never") })}
				confirmLabel={t("Clean up now")}
				onConfirm={() => run.mutate()}
			/>
		</section>
	);
}

const NO_ACTIONS: FilterActions = {
	archive: false,
	markRead: false,
	star: false,
	important: false,
	trash: false,
	labelId: null,
	forwardTo: null,
	neverSpam: false,
	assignTo: null,
};

function describeActions(a: FilterActions, labels: Label[] | undefined, t: (key: string, vars?: Record<string, string | number>) => string): string {
	const parts: string[] = [];
	if (a.archive) parts.push(t("Skip the Inbox"));
	if (a.markRead) parts.push(t("Mark as read"));
	if (a.star) parts.push(t("Star it"));
	if (a.important) parts.push(t("Mark as important"));
	if (a.labelId) parts.push(t("Apply label \"{name}\"", { name: labels?.find((l) => l.id === a.labelId)?.name ?? t("deleted label") }));
	if (a.forwardTo) parts.push(t("Forward to {address}", { address: a.forwardTo }));
	if (a.assignTo) parts.push(t("Assign to {email}", { email: a.assignTo }));
	if (a.neverSpam) parts.push(t("Never send to Spam"));
	if (a.trash) parts.push(t("Delete it"));
	return parts.join(", ");
}

function FiltersPanel({ mailboxId, labels, initialQuery }: { mailboxId: string; labels: Label[] | undefined; initialQuery?: string }) {
	const { t } = useI18n();
	const queryClient = useQueryClient();
	const filters = useQuery({
		queryKey: filtersKey(mailboxId),
		queryFn: () => apiFetch<MailFilter[]>(`/mailboxes/${mailboxId}/filters`),
	});
	const [query, setQuery] = useState(initialQuery ?? "");
	const [actions, setActions] = useState<FilterActions>(NO_ACTIONS);
	const [applyToExisting, setApplyToExisting] = useState(false);
	const [editing, setEditing] = useState<MailFilter | null>(null);
	useEffect(() => {
		if (initialQuery !== undefined) setQuery(initialQuery);
	}, [initialQuery]);

	const userLabels = labels?.filter((l) => l.type === "user") ?? [];
	const { data: members = [] } = useMailboxMembers(mailboxId);
	// A viewer can read mail but not work on it, so a filter can't hand them a conversation.
	const assignable = members.filter((m) => m.role !== "viewer");
	const anyAction =
		actions.archive ||
		actions.markRead ||
		actions.star ||
		actions.important ||
		actions.trash ||
		!!actions.labelId ||
		!!actions.forwardTo ||
		!!actions.assignTo ||
		actions.neverSpam;
	const set = <K extends keyof FilterActions>(key: K, value: FilterActions[K]) => setActions((a) => ({ ...a, [key]: value }));

	const create = useMutation({
		mutationFn: () =>
			apiFetch<{ filter: MailFilter; applied: number }>(`/mailboxes/${mailboxId}/filters`, {
				method: "POST",
				body: JSON.stringify({ query: query.trim(), actions, applyToExisting }),
			}),
		onSuccess: ({ applied }) => {
			toast(applyToExisting ? t(applied === 1 ? "Filter created and applied to {count} conversation." : "Filter created and applied to {count} conversations.", { count: applied }) : t("Filter created."));
			setQuery("");
			setActions(NO_ACTIONS);
			setApplyToExisting(false);
			void queryClient.invalidateQueries({ queryKey: filtersKey(mailboxId) });
			if (applyToExisting) void queryClient.invalidateQueries({ queryKey: [...queryKeys.mailbox(mailboxId), "threads"] });
		},
		onError: (err) => toast.error(t("Couldn't create the filter: {message}", { message: err.message })),
	});
	const remove = useMutation({
		mutationFn: (id: string) => apiFetch<void>(`/mailboxes/${mailboxId}/filters/${id}`, { method: "DELETE" }),
		onSuccess: () => {
				toast(t("Filter deleted."));
			void queryClient.invalidateQueries({ queryKey: filtersKey(mailboxId) });
		},
		onError: (err) => toast.error(t("Couldn't delete the filter: {message}", { message: err.message })),
	});
	const resetForm = () => {
		setEditing(null);
		setQuery("");
		setActions(NO_ACTIONS);
		setApplyToExisting(false);
	};
	const update = useMutation({
		mutationFn: ({ id, patch }: { id: string; patch: Partial<Pick<MailFilter, "query" | "actions" | "enabled">> }) =>
			apiFetch<MailFilter>(`/mailboxes/${mailboxId}/filters/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
		onSuccess: () => {
			toast(editing ? "Filter saved." : "Filter updated.");
			resetForm();
			void queryClient.invalidateQueries({ queryKey: filtersKey(mailboxId) });
		},
		onError: (err) => toast.error(t("Couldn't update the filter: {message}", { message: err.message })),
	});
	const reorder = useMutation({
		mutationFn: (ids: string[]) =>
			apiFetch<MailFilter[]>(`/mailboxes/${mailboxId}/filters/reorder`, { method: "POST", body: JSON.stringify({ ids }) }),
		onSuccess: (list) => queryClient.setQueryData(filtersKey(mailboxId), list),
		onError: (err) => toast.error(t("Couldn't reorder the filters: {message}", { message: err.message })),
	});
	const setEnabled = useMutation({
		mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
			apiFetch<MailFilter>(`/mailboxes/${mailboxId}/filters/${id}`, { method: "PATCH", body: JSON.stringify({ enabled }) }),
		onSuccess: (filter) => {
			toast(filter.enabled ? "Filter resumed." : "Filter paused.");
			void queryClient.invalidateQueries({ queryKey: filtersKey(mailboxId) });
		},
		onError: (err) => toast.error(t("Couldn't update the filter: {message}", { message: err.message })),
	});
	const move = (index: number, direction: -1 | 1) => {
		const list = filters.data ?? [];
		const target = index + direction;
		if (!list[index] || !list[target]) return;
		const ids = list.map((f) => f.id);
		[ids[index], ids[target]] = [ids[target]!, ids[index]!];
		reorder.mutate(ids);
	};
	// A preview is for the query as it is now; editing the box makes the old answer stale.
	const preview = useMutation({
		mutationFn: (text: string) =>
			apiFetch<FilterPreview>(`/mailboxes/${mailboxId}/filters/preview`, { method: "POST", body: JSON.stringify({ query: text }) }),
		onError: (err) => toast.error(t("Couldn't test the filter: {message}", { message: err.message })),
	});
	const tested = preview.data && preview.variables === query.trim() ? preview.data : null;

	return (
		<div className="grid gap-6">
			<section className="grid gap-2" aria-labelledby="filters-existing">
				<h3 id="filters-existing" className="text-sm font-medium">
					{t("Filters for incoming mail")}</h3>
				{filters.isPending ? (
					<p className="text-sm text-muted-foreground">{t("Loading…")}</p>
				) : filters.isError ? (
					<p className="text-sm text-destructive">Couldn't load filters: {filters.error.message}</p>
				) : filters.data.length === 0 ? (
					<p className="text-sm text-muted-foreground">{t("No filters yet.")}</p>
				) : (
					<ul className="divide-y rounded-md border">
						{filters.data.map((f, index) => (
							<li key={f.id} className={`flex items-center gap-2 px-3 py-2 text-sm ${f.enabled ? "" : "opacity-60"}`}>
								<span className="w-4 shrink-0 text-right text-xs text-muted-foreground tabular-nums">{index + 1}.</span>
								<Checkbox
									checked={f.enabled}
									aria-label={f.enabled ? t("Pause filter {query}", { query: f.query }) : t("Resume filter {query}", { query: f.query })}
									onCheckedChange={(checked) => setEnabled.mutate({ id: f.id, enabled: checked === true })}
								/>
								<div className="min-w-0 flex-1">
									<p className="truncate font-mono text-xs">
										{f.query}
										{!f.enabled && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 font-sans text-[11px] text-muted-foreground">{t("Paused")}</span>}
									</p>
									<p className="truncate text-muted-foreground">{describeActions(f.actions, labels, t)}</p>
								</div>
								<Button
									variant="ghost"
									size="icon-sm"
									aria-label={t("Move filter {query} up", { query: f.query })}
									disabled={index === 0 || reorder.isPending}
									onClick={() => move(index, -1)}
								>
									<ArrowUp className="size-4" />
								</Button>
								<Button
									variant="ghost"
									size="icon-sm"
									aria-label={t("Move filter {query} down", { query: f.query })}
									disabled={index === filters.data.length - 1 || reorder.isPending}
									onClick={() => move(index, 1)}
								>
									<ArrowDown className="size-4" />
								</Button>
								<Button
									variant="ghost"
									size="icon-sm"
									aria-label={t("Edit filter {query}", { query: f.query })}
									onClick={() => {
										setEditing(f);
										setQuery(f.query);
										setActions(f.actions);
										setApplyToExisting(false);
									}}
								>
									<Pencil className="size-4" />
								</Button>
								<Button
									variant="ghost"
									size="icon-sm"
									aria-label={t("Delete filter {query}", { query: f.query })}
									disabled={remove.isPending}
									onClick={() => remove.mutate(f.id)}
								>
									<Trash2 className="size-4" />
								</Button>
							</li>
						))}
					</ul>
				)}
				<p className="text-xs text-muted-foreground">
					{t("Rules run in this order. A conversation assigned by more than one rule goes to the first matching rule that names someone.")}</p>
			</section>

			<form
				className="grid gap-3"
				aria-labelledby="filters-new"
				onSubmit={(e) => {
					e.preventDefault();
					if (!query.trim() || !anyAction) return;
					if (editing) update.mutate({ id: editing.id, patch: { query: query.trim(), actions } });
					else create.mutate();
				}}
			>
				<h3 id="filters-new" className="text-sm font-medium">
					{editing ? t("Edit filter") : t("Create a new filter")}
				</h3>
				<div className="grid gap-1.5">
					<FieldLabel htmlFor="filter-query">{t("Matches")}</FieldLabel>
					<Input
						id="filter-query"
						value={query}
						maxLength={1000}
						placeholder="from:news@example.com has:attachment"
						className="font-mono text-xs"
						onChange={(e) => setQuery(e.target.value)}
					/>
					<p className="text-xs text-muted-foreground">{t("Uses the same syntax as search. Applies to new mail as it arrives.")}</p>
					{tested && (
						<p className="text-xs text-muted-foreground" role="status">
							{tested.truncated
								? t("Matches {count}+ conversations", { count: tested.conversations })
								: tested.conversations === 1
									? t("Matches {count} conversation", { count: tested.conversations })
									: t("Matches {count} conversations", { count: tested.conversations })}
							{tested.subjects.length > 0 && t(": {subjects}", { subjects: tested.subjects.join(" · ") })}
						</p>
					)}
				</div>
				<fieldset className="grid gap-2 text-sm">
					<legend className="mb-1 text-sm">{t("When a message arrives that matches:")}</legend>
					{(
						[
							["archive", t("Skip the Inbox (Archive it)")],
							["markRead", t("Mark as read")],
							["star", t("Star it")],
							["important", t("Mark as important")],
							["trash", t("Delete it")],
						] as const
					).map(([key, text]) => (
						<label key={key} className="flex items-center gap-2">
							<Checkbox checked={actions[key]} onCheckedChange={(c) => set(key, c === true)} />
							{text}
						</label>
					))}
					<label className="flex items-center gap-2">
						<Checkbox
							checked={!!actions.labelId}
							disabled={!userLabels.length}
							onCheckedChange={(c) => set("labelId", c === true ? (userLabels[0]?.id ?? null) : null)}
						/>
						{t("Apply the label:")}<select
							aria-label={t("Label to apply")}
							value={actions.labelId ?? ""}
							disabled={!userLabels.length}
							onChange={(e) => set("labelId", e.target.value || null)}
							className="h-7 rounded-md border bg-transparent px-2 text-sm"
						>
							<option value="">{userLabels.length ? t("Choose label…") : t("No labels yet")}</option>
							{userLabels.map((l) => (
								<option key={l.id} value={l.id}>
									{l.name}
								</option>
							))}
						</select>
					</label>
					{assignable.length > 0 && (
						<label className="flex flex-wrap items-center gap-2">
							<Checkbox
								aria-label={t("Assign conversations")}
								checked={!!actions.assignTo}
								onCheckedChange={(c) => set("assignTo", c === true ? (assignable[0]?.userEmail ?? null) : null)}
							/>
							{t("Assign it to:")}<select
								aria-label={t("Member to assign")}
								value={actions.assignTo ?? ""}
								disabled={!actions.assignTo}
								onChange={(e) => set("assignTo", e.target.value || null)}
								className="h-7 rounded-md border bg-transparent px-2 text-sm"
							>
								<option value="">{t("Choose member…")}</option>
								{assignable.map((m) => (
									<option key={m.userEmail} value={m.userEmail}>
										{m.userEmail}
									</option>
								))}
							</select>
						</label>
					)}
					<label className="flex items-center gap-2">
						<Checkbox checked={actions.neverSpam} onCheckedChange={(c) => set("neverSpam", c === true)} />
						{t("Never send it to Spam")}</label>
					<label className="flex flex-wrap items-center gap-2">
						<Checkbox
							checked={actions.forwardTo !== null}
							onCheckedChange={(c) => set("forwardTo", c === true ? "" : null)}
						/>
						{t("Forward a copy to:")}<Input
							type="email"
							aria-label={t("Forwarding address")}
							placeholder="person@example.com"
							value={actions.forwardTo ?? ""}
							disabled={actions.forwardTo === null}
							onChange={(e) => set("forwardTo", e.target.value)}
							className="h-7 max-w-[16rem]"
						/>
					</label>
				</fieldset>
				{!editing && (
					<label className="flex items-center gap-2 text-sm">
						<Checkbox checked={applyToExisting} onCheckedChange={(c) => setApplyToExisting(c === true)} />
						{t("Also apply filter to matching conversations (assignment only fills conversations with no owner)")}</label>
				)}
				<div className="flex flex-wrap items-center gap-2">
					<Button type="submit" disabled={!query.trim() || !anyAction || create.isPending || update.isPending}>
						{editing ? t("Save filter") : t("Create filter")}
					</Button>
					{editing && (
						<Button type="button" variant="ghost" onClick={resetForm}>
							{t("Cancel edit")}</Button>
					)}
					<Button
						type="button"
						variant="outline"
						disabled={!query.trim() || preview.isPending}
						onClick={() => preview.mutate(query.trim())}
					>
						{preview.isPending ? t("Testing…") : t("Test")}
					</Button>
				</div>
			</form>
		</div>
	);
}
