import { BellRing, Download } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
	DEFAULT_PUSH_PREFERENCES,
	type PushPreferences,
	type PushSubscriptionState,
	type PushPreferenceKey,
} from "../../../shared/api";
import { Button } from "~/components/ui/button";
import { Switch } from "~/components/ui/switch";
import { apiFetch } from "~/lib/api";
import { useI18n } from "~/lib/i18n";
import { setOfflineMail, swSupported, syncOfflineMail, useInstallPrompt, useOfflineMail, usePush } from "~/lib/pwa";

/** Settings that belong to this browser, not the mailbox: notifications, offline mail, install. */
export function DevicePanel({ mailboxId, address }: { mailboxId: string; address: string }) {
	const { t } = useI18n();
	return (
		<div className="grid gap-6 pt-3">
			<p className="text-xs text-muted-foreground">{t("These settings are yours alone and only apply to this browser.")}</p>
			<NotificationsSection mailboxId={mailboxId} address={address} />
			<OfflineSection mailboxId={mailboxId} />
			<InstallSection />
		</div>
	);
}

function Row({ title, description, children }: { title: string; description: React.ReactNode; children: React.ReactNode }) {
	return (
		<div className="flex items-start justify-between gap-4 text-sm">
			<div>
				<div className="font-medium">{title}</div>
				<div className="mt-0.5 text-xs text-muted-foreground">{description}</div>
			</div>
			<div className="shrink-0 pt-0.5">{children}</div>
		</div>
	);
}

const PREFERENCE_ROWS: { key: PushPreferenceKey; title: string; description: string }[] = [
	{ key: "newMail", title: "New mail", description: "When a message arrives in this mailbox." },
	{ key: "snooze", title: "Snoozed conversations", description: "When a snoozed conversation comes back." },
	{ key: "assignment", title: "Assignments", description: "When someone assigns a conversation to you." },
	{ key: "mention", title: "Mentions", description: "When a note on a conversation mentions you." },
	{ key: "approval", title: "Approval requests", description: "When an agent's send waits for your approval." },
];

async function currentPushSubscription(): Promise<PushSubscription | null> {
	if (!swSupported()) return null;
	const registration = await navigator.serviceWorker.ready;
	return registration.pushManager.getSubscription();
}

/** Per-browser event choices. Saving keeps the mailbox list and the subscription intact. */
function NotificationPreferences({ enabled }: { enabled: boolean }) {
	const { t } = useI18n();
	const [preferences, setPreferences] = useState<PushPreferences | null>(null);
	const [busy, setBusy] = useState<PushPreferenceKey | null>(null);

	useEffect(() => {
		if (!enabled) return;
		let cancelled = false;
		(async () => {
			const sub = await currentPushSubscription();
			if (!sub) return null;
			const state = await apiFetch<PushSubscriptionState>(`/push/subscription?endpoint=${encodeURIComponent(sub.endpoint)}`);
			return state.preferences;
		})()
			.then((saved) => !cancelled && setPreferences(saved ?? { ...DEFAULT_PUSH_PREFERENCES }))
			.catch(() => !cancelled && setPreferences({ ...DEFAULT_PUSH_PREFERENCES }));
		return () => {
			cancelled = true;
		};
	}, [enabled]);

	const toggle = async (key: PushPreferenceKey, value: boolean) => {
		setBusy(key);
		try {
			const sub = await currentPushSubscription();
			if (!sub) throw new Error(t("Turn notifications on first"));
			const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
			const state = await apiFetch<PushSubscriptionState>(`/push/subscription?endpoint=${encodeURIComponent(json.endpoint)}`);
			const next = { ...state.preferences, [key]: value };
			const saved = await apiFetch<PushSubscriptionState>("/push/subscription", {
				method: "PUT",
				body: JSON.stringify({
					subscription: { endpoint: json.endpoint, keys: json.keys },
					mailboxIds: state.mailboxIds,
					preferences: next,
				}),
			});
			setPreferences(saved.preferences);
		} catch (err) {
			toast.error(t("Couldn't change notification preferences: {message}", { message: (err as Error).message }));
		} finally {
			setBusy(null);
		}
	};

	if (!enabled) return null;

	return (
		<div className="mt-2 grid gap-2 border-t pt-3">
			<p className="text-xs font-medium">{t("Notify me about")}</p>
			{PREFERENCE_ROWS.map((row) => (
				<Row key={row.key} title={t(row.title)} description={t(row.description)}>
					<Switch
						checked={preferences?.[row.key] ?? true}
						disabled={!preferences || busy !== null}
						onCheckedChange={(value) => void toggle(row.key, value)}
						aria-label={t(row.title)}
					/>
				</Row>
			))}
		</div>
	);
}

function NotificationsSection({ mailboxId, address }: { mailboxId: string; address: string }) {
	const { t } = useI18n();
	const push = usePush(mailboxId);
	const [testing, setTesting] = useState(false);

	const unavailable = !push.support.ok
		? push.support.reason === "install-first"
			? t("On iPhone and iPad, add Mail to your Home Screen (Share → Add to Home Screen) and open it from there to turn notifications on.")
			: push.support.reason === "insecure"
				? t("Notifications need the app to be served over HTTPS.")
				: t("This browser doesn't support web notifications.")
		: push.permission === "denied"
			? t("Notifications are blocked for this site. Allow them in your browser's site settings, then come back.")
			: null;

	const toggle = async (on: boolean) => {
		try {
			await push.setEnabled(on);
			toast(on ? t("You'll be notified about new mail for {address}.", { address }) : t("Notifications turned off."));
		} catch (err) {
			toast.error((err as Error).message);
		}
	};

	const test = async () => {
		setTesting(true);
		try {
			await push.sendTest();
			toast(t("Test notification sent."));
		} catch (err) {
			toast.error(t("Couldn't send a test notification: {message}", { message: (err as Error).message }));
		} finally {
			setTesting(false);
		}
	};

	return (
		<section className="grid gap-2" aria-label={t("Notifications")}>
			<Row title={t("New mail notifications")} description={unavailable ?? t("When a message arrives in {address}'s Inbox, even with Mail closed.", { address })}>
				<Switch
					checked={!!push.enabled}
					disabled={!!unavailable || push.enabled === null || push.busy}
					onCheckedChange={(c) => void toggle(c)}
					aria-label={t("New mail notifications")}
				/>
			</Row>
			{push.enabled && (
				<div>
					<Button type="button" variant="outline" size="sm" onClick={() => void test()} disabled={testing}>
						<BellRing aria-hidden /> {t("Send a test notification")}
					</Button>
				</div>
			)}
			<NotificationPreferences enabled={!!push.enabled} />
		</section>
	);
}

function OfflineSection({ mailboxId }: { mailboxId: string }) {
	const { t } = useI18n();
	const enabled = useOfflineMail();
	const [busy, setBusy] = useState(false);
	const supported = swSupported();

	const toggle = async (on: boolean) => {
		setBusy(true);
		try {
			await setOfflineMail(on);
			if (on) {
				const saved = await syncOfflineMail(mailboxId, new AbortController().signal);
				toast(t("Offline mail is on. {count} conversations saved on this device.", { count: saved }));
			} else toast(t("Offline mail is off. Mail saved on this device was deleted."));
		} catch (err) {
			toast.error(t("Couldn't change offline mail: {message}", { message: (err as Error).message }));
		} finally {
			setBusy(false);
		}
	};

	return (
		<Row
			title={t("Offline mail")}
			description={
				supported
					? t("Keeps your newest Inbox conversations, and those you open, on this device so you can read them without a connection. Don't turn this on for a shared computer.")
					: t("This browser can't keep mail for offline reading.")
			}
		>
			<Switch checked={enabled} disabled={!supported || busy} onCheckedChange={(c) => void toggle(c)} aria-label={t("Offline mail")} />
		</Row>
	);
}

function InstallSection() {
	const { t } = useI18n();
	const install = useInstallPrompt();
	if (!install) return null;
	return (
		<Row title={t("Install Mail")} description={t("Open Mail in its own window, from your dock, taskbar or home screen.")}>
			<Button type="button" variant="outline" size="sm" onClick={() => void install()}>
				<Download aria-hidden /> {t("Install")}
			</Button>
		</Row>
	);
}
