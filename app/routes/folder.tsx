import { useI18n } from "~/lib/i18n";
import { Mail } from "lucide-react";
import { useEffect } from "react";
import { Outlet, useMatch, useParams, useSearchParams } from "react-router";
import { MailMergeBanner } from "~/components/mail/MailMergeBanner";
import { ThreadList } from "~/components/mail/ThreadList";
import { SplitPane } from "~/components/mail/SplitPane";
import { useMediaQuery } from "~/hooks/use-media-query";
import { resolveFolder, SEARCH_SEGMENT, SYSTEM_FOLDERS } from "~/lib/folders";
import { useMailboxContext } from "~/lib/mailbox-context";
import { SPLIT_VIEW_QUERY, useSplitView } from "~/lib/split-view";

/** The conversation list, with the open conversation beside or below it when split view is on. */
export default function FolderRoute() {
	const { t } = useI18n();
	const { folder = "" } = useParams();
	const [params] = useSearchParams();
	const context = useMailboxContext();
	const { mailbox, labels, actions, composer, readOnly } = context;
	const query = folder === SEARCH_SEGMENT ? (params.get("q") ?? "") : undefined;
	// Search results behave like All Mail for actions and label chips.
	const resolved = query !== undefined ? { labelId: "ALL", name: "Search results" } : resolveFolder(folder, labels);
	const displayName = query !== undefined
		? t("Search results for \"{query}\"", { query })
		: resolved
			? SYSTEM_FOLDERS.some((f) => f.labelId === resolved.labelId)
				? t(resolved.name)
				: resolved.name
			: "";
	const unread = query === undefined ? (labels?.find((l) => l.id === resolved?.labelId)?.unread ?? 0) : 0;
	const thread = useMatch("/mail/:mailboxId/:folder/:threadId");
	const reading = !!thread;
	const splitSetting = useSplitView();
	const wide = useMediaQuery(SPLIT_VIEW_QUERY);
	const split = wide ? splitSetting : "none";

	useEffect(() => {
		// The open conversation owns the title while it is on screen.
		if (reading || !resolved) return;
		document.title = `${displayName}${unread ? ` (${unread})` : ""} - ${mailbox.address} - EdgeMail`;
	}, [reading, displayName, unread, mailbox.address]);

	if (!resolved) {
		return labels ? <p className="text-muted-foreground p-10 text-center text-sm">{t("This label doesn't exist.")}</p> : null;
	}

	const list = (
		<div className="flex h-full min-h-0 flex-col">
			{resolved.labelId === "OUTBOX" && <MailMergeBanner mailboxId={mailbox.id} />}
			<div className="min-h-0 flex-1">
				<ThreadList
					key={`${mailbox.id}:${query !== undefined ? `search:${query}` : resolved.labelId}`}
					mailboxId={mailbox.id}
					mailboxAddress={mailbox.address}
					folderSegment={folder}
					labelId={resolved.labelId}
					folderName={displayName}
					labels={labels}
					actions={actions}
					composer={composer}
					readOnly={readOnly}
					query={query}
					shortcutsEnabled={!reading}
					activeThreadId={thread?.params.threadId}
					compact={split === "vertical"}
					autoSelect={split !== "none" && !reading}
				/>
			</div>
		</div>
	);

	if (split === "none") return reading ? <Outlet context={context} /> : list;

	return (
		<SplitPane
			key={split}
			mode={split}
			list={list}
			pane={reading ? <Outlet context={context} /> : <EmptyReadingPane />}
		/>
	);
}

function EmptyReadingPane() {
	const { t } = useI18n();
	return (
		<div className="flex h-full items-center justify-center bg-mail-surface p-6 sm:p-10">
			<div className="max-w-xs text-center">
				<div className="mx-auto mb-5 flex size-16 items-center justify-center rounded-3xl bg-primary/10 text-primary ring-1 ring-primary/15">
					<Mail className="size-7" aria-hidden />
				</div>
				<h2 className="text-base font-semibold text-foreground">{t("Select a conversation")}</h2>
				<p className="mt-2 text-sm leading-6 text-muted-foreground">{t("Choose a message from the list to read it here.")}</p>
				<p className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
					<kbd className="rounded border border-border bg-mail-surface px-1.5 py-0.5 font-sans text-[10px]">J</kbd>
					<kbd className="rounded border border-border bg-mail-surface px-1.5 py-0.5 font-sans text-[10px]">K</kbd>
					<span>{t("Browse, then press Enter to open")}</span>
				</p>
			</div>
		</div>
	);
}
