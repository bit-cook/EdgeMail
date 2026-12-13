/** Advanced → API tokens: scoped credentials for scripts, agents and MCP clients. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
	ALL_SCOPES,
	SCOPE_INFO,
	type ApiToken,
	type CreateApiTokenResponse,
	type Mailbox,
	type Scope,
} from "../../../shared/api";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label as FieldLabel } from "~/components/ui/label";
import { ConfirmDialog } from "~/components/mail/LabelDialog";
import { apiFetch, useMe } from "~/lib/api";
import { useI18n } from "~/lib/i18n";

const tokensKey = ["tokens"] as const;
const adminMailboxesKey = ["admin", "mailboxes"] as const;

const date = (ms: number | null) => (ms === null ? "—" : new Date(ms).toLocaleDateString());
const dateTime = (ms: number | null) => (ms === null ? "Never" : new Date(ms).toLocaleString());

interface TokenDraft {
	name: string;
	email: string;
	scopes: Scope[];
	mailboxIds: string[];
	expiresInDays: string;
}

function emptyDraft(email: string): TokenDraft {
	return { name: "", email, scopes: ["mail:read", "mail:draft"], mailboxIds: [], expiresInDays: "" };
}

export function ApiTokensPanel() {
	const { t } = useI18n();
	const queryClient = useQueryClient();
	const { data: me } = useMe();
	const tokens = useQuery({ queryKey: tokensKey, queryFn: () => apiFetch<ApiToken[]>("/tokens") });
	const mailboxes = useQuery({ queryKey: adminMailboxesKey, queryFn: () => apiFetch<Mailbox[]>("/admin/mailboxes") });
	const [draft, setDraft] = useState<TokenDraft | null>(null);
	const [secret, setSecret] = useState<CreateApiTokenResponse | null>(null);
	const [revoking, setRevoking] = useState<ApiToken | null>(null);

	const create = useMutation({
		mutationFn: (input: TokenDraft) =>
			apiFetch<CreateApiTokenResponse>("/tokens", {
				method: "POST",
				body: JSON.stringify({
					name: input.name.trim(),
					email: input.email.trim(),
					scopes: input.scopes,
					mailboxIds: input.mailboxIds,
					...(input.expiresInDays ? { expiresInDays: Number(input.expiresInDays) } : {}),
				}),
			}),
		onSuccess: (created) => {
			setDraft(null);
			setSecret(created);
			void queryClient.invalidateQueries({ queryKey: tokensKey });
		},
		onError: (err) => toast.error(t("Couldn't create the token: {message}", { message: err.message })),
	});

	const revoke = useMutation({
		mutationFn: (id: string) => apiFetch<void>(`/tokens/${id}`, { method: "DELETE" }),
		onSuccess: () => {
			toast(t("Token revoked."));
			setRevoking(null);
			void queryClient.invalidateQueries({ queryKey: tokensKey });
		},
		onError: (err) => toast.error(t("Couldn't revoke the token: {message}", { message: err.message })),
	});

	const addressOf = (id: string) => mailboxes.data?.find((m) => m.id === id)?.address ?? id;

	return (
		<section className="grid gap-4">
			<div className="flex flex-wrap items-start gap-3">
				<div className="mr-auto">
					<h2 className="flex items-center gap-2 text-base font-medium">
						<KeyRound className="size-5 text-muted-foreground" aria-hidden /> {t("API tokens")}
					</h2>
					<p className="mt-1 max-w-prose text-sm text-muted-foreground">
						{t("Tokens let a script or an AI agent act as a person, with only the scopes and mailboxes you choose. Every send waits for approval unless the mailbox says otherwise.")}
					</p>
				</div>
				<Button onClick={() => setDraft(emptyDraft(me?.email ?? ""))}>
					<Plus aria-hidden /> {t("Create token")}
				</Button>
			</div>

			{tokens.isPending ? (
				<p className="text-sm text-muted-foreground">{t("Loading…")}</p>
			) : tokens.isError ? (
				<p className="text-sm text-destructive">{t("Couldn't load tokens: {message}", { message: tokens.error.message })}</p>
			) : tokens.data.length === 0 ? (
				<p className="rounded-2xl bg-mail-surface p-6 text-sm text-muted-foreground shadow-xs">
					{t("No API tokens yet. Create one for an agent or script; you'll see the secret once.")}
				</p>
			) : (
				<ul className="grid gap-2">
					{tokens.data.map((token) => (
						<li key={token.id} className="rounded-2xl bg-mail-surface p-4 shadow-xs">
							<div className="flex flex-wrap items-start gap-2">
								<div className="mr-auto min-w-0">
									<p className="flex flex-wrap items-center gap-2 font-medium">
										{token.name}
										{token.revokedAt !== null && <Badge variant="secondary">{t("Revoked")}</Badge>}
										{token.expiresAt !== null && token.expiresAt <= Date.now() && <Badge variant="secondary">{t("Expired")}</Badge>}
									</p>
									<p className="truncate font-mono text-xs text-muted-foreground">{token.email}</p>
								</div>
								{token.revokedAt === null && (
									<Button
										variant="ghost"
										size="icon-sm"
										aria-label={t("Revoke {name}", { name: token.name })}
										onClick={() => setRevoking(token)}
										disabled={revoke.isPending}
									>
										<Trash2 className="size-4" />
									</Button>
								)}
							</div>
							<div className="mt-2 flex flex-wrap gap-1">
								{token.scopes.map((scope) => (
									<Badge key={scope} variant="outline" title={t(SCOPE_INFO[scope].description)}>
										{scope}
									</Badge>
								))}
							</div>
							<dl className="mt-3 grid gap-x-6 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2">
								<div className="flex gap-2">
									<dt>{t("Mailboxes")}</dt>
									<dd className="min-w-0 truncate text-foreground">
										{token.mailboxIds.length === 0 ? t("Every mailbox their email can open") : token.mailboxIds.map(addressOf).join(", ")}
									</dd>
								</div>
								<div className="flex gap-2">
									<dt>{t("Created")}</dt>
									<dd className="text-foreground">{date(token.createdAt)}</dd>
								</div>
								<div className="flex gap-2">
									<dt>{t("Last used")}</dt>
									<dd className="text-foreground">{token.lastUsedAt === null ? t("Never") : dateTime(token.lastUsedAt)}</dd>
								</div>
								<div className="flex gap-2">
									<dt>{t("Expires")}</dt>
									<dd className="text-foreground">{token.expiresAt === null ? t("Never") : date(token.expiresAt)}</dd>
								</div>
							</dl>
						</li>
					))}
				</ul>
			)}

			<CreateTokenDialog
				draft={draft}
				mailboxes={mailboxes.data ?? []}
				saving={create.isPending}
				onChange={setDraft}
				onOpenChange={(open) => !open && setDraft(null)}
				onSubmit={() => draft && create.mutate(draft)}
			/>

			<Dialog open={secret !== null} onOpenChange={(open) => !open && setSecret(null)}>
				<DialogContent className="sm:max-w-lg">
					<DialogHeader>
						<DialogTitle>{t("Copy your token now")}</DialogTitle>
						<DialogDescription>
							{t("This is the only time it's shown. Store it in the client that uses it; if you lose it, create another.")}
						</DialogDescription>
					</DialogHeader>
					<div className="flex items-center gap-2">
						<Input readOnly value={secret?.token ?? ""} aria-label={t("New API token")} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
						<Button
							type="button"
							variant="outline"
							onClick={async () => {
								if (!secret) return;
								try {
									await navigator.clipboard.writeText(secret.token);
									toast(t("Token copied."));
								} catch {
									toast.error(t("Couldn't copy. Select the token and copy it yourself."));
								}
							}}
						>
							<Copy aria-hidden /> {t("Copy")}
						</Button>
					</div>
					<DialogFooter>
						<Button onClick={() => setSecret(null)}>{t("Done")}</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<ConfirmDialog
				open={revoking !== null}
				onOpenChange={(open) => !open && setRevoking(null)}
			title={t("Revoke \"{name}\"?", { name: revoking?.name ?? "" })}
			description={t("The client using it stops working immediately. This can't be undone.")}
			confirmLabel={t("Revoke")}
				onConfirm={() => revoking && revoke.mutate(revoking.id)}
			/>
		</section>
	);
}

function CreateTokenDialog({
	draft,
	mailboxes,
	saving,
	onChange,
	onOpenChange,
	onSubmit,
}: {
	draft: TokenDraft | null;
	mailboxes: Mailbox[];
	saving: boolean;
	onChange: (draft: TokenDraft | null) => void;
	onOpenChange: (open: boolean) => void;
	onSubmit: () => void;
}) {
	const { t } = useI18n();
	const set = <K extends keyof TokenDraft>(key: K, value: TokenDraft[K]) => draft && onChange({ ...draft, [key]: value });
	const toggle = <T extends string>(list: T[], value: T): T[] =>
		list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

	return (
		<Dialog open={draft !== null} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
				<form
					id="create-token-form"
					onSubmit={(e) => {
						e.preventDefault();
						if (draft && draft.name.trim() && draft.scopes.length) onSubmit();
					}}
				>
					<DialogHeader>
						<DialogTitle>{t("Create a token")}</DialogTitle>
						<DialogDescription>{t("It acts as the email you choose, within these scopes and mailboxes.")}</DialogDescription>
					</DialogHeader>
					<div className="grid gap-4 py-2">
						<div className="grid gap-1.5">
							<FieldLabel htmlFor="token-name">{t("Name")}</FieldLabel>
							<Input
								id="token-name"
								value={draft?.name ?? ""}
								maxLength={100}
								placeholder="Claude Desktop"
								onChange={(e) => set("name", e.target.value)}
							/>
						</div>
						<div className="grid gap-1.5">
							<FieldLabel htmlFor="token-email">{t("Acts as")}</FieldLabel>
							<Input
								id="token-email"
								type="email"
								value={draft?.email ?? ""}
								placeholder="person@example.com"
								onChange={(e) => set("email", e.target.value)}
							/>
							<p className="text-xs text-muted-foreground">{t("An admin, or someone who can already open a mailbox.")}</p>
						</div>
						<fieldset className="grid gap-2">
							<legend className="mb-1 text-sm font-medium">{t("Scopes")}</legend>
							{ALL_SCOPES.map((scope) => (
								<label key={scope} className="flex items-start gap-2 text-sm">
									<Checkbox
										checked={draft?.scopes.includes(scope) ?? false}
										onCheckedChange={() => draft && set("scopes", toggle(draft.scopes, scope))}
										className="mt-0.5"
									/>
									<span>
										<span className="font-mono text-xs">{scope}</span>
										<span className="block text-xs text-muted-foreground">{t(SCOPE_INFO[scope].description)}</span>
									</span>
								</label>
							))}
						</fieldset>
						<fieldset className="grid gap-2">
							<legend className="mb-1 text-sm font-medium">{t("Mailboxes")}</legend>
							<p className="text-xs text-muted-foreground">{t("Leave every box clear to allow every mailbox their email can open.")}</p>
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
						<div className="grid gap-1.5">
							<FieldLabel htmlFor="token-expiry">{t("Expires after (days)")}</FieldLabel>
							<Input
								id="token-expiry"
								type="number"
								min={1}
								max={3650}
								value={draft?.expiresInDays ?? ""}
								placeholder={t("Never")}
								onChange={(e) => set("expiresInDays", e.target.value)}
							/>
						</div>
					</div>
					<DialogFooter>
						<Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
							{t("Cancel")}
						</Button>
						<Button type="submit" disabled={saving || !draft?.name.trim() || !draft.scopes.length}>
							{t("Create token")}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
