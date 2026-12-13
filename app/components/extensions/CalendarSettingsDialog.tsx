import { useI18n } from "~/lib/i18n";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { CalendarSettings } from "../../../shared/extensions";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "~/components/ui/dialog";
import { Switch } from "~/components/ui/switch";
import { useCalendar, useSaveCalendar } from "~/lib/extensions";

/** Each user's own Calendar settings. The events live on the sidebar page. */
export function CalendarSettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
	const { t } = useI18n();
	const { data } = useCalendar(open);
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>{t("Calendar")}</DialogTitle>
					<DialogDescription>
						{t("A personal calendar for events you want to remember, with its own page. It isn't shared with the mailbox, and nothing is sent or synced anywhere.")}</DialogDescription>
				</DialogHeader>
				{data ? <CalendarForm key={String(open)} saved={data} onDone={() => onOpenChange(false)} /> : <Loader2 className="mx-auto my-8 animate-spin text-muted-foreground" />}
			</DialogContent>
		</Dialog>
	);
}

function CalendarForm({ saved, onDone }: { saved: CalendarSettings; onDone: () => void }) {
	const { t } = useI18n();
	const save = useSaveCalendar();
	const [enabled, setEnabled] = useState(saved.enabled);
	const [sidebar, setSidebar] = useState(saved.sidebar);

	const submit = async (e: React.FormEvent) => {
		e.preventDefault();
		try {
			await save.mutateAsync({ enabled, sidebar });
			toast(enabled ? "Calendar is on." : "Calendar is off.");
			onDone();
		} catch (err) {
			toast.error(t("Couldn't save: {message}", { message: (err as Error).message }));
		}
	};

	return (
		<form onSubmit={submit} className="flex flex-col gap-3">
			<label className="flex items-center justify-between gap-4 rounded-lg border p-3">
				<span className="flex flex-col gap-0.5">
					<span className="text-sm font-medium">{t("Turn on Calendar")}</span>
					<span className="text-xs text-muted-foreground">{t("Gives your calendar its own page, linked from the sidebar.")}</span>
				</span>
				<Switch checked={enabled} onCheckedChange={setEnabled} aria-label={t("Turn on Calendar")} />
			</label>

			<label className="flex items-center justify-between gap-4 rounded-lg border p-3">
				<span className="flex flex-col gap-0.5">
					<span className="text-sm font-medium">{t("Mini calendar in the sidebar")}</span>
					<span className="text-xs text-muted-foreground">{t("A month with today's events, below the sidebar links. The Calendar page stays.")}</span>
				</span>
				<Switch checked={sidebar} onCheckedChange={setSidebar} disabled={!enabled} aria-label={t("Show a mini calendar in the sidebar")} />
			</label>

			{enabled && saved.events.length > 0 && (
				<p className="text-xs text-muted-foreground">
					{t("You have {count} events. Turning Calendar off keeps them.", { count: saved.events.length })}
				</p>
			)}

			<DialogFooter>
				<Button type="submit" disabled={save.isPending}>
					{save.isPending ? t("Saving…") : t("Save")}
				</Button>
			</DialogFooter>
		</form>
	);
}
