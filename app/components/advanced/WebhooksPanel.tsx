/** Advanced → Webhooks: signed events sent to another service. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, History, Pencil, Plus, RotateCw, Send, Trash2, Webhook } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { Mailbox } from "../../../shared/api";
import {
	WEBHOOK_EVENT_INFO,
	WEBHOOK_EVENT_TYPES,
	type CreateWebhookResponse,
	type RotateWebhookSecretResponse,
	type WebhookDelivery,
	type WebhookDeliveryStatus,
	type WebhookEndpoint,
	type WebhookEventType,
	type WebhookTestResult,
} from "../../../shared/webhooks";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label as FieldLabel } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";
import { ConfirmDialog } from "~/components/mail/LabelDialog";
import { apiFetch } from "~/lib/api";
import { useI18n } from "~/lib/i18n";

const webhooksKey = ["webhooks"] as const;
const adminMailboxesKey = ["admin", "mailboxes"] as const;
const deliveriesKey = (id: string) => ["webhook-deliveries", id] as const;

const when = (ms: number) => new Date(ms).toLocaleString();

const STATUS_LABEL: Record<WebhookDeliveryStatus, string> = {
	pending: "Waiting to retry",
	success: "Delivered",
	failed: "Failed",
};

interface EndpointDraft {
	id?: string;
	name: string;
	url: string;
	events: WebhookEventType[];
	mailboxIds: string[];
	enabled: boolean;
}

function newDraft(mailboxId: string): EndpointDraft {
	return { name: "", url: "", events: [...WEBHOOK_EVENT_TYPES], mailboxIds: mailboxId ? [mailboxId] : [], enabled: true };
}

function draftOf(endpoint: WebhookEndpoint): EndpointDraft {
	return {
		id: endpoint.id,
		name: endpoint.name,
		url: endpoint.url,
		events: [...endpoint.events],
		mailboxIds: [...endpoint.mailboxIds],
		enabled: endpoint.enabled,
	};
}

export function WebhooksPanel({ mailboxId }: { mailboxId: string }) {
	const { t } = useI18n();
	const queryClient = useQueryClient();
	const endpoints = useQuery({ queryKey: webhooksKey, queryFn: () => apiFetch<WebhookEndpoint[]>("/webhooks") });
	const mailboxes = useQuery({ queryKey: adminMailboxesKey, queryFn: () => apiFetch<Mailbox[]>("/admin/mailboxes") });
	const [draft, setDraft] = useState<EndpointDraft | null>(null);
	const [secret, setSecret] = useState<{ title: string; secret: string } | null>(null);
	const [deleting, setDeleting] = useState<WebhookEndpoint | null>(null);
	const [rotating, setRotating] = useState<WebhookEndpoint | null>(null);
	const [logFor, setLogFor] = useState<WebhookEndpoint | null>(null);
	const [testing, setTesting] = useState<string | null>(null);

	const refresh = () => queryClient.invalidateQueries({ queryKey: webhooksKey });

	const save = useMutation<WebhookEndpoint | CreateWebhookResponse, Error, EndpointDraft>({
		mutationFn: (input: EndpointDraft) => {
			const body = {
				name: input.name.trim(),
				url: input.url.trim(),
				events: input.events,
				mailboxIds: input.mailboxIds,
				enabled: input.enabled,
			};
			return input.id
				? apiFetch<WebhookEndpoint>(`/webhooks/${input.id}`, { method: "PATCH", body: JSON.stringify(body) })
				: apiFetch<CreateWebhookResponse>("/webhooks", { method: "POST", body: JSON.stringify(body) });
		},
		onSuccess: (saved, input) => {
			setDraft(null);
			void refresh();
			if ("secret" in saved) setSecret({ title: "Copy your signing secret now", secret: saved.secret });
			else toast(input.id ? t("Webhook updated.") : t("Webhook created."));
		},
		onError: (err) => toast.error(t("Couldn't save the webhook: {message}", { message: err.message })),
	});

	const toggle = useMutation({
		mutationFn: (input: { id: string; enabled: boolean }) =>
			apiFetch<WebhookEndpoint>(`/webhooks/${input.id}`, { method: "PATCH", body: JSON.stringify({ enabled: input.enabled }) }),
		onSuccess: () => void refresh(),
		onError: (err) => toast.error(t("Couldn't change the webhook: {message}", { message: err.message })),
	});

	const remove = useMutation({
		mutationFn: (id: string) => apiFetch<void>(`/webhooks/${id}`, { method: "DELETE" }),
		onSuccess: () => {
			setDeleting(null);
			toast(t("Webhook deleted."));
			void refresh();
		},
		onError: (err) => toast.error(t("Couldn't delete the webhook: {message}", { message: err.message })),
	});

	const rotate = useMutation({
		mutationFn: (id: string) => apiFetch<RotateWebhookSecretResponse>(`/webhooks/${id}/rotate-secret`, { method: "POST" }),
		onSuccess: (result) => {
			setRotating(null);
			setSecret({ title: "Copy your new signing secret now", secret: result.secret });
			void refresh();
		},
		onError: (err) => toast.error(t("Couldn't rotate the secret: {message}", { message: err.message })),
	});

	const test = useMutation({
		mutationFn: (id: string) => apiFetch<WebhookTestResult>(`/webhooks/${id}/test`, { method: "POST" }),
		onSuccess: (result) => {
			if (result.ok) toast.success(t("Test delivered{status}.", { status: result.status ? t(" (HTTP {status})", { status: result.status }) : "" }));
			else toast.error(t("Test failed: {message}", { message: result.error ?? t("no response") }));
			void refresh();
			void queryClient.invalidateQueries({ queryKey: ["webhook-deliveries"] });
		},
		onError: (err) => toast.error(t("Couldn't send the test: {message}", { message: err.message })),
		onSettled: () => setTesting(null),
	});

	const addressOf = (id: string) => mailboxes.data?.find((mailbox) => mailbox.id === id)?.address ?? id;

	const runTest = (endpoint: WebhookEndpoint) => {
		setTesting(endpoint.id);
		test.mutate(endpoint.id);
	};

	return (
		<section className="grid gap-4">
			<div className="flex flex-wrap items-start gap-3">
				<div className="mr-auto">
					<h2 className="flex items-center gap-2 text-base font-medium">
						<Webhook className="size-5 text-muted-foreground" aria-hidden /> {t("Webhooks")}
					</h2>
					<p className="mt-1 max-w-prose text-sm text-muted-foreground">
						{t("Send a signed JSON event to your own service when mail arrives or is sent, bounces, is opened or is clicked. Every request carries an HMAC signature you can verify.")}
					</p>
				</div>
				<Button onClick={() => setDraft(newDraft(mailboxId))}>
					<Plus aria-hidden /> {t("Add webhook")}
				</Button>
			</div>

			{endpoints.isPending ? (
				<p className="text-sm text-muted-foreground">{t("Loading…")}</p>
			) : endpoints.isError ? (
				<p className="text-sm text-destructive">{t("Couldn't load webhooks: {message}", { message: endpoints.error.message })}</p>
			) : endpoints.data.length === 0 ? (
				<p className="rounded-2xl bg-mail-surface p-6 text-sm text-muted-foreground shadow-xs">
					{t("No webhooks yet. Add one to have this deployment call your service when something happens to the mail.")}
				</p>
			) : (
				<ul className="grid gap-2">
					{endpoints.data.map((endpoint) => (
						<li key={endpoint.id} className="rounded-2xl bg-mail-surface p-4 shadow-xs">
							<div className="flex flex-wrap items-start gap-2">
								<div className="mr-auto min-w-0">
									<p className="flex flex-wrap items-center gap-2 font-medium">
										{endpoint.name}
										{!endpoint.enabled && <Badge variant="secondary">{t("Disabled")}</Badge>}
									</p>
									<p className="truncate font-mono text-xs text-muted-foreground">{endpoint.url}</p>
								</div>
								<Switch
									checked={endpoint.enabled}
									aria-label={t("{action} {name}", { action: endpoint.enabled ? t("Disable") : t("Enable"), name: endpoint.name })}
									disabled={toggle.isPending}
									onCheckedChange={(enabled) => toggle.mutate({ id: endpoint.id, enabled })}
								/>
							</div>

							<div className="mt-2 flex flex-wrap gap-1">
								{endpoint.events.map((type) => (
									<Badge key={type} variant="outline" title={t(WEBHOOK_EVENT_INFO[type].description)}>
										{type}
									</Badge>
								))}
							</div>

							<dl className="mt-3 grid gap-x-6 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2">
								<div className="flex gap-2">
									<dt>{t("Mailboxes")}</dt>
									<dd className="min-w-0 truncate text-foreground">
										{endpoint.mailboxIds.length === 0
											? t("Every mailbox")
											: endpoint.mailboxIds.map(addressOf).join(", ")}
									</dd>
								</div>
								<div className="flex gap-2">
									<dt>{t("Last delivery")}</dt>
									<dd className="flex flex-wrap items-center gap-1 text-foreground">
										{endpoint.lastDelivery ? (
											<>
												<Badge
													variant={endpoint.lastDelivery.status === "failed" ? "destructive" : "secondary"}
												>
													{t(STATUS_LABEL[endpoint.lastDelivery.status])}
												</Badge>
												{endpoint.lastDelivery.responseStatus !== null && (
													<span>HTTP {endpoint.lastDelivery.responseStatus}</span>
												)}
												<span>{when(endpoint.lastDelivery.updatedAt)}</span>
											</>
										) : (
											<span>{t("No deliveries yet")}</span>
										)}
									</dd>
								</div>
							</dl>

							{endpoint.consecutiveFailures > 0 && endpoint.enabled && (
								<p className="mt-2 text-xs text-destructive">
									{t("{count} failed attempts in a row.", { count: endpoint.consecutiveFailures })}
								</p>
							)}
							{!endpoint.enabled && endpoint.disabledAt !== null && (
								<p className="mt-2 text-xs text-muted-foreground">
									{t("Turned off automatically after repeated failures. Fix the endpoint, then enable it again.")}
								</p>
							)}

							<div className="mt-3 flex flex-wrap gap-1">
								<Button variant="outline" size="sm" disabled={testing === endpoint.id} onClick={() => runTest(endpoint)}>
									<Send aria-hidden /> {testing === endpoint.id ? t("Sending…") : t("Send test")}
								</Button>
								<Button variant="outline" size="sm" onClick={() => setLogFor(endpoint)}>
									<History aria-hidden /> {t("Deliveries")}
								</Button>
								<Button variant="ghost" size="sm" onClick={() => setRotating(endpoint)}>
									<RotateCw aria-hidden /> {t("Rotate secret")}
								</Button>
								<Button
									variant="ghost"
									size="icon-sm"
									aria-label={t("Edit {name}", { name: endpoint.name })}
									onClick={() => setDraft(draftOf(endpoint))}
								>
									<Pencil className="size-4" />
								</Button>
								<Button
									variant="ghost"
									size="icon-sm"
									aria-label={t("Delete {name}", { name: endpoint.name })}
									onClick={() => setDeleting(endpoint)}
								>
									<Trash2 className="size-4" />
								</Button>
							</div>
						</li>
					))}
				</ul>
			)}

			<EndpointDialog
				draft={draft}
				mailboxes={mailboxes.data ?? []}
				saving={save.isPending}
				onChange={setDraft}
				onOpenChange={(open) => !open && setDraft(null)}
				onSubmit={() => draft && save.mutate(draft)}
			/>

			<SecretDialog secret={secret} onClose={() => setSecret(null)} />

			<DeliveryLogDialog
				endpoint={logFor}
				onOpenChange={(open) => !open && setLogFor(null)}
				onRetried={() => {
					void refresh();
					void queryClient.invalidateQueries({ queryKey: ["webhook-deliveries"] });
				}}
			/>

			<ConfirmDialog
				open={rotating !== null}
				onOpenChange={(open) => !open && setRotating(null)}
			title={t("Rotate the secret for \"{name}\"?", { name: rotating?.name ?? "" })}
			description={t("The new secret is shown once. Until you update the receiver, its signature check will reject deliveries.")}
			confirmLabel={t("Rotate secret")}
				onConfirm={() => rotating && rotate.mutate(rotating.id)}
			/>

			<ConfirmDialog
				open={deleting !== null}
				onOpenChange={(open) => !open && setDeleting(null)}
			title={t("Delete \"{name}\"?", { name: deleting?.name ?? "" })}
			description={t("It stops receiving events immediately, and its delivery log is removed.")}
			confirmLabel={t("Delete")}
				onConfirm={() => deleting && remove.mutate(deleting.id)}
			/>
		</section>
	);
}

function EndpointDialog({
	draft,
	mailboxes,
	saving,
	onChange,
	onOpenChange,
	onSubmit,
}: {
	draft: EndpointDraft | null;
	mailboxes: Mailbox[];
	saving: boolean;
	onChange: (draft: EndpointDraft | null) => void;
	onOpenChange: (open: boolean) => void;
	onSubmit: () => void;
}) {
	const { t } = useI18n();
	const set = <K extends keyof EndpointDraft>(key: K, value: EndpointDraft[K]) => draft && onChange({ ...draft, [key]: value });
	const toggle = <T extends string>(list: T[], value: T): T[] =>
		list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
	const valid = !!draft && draft.name.trim().length > 0 && /^https:\/\//i.test(draft.url.trim()) && draft.events.length > 0;

	return (
		<Dialog open={draft !== null} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
				<form
					id="webhook-form"
					onSubmit={(event) => {
						event.preventDefault();
						if (valid) onSubmit();
					}}
				>
					<DialogHeader>
						<DialogTitle>{draft?.id ? t("Edit webhook") : t("Add a webhook")}</DialogTitle>
						<DialogDescription>
							{t("We POST the event as JSON, signed with the endpoint's own secret. Use an https:// URL on port 443.")}
						</DialogDescription>
					</DialogHeader>
					<div className="grid gap-4 py-2">
						<div className="grid gap-1.5">
							<FieldLabel htmlFor="webhook-name">{t("Name")}</FieldLabel>
							<Input
								id="webhook-name"
								value={draft?.name ?? ""}
								maxLength={100}
								placeholder={t("Billing service")}
								onChange={(event) => set("name", event.target.value)}
							/>
						</div>
						<div className="grid gap-1.5">
							<FieldLabel htmlFor="webhook-url">{t("Endpoint URL")}</FieldLabel>
							<Input
								id="webhook-url"
								type="url"
								inputMode="url"
								value={draft?.url ?? ""}
								placeholder="https://hooks.example.com/mail"
								onChange={(event) => set("url", event.target.value)}
							/>
							<p className="text-xs text-muted-foreground">
								{t("Private addresses, localhost and this deployment's own host are refused.")}
							</p>
						</div>
						<fieldset className="grid gap-2">
							<legend className="mb-1 text-sm font-medium">{t("Events")}</legend>
							{WEBHOOK_EVENT_TYPES.map((type) => (
								<label key={type} className="flex items-start gap-2 text-sm">
									<Checkbox
										checked={draft?.events.includes(type) ?? false}
										onCheckedChange={() => draft && set("events", toggle(draft.events, type))}
										className="mt-0.5"
									/>
									<span>
										<span className="font-mono text-xs">{type}</span>
										<span className="block text-xs text-muted-foreground">{t(WEBHOOK_EVENT_INFO[type].description)}</span>
									</span>
								</label>
							))}
						</fieldset>
						<fieldset className="grid gap-2">
							<legend className="mb-1 text-sm font-medium">{t("Mailboxes")}</legend>
							<p className="text-xs text-muted-foreground">{t("Leave every box clear to follow every mailbox.")}</p>
							{mailboxes.map((mailbox) => (
								<label key={mailbox.id} className="flex items-center gap-2 text-sm">
									<Checkbox
										checked={draft?.mailboxIds.includes(mailbox.id) ?? false}
										onCheckedChange={() => draft && set("mailboxIds", toggle(draft.mailboxIds, mailbox.id))}
									/>
									<span className="font-mono text-xs">{mailbox.address}</span>
								</label>
							))}
						</fieldset>
						<label className="flex items-center gap-2 text-sm">
							<Switch
								checked={draft?.enabled ?? true}
								onCheckedChange={(checked) => set("enabled", checked)}
								aria-label={t("Enabled")}
							/>
							<span>{t("Enabled")}</span>
						</label>
					</div>
					<DialogFooter>
						<Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
							{t("Cancel")}
						</Button>
						<Button type="submit" disabled={saving || !valid}>
							{draft?.id ? t("Save changes") : t("Add webhook")}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

function SecretDialog({
	secret,
	onClose,
}: {
	secret: { title: string; secret: string } | null;
	onClose: () => void;
}) {
	const { t } = useI18n();
	return (
		<Dialog open={secret !== null} onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{secret ? t(secret.title) : t("Signing secret")}</DialogTitle>
					<DialogDescription>
						{t("This is the only time it's shown. Store it in your service; requests are signed with it as ")}
						<code className="font-mono text-xs">v1=&lt;hex HMAC-SHA256&gt;</code>.
					</DialogDescription>
				</DialogHeader>
				<div className="flex items-center gap-2">
					<Input
						readOnly
						value={secret?.secret ?? ""}
						aria-label={t("Webhook signing secret")}
						className="font-mono text-xs"
						onFocus={(event) => event.target.select()}
					/>
					<Button
						type="button"
						variant="outline"
						onClick={async () => {
							if (!secret) return;
							try {
								await navigator.clipboard.writeText(secret.secret);
									toast(t("Secret copied."));
								} catch {
									toast.error(t("Couldn't copy. Select the secret and copy it yourself."));
							}
						}}
					>
						<Copy aria-hidden /> {t("Copy")}
					</Button>
				</div>
				<DialogFooter>
					<Button onClick={onClose}>{t("Done")}</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

function DeliveryLogDialog({
	endpoint,
	onOpenChange,
	onRetried,
}: {
	endpoint: WebhookEndpoint | null;
	onOpenChange: (open: boolean) => void;
	onRetried: () => void;
}) {
	const { t } = useI18n();
	const queryClient = useQueryClient();
	const deliveries = useQuery({
		queryKey: deliveriesKey(endpoint?.id ?? ""),
		queryFn: () => apiFetch<WebhookDelivery[]>(`/webhooks/${endpoint!.id}/deliveries?limit=50`),
		enabled: endpoint !== null,
	});
	const retry = useMutation({
		mutationFn: (deliveryId: string) =>
			apiFetch<WebhookDelivery>(`/webhooks/deliveries/${deliveryId}/retry`, { method: "POST" }),
		onSuccess: (delivery) => {
			toast(
				delivery.status === "success"
					? t("Delivered{status}.", { status: delivery.responseStatus ? t(" (HTTP {status})", { status: delivery.responseStatus }) : "" })
					: t("Retry failed: {message}", { message: delivery.error ?? t("no response") }),
			);
			void queryClient.invalidateQueries({ queryKey: deliveriesKey(endpoint?.id ?? "") });
			onRetried();
		},
		onError: (err) => toast.error(t("Couldn't retry: {message}", { message: err.message })),
	});

	return (
		<Dialog open={endpoint !== null} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>{t("Deliveries — {name}", { name: endpoint?.name ?? "" })}</DialogTitle>
					<DialogDescription>{t("The newest 50 attempts, with the response the endpoint gave.")}</DialogDescription>
				</DialogHeader>
				{deliveries.isPending ? (
					<p className="text-sm text-muted-foreground">{t("Loading…")}</p>
				) : deliveries.isError ? (
					<p className="text-sm text-destructive">{t("Couldn't load deliveries: {message}", { message: deliveries.error.message })}</p>
				) : deliveries.data.length === 0 ? (
					<p className="text-sm text-muted-foreground">{t("Nothing delivered yet. Use “Send test” to try the endpoint.")}</p>
				) : (
					<ul className="grid gap-2">
						{deliveries.data.map((delivery) => (
							<li key={delivery.id} className="rounded-xl border p-3 text-sm">
								<div className="flex flex-wrap items-center gap-2">
									<Badge variant={delivery.status === "failed" ? "destructive" : "secondary"}>
										{t(STATUS_LABEL[delivery.status])}
									</Badge>
									<span className="font-mono text-xs">{delivery.type}</span>
									{delivery.responseStatus !== null && <span>HTTP {delivery.responseStatus}</span>}
									<span className="text-xs text-muted-foreground">
										{t("{count} attempts", { count: delivery.attempts })}
									</span>
									<span className="ml-auto text-xs text-muted-foreground">{when(delivery.createdAt)}</span>
									{delivery.status !== "success" && (
										<Button
											variant="outline"
											size="sm"
											disabled={retry.isPending}
											onClick={() => retry.mutate(delivery.id)}
										>
											<RotateCw aria-hidden /> {t("Retry")}
										</Button>
									)}
								</div>
								{delivery.error && <p className="mt-1 text-xs text-destructive">{delivery.error}</p>}
								{delivery.status === "pending" && delivery.nextAttemptAt !== null && (
									<p className="mt-1 text-xs text-muted-foreground">{t("Next attempt {time}", { time: when(delivery.nextAttemptAt) })}</p>
								)}
							</li>
						))}
					</ul>
				)}
			</DialogContent>
		</Dialog>
	);
}
