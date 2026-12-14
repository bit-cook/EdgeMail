import { useI18n } from "~/lib/i18n";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Archive, ChevronDown, ChevronRight, Inbox, Mail, MailOpen, Paperclip, RefreshCw, Star, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import type { Label, ThreadDetail, ThreadSummary } from "../../../shared/api";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "~/components/ui/dropdown-menu";
import { Skeleton } from "~/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip";
import { useMediaQuery } from "~/hooks/use-media-query";
import { useSwipe } from "~/hooks/use-swipe";
import { Actions, type MailActions } from "~/lib/actions";
import { apiFetch, queryKeys, useThreads } from "~/lib/api";
import type { Composer } from "~/lib/compose-store";
import { draftsApi } from "~/lib/compose-store";
import { visibleLabelChips } from "~/lib/folders";
import { formatListDate, participantsLabel } from "~/lib/format";
import { cn } from "~/lib/utils";
import { listCursor, useShortcuts, useShortcutsEnabled } from "~/lib/shortcuts";
import { formatSnoozeTime } from "~/lib/snooze";
import { ActionBar } from "./ActionBar";
import { AssigneeBadge } from "./AssignmentMenu";
import { ConfirmDialog } from "./LabelDialog";
import { DeliveryChip } from "./DeliveryChip";
import { SnoozeMenu } from "./SnoozeMenu";
import { SplitViewMenu } from "./SplitViewMenu";

interface ThreadListProps {
	mailboxId: string;
	mailboxAddress: string;
	folderSegment: string;
	labelId: string;
	folderName: string;
	labels: Label[] | undefined;
	actions: MailActions;
	composer: Composer;
	/** Show search results for this query instead of the label's threads. */
	query?: string;
	/** A read-only delegate: no selection, actions, swipes or composer. */
	readOnly?: boolean;
	/** Off while a conversation is open beside the list, so its shortcuts win. */
	shortcutsEnabled?: boolean;
	/** The conversation shown in the reading pane, kept under the keyboard cursor. */
	activeThreadId?: string;
	/** A side-by-side pane is narrower than the full page: trim the row to fit. */
	compact?: boolean;
	/** Open the first readable conversation when split view has no selection yet. */
	autoSelect?: boolean;
}

const ROW_HEIGHT = 44;
const ROW_HEIGHT_MOBILE = 80;

type SelectPreset = "all" | "none" | "read" | "unread" | "starred" | "unstarred";

export function ThreadList({ mailboxId, mailboxAddress, folderSegment, labelId, folderName, labels, actions, composer, query: search, readOnly = false, shortcutsEnabled = true, activeThreadId, compact = false, autoSelect = false }: ThreadListProps) {
	const { t } = useI18n();
	const query = useThreads(mailboxId, labelId, search);
	const hrefSuffix = search !== undefined ? `?q=${encodeURIComponent(search)}` : "";
	const queryClient = useQueryClient();

	// A conversation that is only a draft or a scheduled message opens in a compose window, like Gmail.
	const openDraft = async (thread: ThreadSummary) => {
			try {
			const detail = await queryClient.fetchQuery({
				queryKey: queryKeys.thread(mailboxId, thread.id),
				queryFn: () => apiFetch<ThreadDetail>(`/mailboxes/${mailboxId}/threads/${thread.id}`),
			});
			const draft = detail.messages.find((m) => m.labelIds.includes("DRAFT"));
			if (draft) {
				composer.openDraft(draft.id, draft.subject || t("New Message"));
				return;
			}
			const scheduled = detail.messages.find((m) => m.labelIds.includes("OUTBOX"));
			if (scheduled) {
				// Editing a scheduled message cancels the schedule, as in Gmail.
				const unscheduled = await draftsApi.cancelSend(mailboxId, scheduled.id);
				composer.openDraft(unscheduled.id, unscheduled.subject || t("New Message"));
				toast(t("Schedule cancelled. The message is a draft again."));
			}
		} catch (err) {
			toast.error(t("Couldn't open the draft: {message}", { message: (err as Error).message }));
		}
	};
	const threads = useMemo(() => query.data?.pages.flatMap((p) => p.threads) ?? [], [query.data]);
	const scrollRef = useRef<HTMLDivElement>(null);
	const mobile = useMediaQuery("(max-width: 767px)");
	const [selected, setSelected] = useState<Set<string>>(new Set());
	/** "Select all" past the loaded page: actions apply to the whole folder. */
	const [selectAll, setSelectAll] = useState(false);
	const [confirmEmpty, setConfirmEmpty] = useState(false);
	const folderTotal = labels?.find((l) => l.id === labelId)?.total ?? 0;
	const canSelectAll = search === undefined && labelId !== "ALL" && folderTotal > threads.length;

	// Drop selections for threads that left the list (archived, deleted elsewhere…).
	useEffect(() => {
		setSelected((prev) => {
			const present = new Set(threads.map((t) => t.id));
			const next = new Set([...prev].filter((id) => present.has(id)));
			return next.size === prev.size ? prev : next;
		});
	}, [threads]);

	const virtualizer = useVirtualizer({
		count: threads.length,
		getScrollElement: () => scrollRef.current,
		estimateSize: () => (mobile ? ROW_HEIGHT_MOBILE : ROW_HEIGHT),
		overscan: 10,
	});
	useEffect(() => virtualizer.measure(), [mobile, virtualizer]);

	// Load the next page as the user nears the bottom.
	const items = virtualizer.getVirtualItems();
	const lastIndex = items.at(-1)?.index ?? -1;
	useEffect(() => {
		if (lastIndex >= threads.length - 10 && query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage();
	}, [lastIndex, threads.length, query]);

	// Keyboard cursor (j/k), Gmail's blue bar. Starts on the conversation last opened.
	const navigate = useNavigate();
	const shortcutsOn = useShortcutsEnabled();
	const [cursor, setCursor] = useState(0);
	const [cursorShown, setCursorShown] = useState(false);
	const [snoozeRow, setSnoozeRow] = useState<string | null>(null);
	const [barSnoozeOpen, setBarSnoozeOpen] = useState(false);
	const restored = useRef(false);
	useEffect(() => {
		if (restored.current || !threads.length) return;
		restored.current = true;
		const i = threads.findIndex((t) => t.id === listCursor.lastThreadId);
		if (i >= 0) {
			setCursor(i);
			setCursorShown(true);
			virtualizer.scrollToIndex(i, { align: "auto" });
		}
	}, [threads, virtualizer]);
	// In split view, j/k in the reading pane moves the list selection with it.
	useEffect(() => {
		if (!activeThreadId) return;
		const i = threads.findIndex((t) => t.id === activeThreadId);
		if (i < 0) return;
		setCursor(i);
		setCursorShown(true);
		virtualizer.scrollToIndex(i, { align: "auto" });
	}, [activeThreadId, threads, virtualizer]);
	const at = Math.min(cursor, threads.length - 1);
	const cursorThread = at >= 0 ? threads[at] : undefined;
	const hrefFor = (t: ThreadSummary) => `/mail/${mailboxId}/${folderSegment}/${t.id}${hrefSuffix}`;
	const isDraftOnly = (t: ThreadSummary) => t.messageCount === 1 && (t.labelIds.includes("DRAFT") || t.scheduledFor !== null);

	// In split view, keep the reading pane useful instead of leaving a large blank area.
	useEffect(() => {
		if (!autoSelect || !threads.length) return;
		const first = threads.find((thread) => !isDraftOnly(thread));
		if (!first) return;
		navigate(hrefFor(first), { replace: true });
	}, [autoSelect, threads, navigate, mailboxId, folderSegment, hrefSuffix]);

	const move = (step: number) => {
		if (!threads.length) return;
		const next = cursorShown ? Math.max(0, Math.min(threads.length - 1, at + step)) : at;
		setCursor(next);
		setCursorShown(true);
		virtualizer.scrollToIndex(next, { align: "auto" });
	};
	const open = () => {
		if (!cursorShown) return setCursorShown(true);
		if (!cursorThread) return;
		if (isDraftOnly(cursorThread)) return void openDraft(cursorThread);
		listCursor.lastThreadId = cursorThread.id;
		navigate(hrefFor(cursorThread));
	};
	/** Selected conversations, or the one under the cursor. */
	const keyTargets = () => {
		const chosen = threads.filter((t) => selected.has(t.id));
		// The cursor only counts once it's visible, so a stray key can't act on an unseen row.
		return chosen.length ? chosen : cursorShown && cursorThread ? [cursorThread] : [];
	};
	const act = (delta: Parameters<MailActions["modify"]>[1], verb: string) => {
		const targets = keyTargets();
		if (!targets.length) return;
		const n = targets.length;
		void actions.modify(
			targets.map((t) => t.id),
			delta,
			verb ? { message: n === 1 ? t("Conversation {verb}.", { verb }) : t("{count} conversations {verb}.", { count: n, verb }) } : {},
		);
	};
	const inTrashOrSpam = labelId === "TRASH" || labelId === "SPAM";
	useShortcuts(
		shortcutsEnabled
			? {
					j: () => move(1),
					k: () => move(-1),
					o: open,
					Enter: open,
					x: () => {
						if (readOnly || !cursorThread) return;
						setCursorShown(true);
						toggle(cursorThread.id, !selected.has(cursorThread.id));
					},
					s: () => {
						if (readOnly) return;
						const targets = keyTargets();
						if (targets.length) act(targets.every((t) => t.labelIds.includes("STARRED")) ? Actions.unstar : Actions.star, "");
					},
					e: () => !readOnly && !inTrashOrSpam && act(Actions.archive, t("archived")),
					"#": () => !readOnly && labelId !== "TRASH" && act(Actions.trash, t("moved to Trash")),
					"!": () => !readOnly && labelId !== "SPAM" && act(Actions.spam, t("marked as spam")),
					I: () => !readOnly && act(Actions.markRead, t("marked as read")),
					U: () => !readOnly && act(Actions.markUnread, t("marked as unread")),
					m: () => {
						if (readOnly) return;
						const targets = keyTargets();
						if (!targets.length) return;
						if (targets.every((t) => t.labelIds.includes("MUTED"))) act(Actions.unmute, t("unmuted"));
						else act(Actions.mute, t("muted"));
					},
					b: () => {
						if (readOnly || inTrashOrSpam) return;
						if (selected.size) setBarSnoozeOpen(true);
						else if (cursorThread && cursorShown) {
							setCursorShown(true);
							setSnoozeRow(cursorThread.id);
						}
					},
				}
			: {},
		1,
	);

	const selectedThreads = threads.filter((t) => selected.has(t.id));
	const allSelected = threads.length > 0 && selectedThreads.length === threads.length;

	const select = (preset: SelectPreset) => {
		setSelectAll(false);
		const match: Record<SelectPreset, (t: ThreadSummary) => boolean> = {
			all: () => true,
			none: () => false,
			read: (t) => !t.unread,
			unread: (t) => t.unread,
			starred: (t) => t.labelIds.includes("STARRED"),
			unstarred: (t) => !t.labelIds.includes("STARRED"),
		};
		setSelected(new Set(threads.filter(match[preset]).map((t) => t.id)));
	};

	const selectEverything = () => {
		setSelected(new Set());
		setSelectAll(true);
	};

	const clearSelection = () => {
		setSelected(new Set());
		setSelectAll(false);
	};

	const toggle = (id: string, on: boolean) => {
		setSelectAll(false);
		setSelected((prev) => {
			const next = new Set(prev);
			if (on) next.add(id);
			else next.delete(id);
			return next;
		});
	};

	return (
		<div className="flex h-full min-h-0 flex-col">
			<div className="flex h-12 shrink-0 items-center gap-1 border-b px-2">
				{!readOnly && (
					<div className="flex items-center rounded-md pl-2 hover:bg-mail-hover">
						<Checkbox
							checked={selectAll || allSelected ? true : selectedThreads.length ? "indeterminate" : false}
							onCheckedChange={(c) => (c === true ? select("all") : clearSelection())}
							aria-label={selectAll || allSelected ? t("Deselect all") : t("Select all")}
							disabled={threads.length === 0}
						/>
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button variant="ghost" size="icon-xs" aria-label={t("Select…")} disabled={threads.length === 0}>
									<ChevronDown className="size-3" />
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent align="start">
								<DropdownMenuItem onSelect={() => select("all")}>{t("All on this page")}</DropdownMenuItem>
								{canSelectAll && (
									<DropdownMenuItem onSelect={selectEverything}>
										{t("All {count} in {folder}", { count: folderTotal, folder: folderName })}
									</DropdownMenuItem>
								)}
{([
									["none", t("none")],
									["read", t("read")],
									["unread", t("unread")],
									["starred", t("starred")],
									["unstarred", t("unstarred")],
								] as const).map(([value, label]) => (
									<DropdownMenuItem key={value} onSelect={() => select(value)} className="capitalize">
										{label}
									</DropdownMenuItem>
								))}
							</DropdownMenuContent>
						</DropdownMenu>
					</div>
				)}

				{!readOnly && (selectedThreads.length > 0 || selectAll) ? (
					<ActionBar
						mailboxId={mailboxId}
						targets={selectedThreads}
						currentLabelId={labelId}
						labels={labels}
						actions={actions}
						onDone={(effect) => effect === "removed" && clearSelection()}
						snoozeOpen={barSnoozeOpen}
						onSnoozeOpenChange={setBarSnoozeOpen}
						bulk={selectAll ? { labelId, count: folderTotal } : null}
					/>
				) : (
					<>
						{(labelId === "TRASH" || labelId === "SPAM") && folderTotal > 0 && (
							<Button variant="ghost" size="sm" onClick={() => setConfirmEmpty(true)}>
								Empty {labelId === "TRASH" ? t("Trash") : t("Spam")}
							</Button>
						)}
						<Tooltip>
							<TooltipTrigger asChild>
								<Button
									variant="ghost"
									size="icon"
									className="rounded-full"
									aria-label={t("Refresh")}
									onClick={() => query.refetch()}
									disabled={query.isFetching}
								>
									<RefreshCw className={cn("size-4", query.isFetching && "animate-spin")} />
								</Button>
							</TooltipTrigger>
							<TooltipContent>{t("Refresh")}</TooltipContent>
						</Tooltip>
					</>
				)}

				<span className="text-muted-foreground ml-auto pr-2 text-xs tabular-nums">
					{selectAll
						? t("{count} selected", { count: folderTotal })
						: selectedThreads.length > 0
							? t("{count} selected", { count: selectedThreads.length })
							: threads.length > 0 && t("1–{count}{more}", { count: threads.length, more: query.hasNextPage ? t(" of many") : "" })}
				</span>
				<SplitViewMenu />
			</div>

			{!readOnly && !selectAll && allSelected && canSelectAll && (
				<div className="flex flex-wrap items-center justify-center gap-1 border-b bg-mail-hover/60 px-3 py-1.5 text-xs">
{t("All {count} on this page are selected.", { count: threads.length })}
				<Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={selectEverything}>
					{t("Select all {count} in {folder}", { count: folderTotal, folder: folderName })}
					</Button>
				</div>
			)}
			{!readOnly && selectAll && (
				<div className="flex flex-wrap items-center justify-center gap-1 border-b bg-mail-hover/60 px-3 py-1.5 text-xs">
					{t("All {count} conversations in {folder} are selected.", { count: folderTotal, folder: folderName })}
					<Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={clearSelection}>
						{t("Clear selection")}</Button>
				</div>
			)}

			{query.isPending ? (
				<ListSkeleton />
			) : query.isError ? (
				<p className="p-8 text-center text-sm text-destructive">Couldn't load conversations: {query.error.message}</p>
			) : threads.length === 0 ? (
				<p className="text-muted-foreground p-10 text-center text-sm">
					{search !== undefined
						? t("No messages matched your search.")
						: labelId === "INBOX"
							? t("Your inbox is empty.")
							: t("No conversations in {folder}.", { folder: folderName })}
				</p>
			) : (
				<div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto pb-24 md:pb-0" role="list" aria-label={t("{folder} conversations", { folder: folderName })}>
					<div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
						{items.map((item) => {
							const thread = threads[item.index]!;
							return (
								<div
									key={thread.id}
									role="listitem"
									style={{ position: "absolute", top: 0, left: 0, right: 0, height: item.size, transform: `translateY(${item.start}px)` }}
								>
									<ThreadRow
										thread={thread}
										href={hrefFor(thread)}
										cursor={shortcutsOn && cursorShown && item.index === at}
										snoozeOpen={snoozeRow === thread.id}
										onSnoozeOpenChange={(o) => setSnoozeRow(o ? thread.id : null)}
										onOpen={() => {
											listCursor.lastThreadId = thread.id;
											setCursor(item.index);
										}}
										me={mailboxAddress}
										chips={visibleLabelChips(thread.labelIds, labels, labelId)}
										selected={selected.has(thread.id)}
										onSelect={(on) => toggle(thread.id, on)}
										labelId={labelId}
										readOnly={readOnly}
										actions={actions}
										compact={compact}
										onOpenDraft={!readOnly && isDraftOnly(thread) ? () => void openDraft(thread) : undefined}
									/>
								</div>
							);
						})}
					</div>
					{query.isFetchingNextPage && <p className="text-muted-foreground py-3 text-center text-xs">{t("Loading more…")}</p>}
				</div>
			)}

			{(labelId === "TRASH" || labelId === "SPAM") && (
				<ConfirmDialog
					open={confirmEmpty}
					onOpenChange={setConfirmEmpty}
					title={t("Empty {folder}?", { folder: labelId === "TRASH" ? t("Trash") : t("Spam") })}
					description={t("Every conversation in {folder} and its attachments will be permanently deleted. This can't be undone.", { folder: labelId === "TRASH" ? t("Trash") : t("Spam") })}
					confirmLabel={t("Empty {folder}", { folder: labelId === "TRASH" ? t("Trash") : t("Spam") })}
					onConfirm={() => actions.emptyLabel(labelId)}
				/>
			)}
		</div>
	);
}

interface RowProps {
	thread: ThreadSummary;
	href: string;
	me: string;
	chips: { id: string; name: string; color: string | null }[];
	selected: boolean;
	onSelect: (selected: boolean) => void;
	labelId: string;
	readOnly: boolean;
	actions: MailActions;
	/** The list is a narrow side pane. */
	compact: boolean;
	/** Set for draft-only conversations: clicking opens the composer instead of the thread. */
	onOpenDraft?: () => void;
	/** The keyboard cursor is on this row. */
	cursor: boolean;
	snoozeOpen: boolean;
	onSnoozeOpenChange: (open: boolean) => void;
	onOpen: () => void;
}

function RowIconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<button
					type="button"
					onClick={(e) => {
						e.preventDefault();
						e.stopPropagation();
						onClick();
					}}
					className="flex size-8 items-center justify-center rounded-full text-foreground/70 hover:bg-mail-hover hover:text-foreground"
					aria-label={label}
				>
					{children}
				</button>
			</TooltipTrigger>
			<TooltipContent>{label}</TooltipContent>
		</Tooltip>
	);
}

function ThreadRow({ thread, href, me, chips, selected, onSelect, labelId, readOnly, actions, compact, onOpenDraft, cursor, snoozeOpen, onSnoozeOpenChange, onOpen }: RowProps) {
	const { t } = useI18n();
	const starred = thread.labelIds.includes("STARRED");
	const important = thread.labelIds.includes("IMPORTANT");
	const hasDraft = thread.labelIds.includes("DRAFT");
	const sending = thread.labelIds.includes("OUTBOX");
	const scheduled = thread.scheduledFor;
	const draftOnly = !!onOpenDraft;
	const sender = draftOnly ? "" : participantsLabel(thread.participants, me);
	const senderCell = (
		<>
			{sender}
			{!draftOnly && thread.messageCount > 1 && <span className="ml-1 text-xs font-normal text-muted-foreground">{thread.messageCount}</span>}
			{hasDraft && <span className={cn("font-normal text-destructive", !draftOnly && "ml-1")}>{draftOnly ? t("Draft") : t(", Draft")}</span>}
			{scheduled !== null && <span className={cn("font-normal text-muted-foreground", !draftOnly && "ml-1")}>{draftOnly ? t("Scheduled") : t(", Scheduled")}</span>}
			{sending && scheduled === null && <span className="ml-1 font-normal text-muted-foreground">{t("Sending…")}</span>}
			{thread.labelIds.includes("MUTED") && <span className="ml-1 text-xs font-normal text-muted-foreground">{t("Muted")}</span>}
		</>
	);
	const snoozed = thread.snoozedUntil !== null;
	const date = snoozed
		? formatSnoozeTime(thread.snoozedUntil!)
		: scheduled !== null
			? formatSnoozeTime(scheduled)
			: formatListDate(thread.lastMessageAt);
	const subject = thread.subject || t("(no subject)");
	const inTrashOrSpam = labelId === "TRASH" || labelId === "SPAM";
	const ids = [thread.id];
	// Touch swipe: archive from the Inbox, otherwise delete (as Gmail's app does by default).
	const swipeAction = readOnly || draftOnly || inTrashOrSpam ? null : thread.labelIds.includes("INBOX") ? "archive" : "trash";
	const swipe = useSwipe(!!swipeAction, () =>
		swipeAction === "archive"
			? actions.modify(ids, Actions.archive, { message: t("Conversation archived.") })
			: actions.modify(ids, Actions.trash, { message: t("Conversation moved to Trash.") }),
	);

	const star = readOnly ? (
		<span className="flex size-6 shrink-0 items-center justify-center" aria-label={starred ? t("Starred") : t("Not starred")}>
			<Star className={cn("size-4", starred ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40")} />
		</span>
	) : (
		<button
			type="button"
			onClick={(e) => {
				e.preventDefault();
				actions.modify(ids, starred ? Actions.unstar : Actions.star);
			}}
			className="flex size-6 shrink-0 items-center justify-center rounded-full hover:bg-mail-hover"
			aria-label={starred ? t("Starred") : t("Not starred")}
			aria-pressed={starred}
		>
			<Star className={cn("size-4", starred ? "fill-amber-400 text-amber-400" : "text-muted-foreground/60")} />
		</button>
	);

	return (
		<div className={cn("relative h-full", swipe.offset !== 0 && "overflow-hidden")}>
			{swipe.offset !== 0 && (
				<div
					aria-hidden
					className={cn(
						"absolute inset-0 flex items-center px-6 text-white",
						swipeAction === "archive" ? "bg-green-700" : "bg-red-700",
						swipe.offset > 0 ? "justify-start" : "justify-end",
					)}
				>
					{swipeAction === "archive" ? <Archive className="size-5" /> : <Trash2 className="size-5" />}
				</div>
			)}
			<div
				{...swipe.handlers}
				style={swipe.offset ? { transform: `translateX(${swipe.offset}px)` } : undefined}
				className={cn(
					"group relative flex h-full touch-pan-y items-center border-b text-sm",
					swipe.dragging ? "transition-shadow" : "transition-[box-shadow,transform] duration-150",
					"hover:z-10 hover:shadow-[inset_1px_0_0_#dadce0,inset_-1px_0_0_#dadce0,0_1px_2px_0_rgba(60,64,67,.3),0_1px_3px_1px_rgba(60,64,67,.15)]",
					"dark:hover:shadow-[inset_1px_0_0_rgba(255,255,255,.09),inset_-1px_0_0_rgba(255,255,255,.09),0_1px_3px_0_rgba(0,0,0,.55)]",
					selected ? "bg-mail-active/60" : thread.unread ? "bg-mail-surface" : "bg-mail-row-read",
					thread.unread ? "font-semibold" : "text-foreground/80",
				)}
			>
				{cursor && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-primary" />}
				<div className="flex shrink-0 items-center gap-1 pl-2">
					{!readOnly && (
						<Checkbox
							checked={selected}
							onCheckedChange={(c) => onSelect(c === true)}
							aria-label={t("Select conversation: {subject}", { subject })}
							className="mx-1.5"
						/>
					)}
					<span className="hidden md:block">{star}</span>
					{/* Always present, so a row's sender and subject never shift; the colour says whether it's important. */}
					{readOnly ? (
						<span
							role={important ? "img" : undefined}
							aria-label={important ? t("Important") : undefined}
							aria-hidden={important ? undefined : true}
							title={important ? t("Important") : t("Not important")}
							className={cn(
								"flex size-6 shrink-0 items-center justify-center",
								important ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground/40",
							)}
						>
							<ChevronRight className="size-4" strokeWidth={3} aria-hidden />
						</span>
					) : (
						<button
							type="button"
							onClick={(e) => {
									e.preventDefault();
								e.stopPropagation();
								actions.modify(ids, important ? Actions.notImportant : Actions.important, {
									message: important ? t("Conversation marked as not important.") : t("Conversation marked as important."),
								});
							}}
							className={cn(
								"flex size-6 shrink-0 items-center justify-center rounded-full hover:bg-mail-hover",
								important ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground/40",
							)}
							aria-label={important ? t("Mark as not important") : t("Mark as important")}
							aria-pressed={important}
							title={important ? t("Mark as not important") : t("Mark as important")}
						>
							<ChevronRight className="size-4" strokeWidth={3} aria-hidden />
						</button>
					)}
				</div>

				<Link
					to={href}
					onClick={(e) => {
						onOpen();
						if (!onOpenDraft || e.metaKey || e.ctrlKey || e.shiftKey) return;
						e.preventDefault();
						onOpenDraft();
					}}
					className="flex h-full min-w-0 flex-1 items-center gap-3 pr-4 pl-2 outline-none focus-visible:bg-mail-active/50"
					aria-label={[
						thread.unread ? t("Unread") : null,
						important ? t("Important") : null,
						thread.assignedTo ? t("Assigned to {email}", { email: thread.assignedTo }) : null,
						draftOnly ? (scheduled !== null ? t("Scheduled") : t("Draft")) : sender,
						hasDraft && !draftOnly ? t("Draft") : null,
						subject,
						date,
					].filter(Boolean).join(", ")}
				>
					{/* Desktop: one line, Gmail style. */}
					<span className={cn("hidden shrink-0 truncate md:block", compact ? "w-[104px]" : "w-[180px]")}>{senderCell}</span>
					<span className="hidden min-w-0 flex-1 items-center gap-1.5 md:flex">
						{!compact &&
							chips.map((c) => (
								<Badge
									key={c.id}
									variant="secondary"
									className="h-5 shrink-0 rounded px-1.5 text-[11px] font-normal"
									style={c.color ? { backgroundColor: c.color, color: "#fff" } : undefined}
								>
									{c.name}
								</Badge>
							))}
						{thread.assignedTo && <AssigneeBadge email={thread.assignedTo} className="shrink-0" />}
						<span className="truncate">
							{subject}
							<span className="font-normal text-muted-foreground"> - {thread.snippet}</span>
						</span>
					</span>
					{thread.hasAttachments && !compact && <Paperclip className="hidden size-4 shrink-0 text-muted-foreground md:block" aria-label={t("Has attachments")} />}
					<span
						className={cn(
							"hidden shrink-0 text-right text-xs whitespace-nowrap tabular-nums md:block md:group-hover:invisible",
							compact ? "min-w-14" : "min-w-16",
							!thread.unread && "font-normal",
							snoozed && "text-amber-700 dark:text-amber-400",
							snoozeOpen && "invisible",
						)}
						title={snoozed ? t("Snoozed until") : undefined}
					>
						{date}
					</span>
					{labelId === "SENT" && !compact && (
						<DeliveryChip
							status={thread.deliveryStatus}
							opened={thread.opened}
							clicked={thread.clicked}
							className="hidden md:inline-flex"
						/>
					)}

					{/* Mobile: stacked. */}
					<span className="flex min-w-0 flex-1 flex-col gap-0.5 md:hidden">
						<span className="flex items-baseline gap-2">
							<span className="flex-1 truncate">{senderCell}</span>
							<span className={cn("shrink-0 text-xs", !thread.unread && "font-normal", snoozed && "text-amber-700 dark:text-amber-400")}>{date}</span>
							{labelId === "SENT" && (
								<DeliveryChip status={thread.deliveryStatus} opened={thread.opened} clicked={thread.clicked} />
							)}
						</span>
						<span className="flex items-center gap-1.5">
							<span className="truncate">{subject}</span>
							{thread.assignedTo && <AssigneeBadge email={thread.assignedTo} className="shrink-0" />}
						</span>
						<span className="flex items-center gap-2 font-normal text-muted-foreground">
							<span className="flex-1 truncate">{thread.snippet}</span>
							{thread.hasAttachments && <Paperclip className="size-3.5 shrink-0" aria-label={t("Has attachments")} />}
						</span>
					</span>
				</Link>
				<span className="pr-2 md:hidden">{star}</span>

				{/* Gmail's hover actions replace the date. */}
				{!readOnly && (
					<div className={cn("absolute top-0 right-2 hidden h-full items-center bg-inherit md:group-hover:flex", snoozeOpen && "md:flex")}>
						{!inTrashOrSpam &&
							(thread.labelIds.includes("INBOX") ? (
								<RowIconButton label={t("Archive")} onClick={() => actions.modify(ids, Actions.archive, { message: t("Conversation archived.") })}>
									<Archive className="size-4" />
								</RowIconButton>
							) : (
								<RowIconButton label={t("Move to Inbox")} onClick={() => actions.modify(ids, Actions.moveToInbox, { message: t("Conversation moved to Inbox.") })}>
									<Inbox className="size-4" />
								</RowIconButton>
							))}
						{!inTrashOrSpam && (
							<RowIconButton label={t("Delete")} onClick={() => actions.modify(ids, Actions.trash, { message: t("Conversation moved to Trash.") })}>
								<Trash2 className="size-4" />
							</RowIconButton>
						)}
						{!inTrashOrSpam && (
							<SnoozeMenu
								compact
								open={snoozeOpen}
								onOpenChange={onSnoozeOpenChange}
								onSnooze={(until, label) => void actions.snooze(ids, until, label)}
							/>
						)}
						{thread.unread ? (
							<RowIconButton label={t("Mark as read")} onClick={() => actions.modify(ids, Actions.markRead, { message: t("Conversation marked as read.") })}>
								<MailOpen className="size-4" />
							</RowIconButton>
						) : (
							<RowIconButton label={t("Mark as unread")} onClick={() => actions.modify(ids, Actions.markUnread, { message: t("Conversation marked as unread.") })}>
								<Mail className="size-4" />
							</RowIconButton>
						)}
					</div>
				)}
			</div>
		</div>
	);
}

function ListSkeleton() {
	const { t } = useI18n();
	return (
		<div className="flex flex-col" aria-busy aria-label={t("Loading conversations")}>
			{Array.from({ length: 12 }, (_, i) => (
				<div key={i} className="flex h-10 items-center gap-4 border-b px-4">
					<Skeleton className="h-3 w-40" />
					<Skeleton className="h-3 flex-1" />
					<Skeleton className="h-3 w-12" />
				</div>
			))}
		</div>
	);
}
