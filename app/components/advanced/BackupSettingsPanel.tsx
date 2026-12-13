import { useI18n } from "~/lib/i18n";
/** Advanced → Backups: the deployment-wide snapshot schedule and retention. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
	DEFAULT_MAILBOX_BACKUP_SETTINGS,
	MAILBOX_BACKUP_KEEP_MAX,
	MAILBOX_BACKUP_KEEP_MIN,
	type MailboxBackupSettings,
} from "../../../shared/api";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";
import { apiFetch } from "~/lib/api";
import { formatFullDate } from "~/lib/format";

const settingsKey = ["admin", "backups", "settings"] as const;

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

const utcHour = (hour: number) => `${String(hour).padStart(2, "0")}:00 UTC`;

/** The browser's local time for a UTC hour, so the choice isn't a mental conversion. */
const localHour = (hour: number) =>
	new Date(Date.UTC(2026, 0, 1, hour)).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

function nextRun(hourUtc: number): number {
	const now = new Date();
	const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hourUtc));
	if (next.getTime() <= now.getTime()) next.setUTCDate(next.getUTCDate() + 1);
	return next.getTime();
}

export function BackupSettingsPanel() {
	const { t } = useI18n();
	const queryClient = useQueryClient();
	const settings = useQuery({
		queryKey: settingsKey,
		queryFn: () => apiFetch<MailboxBackupSettings>("/admin/backups/settings"),
	});
	const [draft, setDraft] = useState<MailboxBackupSettings>(DEFAULT_MAILBOX_BACKUP_SETTINGS);

	useEffect(() => {
		if (settings.data) setDraft(settings.data);
	}, [settings.data]);

	const save = useMutation({
		mutationFn: (input: MailboxBackupSettings) =>
			apiFetch<MailboxBackupSettings>("/admin/backups/settings", {
				method: "PUT",
				body: JSON.stringify(input),
			}),
		onSuccess: (saved) => {
			queryClient.setQueryData(settingsKey, saved);
			setDraft(saved);
			toast(t("Backup schedule saved."));
		},
		onError: (err) => toast.error(t("Couldn't save the backup schedule: {message}", { message: err.message })),
	});

	const set = <K extends keyof MailboxBackupSettings>(key: K, value: MailboxBackupSettings[K]) =>
		setDraft((current) => ({ ...current, [key]: value }));

	const keepValid =
		Number.isInteger(draft.keep) && draft.keep >= MAILBOX_BACKUP_KEEP_MIN && draft.keep <= MAILBOX_BACKUP_KEEP_MAX;

	return (
		<section className="grid gap-4">
			<div>
				<h2 className="text-base font-medium">{t("Backups")}</h2>
				<p className="mt-1 max-w-prose text-sm text-muted-foreground">
					{t("One point-in-time snapshot per mailbox, with settings, labels, filters, blocked senders and contacts. The Worker checks once an hour and takes the day's snapshots in the selected UTC hour. Manual Back up now on Manage mailboxes is unaffected by these settings.")}
				</p>
			</div>

			{settings.isPending ? (
				<p className="text-sm text-muted-foreground">{t("Loading…")}</p>
			) : settings.isError ? (
				<div className="rounded-2xl bg-mail-surface p-6 shadow-xs">
					<p className="text-sm">{t("Couldn't load the backup schedule: {message}", { message: settings.error.message })}</p>
					<Button variant="outline" className="mt-4" onClick={() => settings.refetch()}>
						{t("Try again")}</Button>
				</div>
			) : (
				<div className="grid max-w-2xl gap-4 rounded-2xl bg-mail-surface p-6 shadow-xs">
					<div className="flex items-start justify-between gap-4">
						<div>
							<Label htmlFor="backup-enabled">{t("Automatic snapshots")}</Label>
							<p className="mt-1 text-sm text-muted-foreground">{t("Turn off to stop the daily run; existing snapshots stay.")}</p>
						</div>
						<Switch
							id="backup-enabled"
							checked={draft.enabled}
							onCheckedChange={(enabled) => set("enabled", enabled)}
							aria-label={t("Automatic mailbox snapshots")}
						/>
					</div>

					<div className="grid gap-3 sm:grid-cols-2">
						<div className="grid gap-1.5">
							<Label htmlFor="backup-hour">{t("Run at")}</Label>
							<select
								id="backup-hour"
								value={draft.hourUtc}
								onChange={(event) => set("hourUtc", Number(event.target.value))}
								className="h-9 rounded-lg border bg-transparent px-2 text-sm"
								disabled={!draft.enabled}
							>
								{HOURS.map((hour) => (
									<option key={hour} value={hour}>
										{utcHour(hour)}
									</option>
								))}
							</select>
							<p className="text-xs text-muted-foreground">
								{t("{hour} in this browser's time zone.", { hour: localHour(draft.hourUtc) })}
							</p>
						</div>
						<div className="grid gap-1.5">
							<Label htmlFor="backup-keep">{t("Keep per mailbox")}</Label>
							<Input
								id="backup-keep"
								type="number"
								min={MAILBOX_BACKUP_KEEP_MIN}
								max={MAILBOX_BACKUP_KEEP_MAX}
								value={draft.keep}
								onChange={(event) => set("keep", Number(event.target.value))}
								disabled={!draft.enabled}
							/>
							<p className="text-xs text-muted-foreground">
								{keepValid
									? t("{min}–{max} successful snapshots; older ones are deleted.", { min: MAILBOX_BACKUP_KEEP_MIN, max: MAILBOX_BACKUP_KEEP_MAX })
									: t("Choose {min}–{max} snapshots.", { min: MAILBOX_BACKUP_KEEP_MIN, max: MAILBOX_BACKUP_KEEP_MAX })}
							</p>
						</div>
					</div>

					<p className="flex items-center gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
						<Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden />
						{draft.enabled ? (
							<span>
								{t("Next run:")}<span className="font-medium">{formatFullDate(nextRun(draft.hourUtc))}</span>
							</span>
						) : (
							<span>{t("Automatic snapshots are off.")}</span>
						)}
					</p>

					<div>
						<Button onClick={() => save.mutate(draft)} disabled={save.isPending || !keepValid}>
							{save.isPending ? t("Saving…") : t("Save schedule")}
						</Button>
					</div>
				</div>
			)}
		</section>
	);
}
