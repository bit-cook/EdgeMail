import { useI18n } from "~/lib/i18n";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { TemplatesSettings } from "../../../shared/extensions";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "~/components/ui/dialog";
import { Switch } from "~/components/ui/switch";
import { useSaveTemplates, useTemplates } from "~/lib/extensions";

/** Each user's own Templates settings. The templates themselves live on the sidebar page. */
export function TemplatesSettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
	const { t } = useI18n();
	const { data } = useTemplates(open);
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>{t("Templates")}</DialogTitle>
					<DialogDescription>
						{t("Save messages you send often and insert them into a draft with one click, with the recipient's name filled in. Your templates are yours alone; they apply in every mailbox you open.")}
					</DialogDescription>
				</DialogHeader>
				{data ? <TemplatesForm key={String(open)} saved={data} onDone={() => onOpenChange(false)} /> : <Loader2 className="mx-auto my-8 animate-spin text-muted-foreground" />}
			</DialogContent>
		</Dialog>
	);
}

function TemplatesForm({ saved, onDone }: { saved: TemplatesSettings; onDone: () => void }) {
	const { t } = useI18n();
	const save = useSaveTemplates();
	const [enabled, setEnabled] = useState(saved.enabled);

	const submit = async (e: React.FormEvent) => {
		e.preventDefault();
		try {
			await save.mutateAsync({ enabled });
			toast(enabled ? t("Templates are on. They're in the sidebar.") : t("Templates are off."));
			onDone();
		} catch (err) {
			toast.error(t("Couldn't save: {message}", { message: (err as Error).message }));
		}
	};

	return (
		<form onSubmit={submit} className="flex flex-col gap-5">
			<label className="flex items-center justify-between gap-4 rounded-lg border p-3">
				<span className="flex flex-col gap-0.5">
					<span className="text-sm font-medium">{t("Turn on Templates")}</span>
					<span className="text-xs text-muted-foreground">{t("Adds a “Templates” button to the composer and a page in the sidebar.")}</span>
				</span>
				<Switch checked={enabled} onCheckedChange={setEnabled} aria-label={t("Turn on Templates")} />
			</label>

			{enabled && saved.templates.length > 0 && (
				<p className="text-xs text-muted-foreground">
					{t("You have {count} templates.", { count: saved.templates.length })}
				</p>
			)}
			<p className="text-xs text-muted-foreground">
				{t("Turning Templates off hides them but keeps them; turn it back on and they're all there.")}</p>

			<DialogFooter>
				<Button type="submit" disabled={save.isPending}>
					{save.isPending ? t("Saving…") : t("Save")}
				</Button>
			</DialogFooter>
		</form>
	);
}
