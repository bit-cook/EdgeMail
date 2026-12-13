import { useI18n } from "~/lib/i18n";
import { Loader2, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { ResendSettings } from "../../../shared/extensions";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Switch } from "~/components/ui/switch";
import { useMe } from "~/lib/api";
import { useResendSettings, useSaveResendSettings } from "~/lib/extensions";

/** Each user's own Resend delivery settings. */
export function ResendSettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
	const { t } = useI18n();
	const { data } = useResendSettings(open);
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{t("Resend")}</DialogTitle>
					<DialogDescription>
						{t("Send and receive mail through Resend with your own API key. Settings are yours alone and apply in every mailbox you open.")}
					</DialogDescription>
				</DialogHeader>
				{data ? <ResendForm key={String(open)} saved={data} onDone={() => onOpenChange(false)} /> : <Loader2 className="mx-auto my-8 animate-spin text-muted-foreground" />}
			</DialogContent>
		</Dialog>
	);
}

function ResendForm({ saved, onDone }: { saved: ResendSettings; onDone: () => void }) {
	const { t } = useI18n();
	const { data: me } = useMe();
	const save = useSaveResendSettings();
	const [enabled, setEnabled] = useState(saved.enabled);
	const [apiKey, setApiKey] = useState("");
	const webhookUrl = typeof window === "undefined" || !me?.email ? "" : `${window.location.origin}/internal/resend/inbound?user=${encodeURIComponent(me.email)}`;

	const submit = async (e: React.FormEvent) => {
		e.preventDefault();
		try {
			await save.mutateAsync({ enabled, ...(apiKey ? { apiKey } : {}) });
			toast(t("Resend settings saved."));
			onDone();
		} catch (err) {
			toast.error(t("Couldn't save: {message}", { message: (err as Error).message }));
		}
	};

	const remove = async () => {
		try {
			await save.mutateAsync({ enabled: false, apiKey: null });
			toast(t("Resend configuration removed."));
			onDone();
		} catch (err) {
			toast.error(t("Couldn't save: {message}", { message: (err as Error).message }));
		}
	};

	const copy = async () => {
		try {
			await navigator.clipboard.writeText(webhookUrl);
			toast(t("Copied."));
		} catch {
			toast.error(t("Couldn't copy to the clipboard."));
		}
	};

	return (
		<form onSubmit={submit} className="flex flex-col gap-5">
			<label className="flex items-center justify-between gap-4 rounded-lg border p-3">
				<span className="flex flex-col gap-0.5">
					<span className="text-sm font-medium">{t("Enable Resend")}</span>
					<span className="text-xs text-muted-foreground">{t("When enabled, outgoing mail uses Resend instead of Cloudflare Email Service.")}</span>
				</span>
				<Switch checked={enabled} onCheckedChange={setEnabled} aria-label={t("Enable Resend")} />
			</label>

			<div className="grid gap-1.5">
				<label htmlFor="resend-api-key" className="text-sm font-medium">{t("Resend API Key")}</label>
				<Input
					id="resend-api-key"
					type="password"
					autoComplete="off"
					value={apiKey}
					onChange={(event) => setApiKey(event.target.value)}
					placeholder={saved.hasApiKey ? t("A key is saved. Leave empty to keep it.") : "re_xxxxxxxxxxxxxxxxxxxxxxxx"}
				/>
				{saved.hasApiKey && <p className="text-xs text-emerald-700 dark:text-emerald-400">{t("Resend API key is saved.")} {saved.keyHint ? `(${saved.keyHint})` : ""}</p>}
			</div>

			{!saved.canStoreKeys && (
				<p className="flex items-start gap-1.5 text-xs text-destructive">
					<ShieldAlert className="mt-px size-3.5 shrink-0" aria-hidden />
					{t("An administrator must set ENCRYPTION_KEY before API keys can be stored.")}
				</p>
			)}

			{saved.hasApiKey && (
				<div className="grid gap-2 rounded-md bg-muted/40 p-3">
					<div className="text-xs font-medium">{t("Inbound webhook")}</div>
					<div className="flex flex-wrap items-center gap-2">
						<Input readOnly value={webhookUrl} aria-label={t("Resend inbound webhook URL")} className="min-w-0 flex-1 font-mono text-xs" />
						<Button type="button" variant="outline" size="sm" onClick={() => void copy()}>{t("Copy")}</Button>
					</div>
					<p className="text-xs text-muted-foreground">
						{saved.webhookConfigured
							? t("The email.received webhook is configured automatically in Resend.")
							: t("Add this URL in Resend and subscribe to email.received.")}
					</p>
					<p className="text-xs text-muted-foreground">
						{t("For receiving, verify the domain in Resend and point its MX record to Resend. A subdomain is recommended if the root domain already receives mail elsewhere.")}
					</p>
				</div>
			)}

			<DialogFooter className="flex-wrap">
				{saved.hasApiKey && <Button type="button" variant="ghost" className="mr-auto text-destructive" onClick={() => void remove()}>{t("Remove Resend configuration")}</Button>}
				<Button type="submit" disabled={save.isPending || !saved.canStoreKeys}>
					{save.isPending ? t("Saving…") : t("Save")}
				</Button>
			</DialogFooter>
		</form>
	);
}
