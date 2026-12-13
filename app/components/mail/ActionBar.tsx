import {
	AlertOctagon,
	Archive,
	ChevronRight,
	Download,
	EllipsisVertical,
	FileArchive,
	FolderInput,
	Inbox,
	Mail,
	MailOpen,
	Plus,
	Star,
	StarOff,
	Tag,
	Tags,
	Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { Label } from "../../../shared/api";
import { Button } from "~/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip";
import { Actions, type LabelDelta, type MailActions } from "~/lib/actions";
import { EXPORT_THREAD_LIMIT, selectedMboxUrl, selectedZipUrl } from "~/lib/api";
import { useI18n } from "~/lib/i18n";
import { ConfirmDialog, LabelDialog } from "./LabelDialog";
import { SnoozeMenu } from "./SnoozeMenu";

export interface ActionTarget {
	id: string;
	labelIds: string[];
	unread: boolean;
}

interface ActionBarProps {
	mailboxId: string;
	targets: ActionTarget[];
	/** The list being viewed (INBOX, TRASH, a user label ID, ALL, …). */
	currentLabelId: string;
	labels: Label[] | undefined;
	actions: MailActions;
	/** "removed" when the targets leave the current view (archive, delete, move…). */
	onDone?: (effect: Effect) => void;
	/** Controls the snooze menu, so the "b" shortcut can open it. */
	snoozeOpen?: boolean;
	onSnoozeOpenChange?: (open: boolean) => void;
	/** "Select all" past the loaded page: act on every conversation in a folder. */
	bulk?: { labelId: string; count: number } | null;
}

function IconAction({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Button variant="ghost" size="icon" className="rounded-full" onClick={onClick} aria-label={label}>
					{children}
				</Button>
			</TooltipTrigger>
			<TooltipContent>{label}</TooltipContent>
		</Tooltip>
	);
}

type Effect = "removed" | "changed" | "markedUnread";

/** Archive / spam / delete / read / move / label buttons for the selected threads or the open thread. */
export function ActionBar({ mailboxId, targets, currentLabelId, labels, actions, onDone, snoozeOpen, onSnoozeOpenChange, bulk = null }: ActionBarProps) {
	const { t } = useI18n();
	const plural = (n: number, action: string) =>
		n === 1 ? t("Conversation {action}.", { action: t(action) }) : t("{count} conversations {action}.", { count: n, action: t(action) });
	const [creatingLabel, setCreatingLabel] = useState(false);
	const [confirmDelete, setConfirmDelete] = useState(false);
	const ids = targets.map((t) => t.id);
	const n = bulk?.count ?? ids.length;
	const userLabels = labels?.filter((l) => l.type === "user") ?? [];
	const inTrash = currentLabelId === "TRASH";
	const inSpam = currentLabelId === "SPAM";
	// A bulk selection only knows the folder, not every row's labels, so show
	// the actions that make sense for the folder and leave the rest off.
	const anyInInbox = bulk ? true : targets.some((t) => t.labelIds.includes("INBOX"));
	const anyUnread = bulk ? true : targets.some((t) => t.unread);
	const allStarred = bulk ? false : targets.every((t) => t.labelIds.includes("STARRED"));
	const allImportant = bulk ? false : targets.every((t) => t.labelIds.includes("IMPORTANT"));
	const allMuted = bulk ? false : targets.every((t) => t.labelIds.includes("MUTED"));
	const anySnoozed = bulk ? false : targets.some((t) => t.labelIds.includes("SNOOZED"));

	const run = async (delta: LabelDelta, message: string, effect: Effect) => {
		const done = bulk ? await actions.modifyAll(bulk.labelId, delta, { message }) : await actions.modify(ids, delta, { message });
		if (done) onDone?.(effect);
	};

	/** Gmail's "Move to": add the target, drop the label we're viewing (if it's a folder-like one). */
	const moveTo = (target: string, name: string) => {
		if (target === "TRASH") return run(Actions.trash, plural(n, t("moved to Trash")), "removed");
		if (target === "SPAM") return run(Actions.spam, plural(n, t("marked as spam")), "removed");
		const leaving = currentLabelId === "INBOX" || userLabels.some((l) => l.id === currentLabelId) ? [currentLabelId] : [];
		return run(
			{ add: [target], remove: [...leaving, "TRASH", "SPAM"].filter((l) => l !== target) },
			plural(n, t("moved to {name}", { name })),
			"removed",
		);
	};

	const toggleLabel = async (label: Label, checked: boolean) => {
		const delta = checked ? { add: [label.id] } : { remove: [label.id] };
		const message = checked
			? plural(n, t("added to \"{name}\"", { name: label.name }))
			: plural(n, t("removed from \"{name}\"", { name: label.name }));
		const done = bulk
			? await actions.modifyAll(bulk.labelId, delta, { message })
			: await actions.modify(ids, delta, { message });
		if (done) onDone?.(!checked && label.id === currentLabelId ? "removed" : "changed");
	};

	/** A too-large selection would make an unusable URL; stop it before the browser leaves. */
	const exportOverLimit = (e: React.MouseEvent) => {
		if (ids.length <= EXPORT_THREAD_LIMIT) return;
		e.preventDefault();
		toast.error(t("Export up to {count} conversations at a time.", { count: EXPORT_THREAD_LIMIT }));
	};

	const labelState = (id: string): boolean | "indeterminate" => {
		const count = targets.filter((t) => t.labelIds.includes(id)).length;
		return count === 0 ? false : count === n ? true : "indeterminate";
	};

	if (n === 0) return null;

	return (
		<div className="flex items-center gap-0.5">
			{inTrash || inSpam ? (
				<>
					{inSpam ? (
						<Button variant="ghost" size="sm" onClick={() => run(Actions.notSpam, plural(n, t("moved to Inbox")), "removed")}>
							{t("Not spam")}
						</Button>
					) : (
						<IconAction label={t("Move to Inbox")} onClick={() => run(Actions.moveToInbox, plural(n, t("moved to Inbox")), "removed")}>
							<Inbox className="size-4" />
						</IconAction>
					)}
					<Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}>
						{t("Delete forever")}
					</Button>
				</>
			) : (
				<>
					{anyInInbox ? (
						<IconAction label={t("Archive")} onClick={() => run(Actions.archive, plural(n, t("archived")), "removed")}>
							<Archive className="size-4" />
						</IconAction>
					) : (
						<IconAction label={t("Move to Inbox")} onClick={() => run(Actions.moveToInbox, plural(n, t("moved to Inbox")), currentLabelId === "ALL" ? "changed" : "removed")}>
							<Inbox className="size-4" />
						</IconAction>
					)}
					<IconAction label={t("Report spam")} onClick={() => run(Actions.spam, plural(n, t("marked as spam")), "removed")}>
						<AlertOctagon className="size-4" />
					</IconAction>
					<IconAction label={t("Delete")} onClick={() => run(Actions.trash, plural(n, t("moved to Trash")), "removed")}>
						<Trash2 className="size-4" />
					</IconAction>
				</>
			)}

			<span className="mx-1 h-5 w-px bg-border" aria-hidden />

			{anyUnread ? (
				<IconAction label={t("Mark as read")} onClick={() => run(Actions.markRead, plural(n, t("marked as read")), "changed")}>
					<MailOpen className="size-4" />
				</IconAction>
			) : (
				<IconAction label={t("Mark as unread")} onClick={() => run(Actions.markUnread, plural(n, t("marked as unread")), "markedUnread")}>
					<Mail className="size-4" />
				</IconAction>
			)}
			{!bulk && !inTrash && !inSpam && (
				<SnoozeMenu
					open={snoozeOpen}
					onOpenChange={onSnoozeOpenChange}
					onSnooze={async (until, label) => {
						if (await actions.snooze(ids, until, label)) onDone?.(currentLabelId === "ALL" ? "changed" : "removed");
					}}
				/>
			)}
			{anySnoozed && (
				<Button
					variant="ghost"
					size="sm"
					onClick={async () => {
						if (await actions.unsnooze(ids)) onDone?.(currentLabelId === "SNOOZED" ? "removed" : "changed");
					}}
				>
					{t("Unsnooze")}
				</Button>
			)}

			<DropdownMenu>
				<Tooltip>
					<TooltipTrigger asChild>
						<DropdownMenuTrigger asChild>
							<Button variant="ghost" size="icon" className="rounded-full" aria-label={t("Move to")}>
								<FolderInput className="size-4" />
							</Button>
						</DropdownMenuTrigger>
					</TooltipTrigger>
					<TooltipContent>{t("Move to")}</TooltipContent>
				</Tooltip>
				<DropdownMenuContent align="start" className="w-56">
					<DropdownMenuLabel>{t("Move to:")}</DropdownMenuLabel>
					{currentLabelId !== "INBOX" && <DropdownMenuItem onSelect={() => moveTo("INBOX", t("Inbox"))}>{t("Inbox")}</DropdownMenuItem>}
					{userLabels
						.filter((l) => l.id !== currentLabelId)
						.map((l) => (
							<DropdownMenuItem key={l.id} onSelect={() => moveTo(l.id, l.name)}>
								<Tag className="size-4" style={l.color ? { color: l.color } : undefined} /> {l.name}
							</DropdownMenuItem>
						))}
					<DropdownMenuSeparator />
					{!inSpam && <DropdownMenuItem onSelect={() => moveTo("SPAM", t("Spam"))}>{t("Spam")}</DropdownMenuItem>}
					{!inTrash && <DropdownMenuItem onSelect={() => moveTo("TRASH", t("Trash"))}>{t("Trash")}</DropdownMenuItem>}
				</DropdownMenuContent>
			</DropdownMenu>

			<DropdownMenu>
				<Tooltip>
					<TooltipTrigger asChild>
						<DropdownMenuTrigger asChild>
							<Button variant="ghost" size="icon" className="rounded-full" aria-label={t("Labels")}>
								<Tags className="size-4" />
							</Button>
						</DropdownMenuTrigger>
					</TooltipTrigger>
					<TooltipContent>{t("Labels")}</TooltipContent>
				</Tooltip>
				<DropdownMenuContent align="start" className="w-56">
					{bulk ? (
						<>
							<DropdownMenuLabel>{t("Apply label:")}</DropdownMenuLabel>
							{userLabels.length === 0 && <p className="text-muted-foreground px-2 py-1 text-sm">{t("No labels yet")}</p>}
							{userLabels.map((l) => (
								<DropdownMenuItem key={`add-${l.id}`} onSelect={() => void toggleLabel(l, true)}>
									<Tag className="size-4" style={l.color ? { color: l.color } : undefined} /> {l.name}
								</DropdownMenuItem>
							))}
							{userLabels.length > 0 && (
								<>
									<DropdownMenuSeparator />
									<DropdownMenuLabel>{t("Remove label:")}</DropdownMenuLabel>
									{userLabels.map((l) => (
										<DropdownMenuItem key={`remove-${l.id}`} onSelect={() => void toggleLabel(l, false)}>
											<Tag className="size-4" style={l.color ? { color: l.color } : undefined} /> {l.name}
										</DropdownMenuItem>
									))}
								</>
							)}
						</>
					) : (
						<>
							<DropdownMenuLabel>{t("Label as:")}</DropdownMenuLabel>
							{userLabels.length === 0 && <p className="text-muted-foreground px-2 py-1 text-sm">{t("No labels yet")}</p>}
							{userLabels.map((l) => (
								<DropdownMenuCheckboxItem
									key={l.id}
									checked={labelState(l.id)}
									onSelect={(e) => e.preventDefault()}
									onCheckedChange={(checked) => void toggleLabel(l, checked === true)}
								>
									<Tag className="size-4" style={l.color ? { color: l.color } : undefined} /> {l.name}
								</DropdownMenuCheckboxItem>
							))}
						</>
					)}
					<DropdownMenuSeparator />
					<DropdownMenuItem onSelect={() => setCreatingLabel(true)}>
						<Plus className="size-4" /> {t("Create new")}
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>

			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button variant="ghost" size="icon" className="rounded-full" aria-label={t("More actions")}>
						<EllipsisVertical className="size-4" />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="start" className="w-56 whitespace-nowrap">
					{allImportant ? (
						<DropdownMenuItem onSelect={() => run(Actions.notImportant, plural(n, t("marked as not important")), "changed")}>
							<ChevronRight className="size-4" aria-hidden /> {t("Mark as not important")}
						</DropdownMenuItem>
					) : (
						<DropdownMenuItem onSelect={() => run(Actions.important, plural(n, t("marked as important")), "changed")}>
							<ChevronRight className="size-4" strokeWidth={3} aria-hidden /> {t("Mark as important")}
						</DropdownMenuItem>
					)}
					{allStarred ? (
						<DropdownMenuItem onSelect={() => run(Actions.unstar, "", "changed")}>
							<StarOff className="size-4" /> {t("Remove star")}
						</DropdownMenuItem>
					) : (
						<DropdownMenuItem onSelect={() => run(Actions.star, "", "changed")}>
							<Star className="size-4" /> {t("Add star")}
						</DropdownMenuItem>
					)}
					{!inTrash && !inSpam && (
						<>
							<DropdownMenuSeparator />
							{allMuted ? (
								<DropdownMenuItem onSelect={() => run(Actions.unmute, plural(n, t("unmuted")), "changed")}>{t("Unmute")}</DropdownMenuItem>
							) : (
								<DropdownMenuItem
									onSelect={() => run(Actions.mute, plural(n, t("muted")), currentLabelId === "INBOX" ? "removed" : "changed")}
								>
									{t("Mute")}
								</DropdownMenuItem>
							)}
						</>
					)}
					{!bulk && (
						<>
							<DropdownMenuSeparator />
							<DropdownMenuItem asChild>
								<a href={selectedMboxUrl(mailboxId, ids)} download onClick={exportOverLimit}>
									<Download className="size-4" /> {t("Export as .mbox")}
								</a>
							</DropdownMenuItem>
							<DropdownMenuItem asChild>
								<a href={selectedZipUrl(mailboxId, ids)} download onClick={exportOverLimit}>
									<FileArchive className="size-4" /> {t("Export as .zip of .eml")}
								</a>
							</DropdownMenuItem>
						</>
					)}
				</DropdownMenuContent>
			</DropdownMenu>

			<LabelDialog
				open={creatingLabel}
				onOpenChange={setCreatingLabel}
				onSubmit={async (input) => {
					const label = await actions.createLabel(input);
					const message = plural(n, t("added to \"{name}\"", { name: label.name }));
					if (bulk) await actions.modifyAll(bulk.labelId, { add: [label.id] }, { message });
					else await actions.modify(ids, { add: [label.id] }, { message });
					onDone?.("changed");
				}}
			/>
			<ConfirmDialog
				open={confirmDelete}
				onOpenChange={setConfirmDelete}
title={t("Delete forever?")}
			description={
				bulk
					? t("Every conversation in {folder} and its attachments will be permanently deleted. This can't be undone.", { folder: inTrash ? t("Trash") : t("Spam") })
					: n === 1
						? t("This conversation and its attachments will be permanently deleted. This can't be undone.")
						: t("These {count} conversations and their attachments will be permanently deleted. This can't be undone.", { count: n })
			}
			confirmLabel={t("Delete forever")}
				onConfirm={async () => {
					if (bulk && (currentLabelId === "TRASH" || currentLabelId === "SPAM")) await actions.emptyLabel(currentLabelId);
					else await actions.deleteForever(ids);
					onDone?.("removed");
				}}
			/>
		</div>
	);
}
