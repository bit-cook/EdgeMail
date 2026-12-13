import { useI18n } from "~/lib/i18n";
import { useEffect, useMemo, useState } from "react";
import { Loader2, Users } from "lucide-react";
import { MAIL_MERGE_LIMITS, type ContactGroup, type MailMerge } from "../../../../shared/api";
import { renderMergeTemplate } from "../../../../shared/merge";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "~/components/ui/dialog";
import { Label as FieldLabel } from "~/components/ui/label";
import { fetchContactGroup, useContactGroups } from "~/lib/address-book";
import { parseAddressList } from "~/lib/compose";
import { useMailMergeActions } from "~/lib/mail-merge";

export interface MailMergeDialogProps {
	mailboxId: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	subject: string;
	html: string;
	from: string;
	onStarted: (merge: MailMerge) => void;
}

const textareaClass =
	"min-h-20 w-full resize-y rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** Sends the composer's subject and body once per person, with placeholders filled in. */
export function MailMergeDialog({ mailboxId, open, onOpenChange, subject, html, from, onStarted }: MailMergeDialogProps) {
	const { t } = useI18n();
	const groups = useContactGroups(mailboxId);
	const { start } = useMailMergeActions(mailboxId);
	const [groupId, setGroupId] = useState("");
	const [pasted, setPasted] = useState("");
	const [group, setGroup] = useState<ContactGroup | null>(null);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!open) return;
		setGroupId("");
		setPasted("");
		setGroup(null);
		setError(null);
		// Only when the dialog opens.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open]);

	// A single group is the obvious choice, even if the list arrives after opening.
	useEffect(() => {
		if (!open || groupId) return;
		if (groups.data?.length === 1) setGroupId(groups.data[0]!.id);
	}, [open, groupId, groups.data]);

	useEffect(() => {
		if (!groupId) {
			setGroup(null);
			return;
		}
		let cancelled = false;
		setLoading(true);
		fetchContactGroup(mailboxId, groupId)
			.then((full) => {
				if (!cancelled) setGroup(full);
			})
			.catch((err: Error) => {
				if (!cancelled) setError(t("Couldn't load that group: {message}", { message: err.message }));
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [groupId, mailboxId]);

	const recipients = useMemo(() => {
		const list = group
			? group.members.map((m) => ({ name: m.name, address: m.address }))
			: parseAddressList(pasted).map((a) => ({ name: a.name, address: a.address }));
		const seen = new Set<string>();
		return list.filter((r) => {
			const address = r.address.toLowerCase();
			if (!address || seen.has(address)) return false;
			seen.add(address);
			return true;
		});
	}, [group, pasted]);

	const preview = recipients[0];
	const tooMany = recipients.length > MAIL_MERGE_LIMITS.recipients;

	const submit = async () => {
		setError(null);
		if (!recipients.length) {
			setError("Choose a group, or paste at least one address.");
			return;
		}
		if (tooMany) {
			setError(t("A mail merge can have at most {count} recipients.", { count: MAIL_MERGE_LIMITS.recipients }));
			return;
		}
		try {
			const merge = await start.mutateAsync({ subject, html, recipients, from });
			onStarted(merge);
			onOpenChange(false);
		} catch (err) {
			setError((err as Error).message);
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{t("Mail merge")}</DialogTitle>
					<DialogDescription>
						{t("Sends this message once per person. Sends go out five at a time, about 30 seconds apart, and you can stop the rest from Scheduled.")}
					</DialogDescription>
				</DialogHeader>

				<div className="flex flex-col gap-4">
					<div className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
						<p className="font-medium">{t("Subject: {subject}", { subject: subject || t("(none yet)") })}</p>
						<p className="mt-2 text-xs text-muted-foreground">
							{t("Placeholders:")}<code>{"{{name}}"}</code>, <code>{"{{first}}"}</code>, <code>{"{{email}}"}</code> {t("and")}<code>{"{{company}}"}</code>.
						</p>
						{preview && (
							<p className="mt-2 text-xs text-muted-foreground">
								{t("Preview for {name}:", { name: preview.name || preview.address })} <span className="text-foreground">{renderMergeTemplate(subject, preview)}</span>
							</p>
						)}
					</div>

					<div className="grid gap-1.5">
						<FieldLabel htmlFor="merge-group">{t("Send to a group")}</FieldLabel>
						<select
							id="merge-group"
							value={groupId}
							onChange={(e) => setGroupId(e.target.value)}
							className="h-9 rounded-lg border bg-transparent px-2 text-sm"
						>
							<option value="">{t("Paste addresses instead")}</option>
							{(groups.data ?? []).map((g) => (
								<option key={g.id} value={g.id}>
									{g.name} ({g.memberCount})
								</option>
							))}
						</select>
					</div>

					{groupId ? (
						<div className="flex items-center gap-2 text-sm">
							{loading ? <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden /> : <Users className="size-4 text-muted-foreground" aria-hidden />}
							<span>{loading ? t("Loading members…") : group ? t("{count} people", { count: group.members.length }) : t("Choose a group")}</span>
							{group && (
								<Button type="button" variant="ghost" size="xs" onClick={() => setGroupId("")}>
									{t("Clear")}</Button>
							)}
						</div>
					) : (
						<div className="grid gap-1.5">
							<FieldLabel htmlFor="merge-addresses">{t("Recipients")}</FieldLabel>
							<textarea
								id="merge-addresses"
								value={pasted}
								onChange={(e) => setPasted(e.target.value)}
								placeholder="Ada <ada@example.com>, ben@example.com"
								className={textareaClass}
							/>
						</div>
					)}

					<p className="text-sm text-muted-foreground">
						{t("{count} messages", { count: recipients.length })}
						{recipients.length > 5 && t(", about {minutes} minutes after the first five", { minutes: Math.ceil((recipients.length - 5) / 5) * 0.5 })}
					</p>
					{error && (
						<p role="alert" className="text-sm text-destructive">
							{error}
						</p>
					)}
				</div>

				<DialogFooter>
					<Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
						{t("Cancel")}</Button>
					<Button type="button" onClick={() => void submit()} disabled={start.isPending || loading || !recipients.length}>
						{start.isPending ? t("Starting…") : t("Send {count} messages", { count: recipients.length })}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
