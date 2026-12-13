import { toast } from "sonner";
import { Button } from "~/components/ui/button";
import { useI18n } from "~/lib/i18n";
import { useMailMergeActions, useMailMerges } from "~/lib/mail-merge";

/** Shows a running mail merge above Scheduled, with a way to stop what hasn't gone out. */
export function MailMergeBanner({ mailboxId }: { mailboxId: string }) {
	const { t } = useI18n();
	const { data } = useMailMerges(mailboxId);
	const { cancel } = useMailMergeActions(mailboxId);
	const running = (data ?? []).filter((merge) => merge.status === "running");
	if (!running.length) return null;

	return (
		<div aria-label={t("Mail merges")} className="shrink-0 border-b bg-muted/40">
			{running.map((merge) => (
				<div key={merge.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm">
					<span className="min-w-0 flex-1 truncate">
						{t("Mail merge:")}<span className="font-medium">{merge.subject}</span>
						<span className="text-muted-foreground">
							{" "}
							{t("— {sent} of {total} sent", { sent: merge.sent, total: merge.total })}
							{merge.failed ? t(", {count} failed", { count: merge.failed }) : ""}
						</span>
					</span>
					<Button
						variant="outline"
						size="xs"
						disabled={cancel.isPending}
						onClick={async () => {
							try {
								const stopped = await cancel.mutateAsync(merge.id);
								toast(t("Mail merge stopped. {count} messages were not sent.", { count: stopped.cancelled }));
							} catch (err) {
								toast.error(t("Couldn't stop the merge: {message}", { message: (err as Error).message }));
							}
						}}
					>
						{t("Stop remaining")}</Button>
				</div>
			))}
		</div>
	);
}
