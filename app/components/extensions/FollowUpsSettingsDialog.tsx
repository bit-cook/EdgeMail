import { useI18n } from "~/lib/i18n";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { FollowUpsSettings } from "../../../shared/extensions";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "~/components/ui/dialog";
import { Switch } from "~/components/ui/switch";
import { useFollowUps, useSaveFollowUps } from "~/lib/extensions";

/** Each user's own Follow-ups settings. The list itself lives on the sidebar page. */
export function FollowUpsSettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
	const { t } = useI18n();
	const { data } = useFollowUps(open);
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>{t("Follow-ups")}</DialogTitle>
					<DialogDescription>
						{t("Choose a reminder when you send a message. If nobody replies by then, the conversation comes back in Follow-ups so you can nudge it. Settings are yours alone; they apply in every mailbox you open.")}
					</DialogDescription>
				</DialogHeader>
				{data ? <FollowUpsForm key={String(open)} saved={data} onDone={() => onOpenChange(false)} /> : <Loader2 className="mx-auto my-8 animate-spin text-muted-foreground" />}
			</DialogContent>
		</Dialog>
	);
}

function FollowUpsForm({ saved, onDone }: { saved: FollowUpsSettings; onDone: () => void }) {
	const { t } = useI18n();
	const save = useSaveFollowUps();
	const [enabled, setEnabled] = useState(saved.enabled);

	const submit = async (e: React.FormEvent) => {
		e.preventDefault();
		try {
			await save.mutateAsync({ enabled });
			toast(enabled ? t("Follow-ups are on.") : t("Follow-ups are off."));
			onDone();
		} catch (err) {
			toast.error(t("Couldn't save: {message}", { message: (err as Error).message }));
		}
	};

	return (
		<form onSubmit={submit} className="flex flex-col gap-5">
			<label className="flex items-center justify-between gap-4 rounded-lg border p-3">
				<span className="flex flex-col gap-0.5">
					<span className="text-sm font-medium">{t("Turn on Follow-ups")}</span>
					<span className="text-xs text-muted-foreground">{t("Adds a “Follow up” button to the composer and a page in the sidebar.")}</span>
				</span>
				<Switch checked={enabled} onCheckedChange={setEnabled} aria-label={t("Turn on Follow-ups")} />
			</label>

			<p className="text-xs text-muted-foreground">
				{t("Reminders you set are kept if you turn the extension off. They only surface when you open the app; nothing is sent on your behalf.")}</p>

			<DialogFooter>
				<Button type="submit" disabled={save.isPending}>
					{save.isPending ? t("Saving…") : t("Save")}
				</Button>
			</DialogFooter>
		</form>
	);
}
