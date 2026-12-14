import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Pencil, Plus, Search, ShieldCheck, Trash2, UserCheck, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { AdminSubpage, Section, adminKeys } from "~/components/admin/shared";
import { LanguageSync } from "~/components/extensions/LanguageSync";
import { ConfirmDialog } from "~/components/mail/LabelDialog";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { apiFetch, queryKeys, useMe } from "~/lib/api";
import { formatRelativeShort } from "~/lib/format";
import { useI18n } from "~/lib/i18n";
import { cn } from "~/lib/utils";
import type { CreateInviteResponse, DirectoryUser, DirectoryUsers, Invite, ManagedUserInput } from "../../shared/api";
import type { Route } from "./+types/admin-users";

export function meta(_: Route.MetaArgs) {
	return [{ title: "User management - EdgeMail" }];
}

interface UserForm {
	email: string;
	displayName: string;
	password: string;
	status: "active" | "disabled";
	isAdmin: boolean;
}

const emptyForm: UserForm = { email: "", displayName: "", password: "", status: "active", isAdmin: false };

export default function AdminUsersPage() {
	const { t } = useI18n();
	const { data: me, isPending } = useMe();
	const queryClient = useQueryClient();
	const usersQuery = useQuery({ queryKey: adminKeys.users, queryFn: () => apiFetch<DirectoryUsers>("/admin/users"), enabled: !!me?.isAdmin });
	const [search, setSearch] = useState("");
	const [form, setForm] = useState<UserForm | null>(null);
	const [editingEmail, setEditingEmail] = useState<string | null>(null);
	const [deleting, setDeleting] = useState<DirectoryUser | null>(null);
	const [inviteEmail, setInviteEmail] = useState("");
	const [inviteDays, setInviteDays] = useState(7);
	const [createdCode, setCreatedCode] = useState<string | null>(null);
	const invitesQuery = useQuery({ queryKey: [...adminKeys.users, "invites"], queryFn: () => apiFetch<Invite[]>("/admin/invites"), enabled: !!me?.isAdmin });
	const refresh = () => {
		void queryClient.invalidateQueries({ queryKey: adminKeys.users });
		void queryClient.invalidateQueries({ queryKey: queryKeys.me });
	};

	const save = useMutation({
		mutationFn: (input: ManagedUserInput) =>
			apiFetch(editingEmail ? `/admin/users/${encodeURIComponent(editingEmail)}` : "/admin/users", {
				method: editingEmail ? "PATCH" : "POST",
				body: JSON.stringify(input),
			}),
		onSuccess: () => {
			toast(editingEmail ? t("User updated.") : t("User created."));
			setForm(null);
			setEditingEmail(null);
			refresh();
		},
		onError: (err) => toast.error(err.message),
	});
	const remove = useMutation({
		mutationFn: (email: string) => apiFetch(`/admin/users/${encodeURIComponent(email)}`, { method: "DELETE" }),
		onSuccess: () => {
			toast(t("Local account deleted."));
			setDeleting(null);
			refresh();
		},
		onError: (err) => toast.error(err.message),
	});
	const update = useMutation({
		mutationFn: ({ email, input }: { email: string; input: Partial<ManagedUserInput> }) =>
			apiFetch(`/admin/users/${encodeURIComponent(email)}`, { method: "PATCH", body: JSON.stringify(input) }),
		onSuccess: () => {
			toast(t("User updated."));
			refresh();
		},
		onError: (err) => toast.error(err.message),
	});
	const createInvite = useMutation({
		mutationFn: () => apiFetch<CreateInviteResponse>("/admin/invites", { method: "POST", body: JSON.stringify({ ...(inviteEmail.trim() ? { email: inviteEmail.trim() } : {}), expiresInDays: inviteDays }) }),
		onSuccess: (result) => {
			setCreatedCode(result.code);
			setInviteEmail("");
			refresh();
		},
		onError: (err) => toast.error(err.message),
	});
	const revokeInvite = useMutation({
		mutationFn: (id: string) => apiFetch(`/admin/invites/${encodeURIComponent(id)}`, { method: "DELETE" }),
		onSuccess: () => refresh(),
		onError: (err) => toast.error(err.message),
	});

	const users = usersQuery.data?.users ?? [];
	const filtered = useMemo(() => {
		const query = search.trim().toLowerCase();
		return users.filter((user) => !query || user.email.toLowerCase().includes(query) || (user.localAccount?.displayName ?? "").toLowerCase().includes(query));
	}, [users, search]);

	if (isPending) return <div className="min-h-svh bg-mail-canvas" aria-busy />;
	if (!me?.isAdmin) {
		return (
			<main className="flex min-h-svh items-center justify-center bg-mail-canvas p-6 text-center text-sm">
				<p>{t("Only administrators can manage users.")} <Link to="/" className="text-primary underline">{t("Back to mail")}</Link></p>
			</main>
		);
	}

	const stats = [
		{ label: t("People"), value: users.length, icon: Users },
		{ label: t("Active accounts"), value: users.filter((user) => user.localAccount?.status === "active").length, icon: UserCheck },
		{ label: t("Password enabled"), value: users.filter((user) => user.localAccount?.hasPassword).length, icon: KeyRound },
		{ label: t("Administrators"), value: users.filter((user) => user.isAdmin).length, icon: ShieldCheck },
	];

	const openEdit = (user: DirectoryUser) => {
		setEditingEmail(user.email);
		setForm({
			email: user.email,
			displayName: user.localAccount?.displayName ?? "",
			password: "",
			status: user.localAccount?.status ?? "active",
			isAdmin: user.isAdmin,
		});
	};

	const submit = (event: React.FormEvent) => {
		event.preventDefault();
		if (!form) return;
		save.mutate({
			email: form.email.trim(),
			displayName: form.displayName.trim(),
			status: form.status,
			isAdmin: form.isAdmin,
			...(form.password ? { password: form.password } : {}),
		});
	};

	return (
		<>
			<LanguageSync />
			<AdminSubpage title={t("User management")} description={t("Accounts, passwords, access status and administrator permissions.")}>
				<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
					{stats.map(({ label, value, icon: Icon }) => (
						<div key={label} className="rounded-2xl bg-mail-surface p-4 shadow-xs">
							<Icon className="text-muted-foreground mb-2 size-5" aria-hidden />
							<p className="text-2xl font-semibold tabular-nums">{value}</p>
							<p className="text-muted-foreground text-xs">{label}</p>
						</div>
					))}
				</div>

				<Section title={t("People")} icon={Users}>
					<div className="mb-4 flex flex-wrap gap-2">
						<div className="relative min-w-48 flex-1">
							<Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
							<Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("Search users")} aria-label={t("Search users")} className="pl-9" />
						</div>
						<Button onClick={() => { setEditingEmail(null); setForm({ ...emptyForm }); }}>
							<Plus className="size-4" /> {t("Create user")}
						</Button>
					</div>
					<p className="text-muted-foreground mb-4 text-sm">
						{t("Mailbox roles are managed on the mailbox page. Here you control whether a person can sign in and whether they are an administrator.")}
					</p>
					<ul className="divide-y rounded-lg border">
						{filtered.length === 0 && <li className="text-muted-foreground p-4 text-sm">{t("No users match.")}</li>}
						{filtered.map((user) => {
							const account = user.localAccount;
							const isSelf = me.email === user.email && me.authMethod === "password";
							return (
								<li key={user.email} className="flex flex-wrap items-start gap-3 p-4 text-sm">
									<div className="min-w-0 flex-1">
										<div className="flex flex-wrap items-center gap-2">
											<span className="truncate font-medium">{account?.displayName || user.email}</span>
											{user.isAdmin && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">{t("Administrator")}</span>}
											{user.bootstrapAdmin && <span className="rounded-full bg-muted px-2 py-0.5 text-xs">ADMIN_EMAILS</span>}
											{account && <span className={cn("rounded-full px-2 py-0.5 text-xs", account.status === "active" ? "bg-emerald-600/10 text-emerald-700 dark:text-emerald-300" : "bg-muted text-muted-foreground")}>{account.status === "active" ? t("Active") : t("Disabled")}</span>}
										</div>
										<p className="text-muted-foreground mt-1 truncate text-xs">{user.email}</p>
										<p className="text-muted-foreground mt-1 text-xs">
											{account?.hasPassword ? t("Password enabled") : t("No password account")}
											{account?.lastLoginAt && ` · ${t("last signed in {time}", { time: formatRelativeShort(account.lastLoginAt) })}`}
											{` · ${t("{count} mailboxes", { count: user.mailboxes.length })}`}
										</p>
									</div>
									<div className="flex flex-wrap gap-1.5">
										<Button variant="outline" size="sm" onClick={() => openEdit(user)}>
											<Pencil className="size-3.5" /> {account?.hasPassword ? t("Reset password") : t("Set password")}
										</Button>
										{account && (
											<Button variant="ghost" size="sm" disabled={update.isPending} onClick={() => update.mutate({ email: user.email, input: { status: account.status === "active" ? "disabled" : "active" } })}>
												{account.status === "active" ? t("Disable") : t("Enable")}
											</Button>
										)}
										{!user.bootstrapAdmin && (
											<Button variant="ghost" size="sm" disabled={update.isPending} onClick={() => update.mutate({ email: user.email, input: { isAdmin: !user.isAdmin } })}>
												{user.isAdmin ? t("Remove administrator") : t("Make administrator")}
											</Button>
										)}
										{account && !isSelf && (
											<Button variant="ghost" size="icon-sm" aria-label={t("Delete local account for {email}", { email: user.email })} onClick={() => setDeleting(user)}>
												<Trash2 className="size-4" />
											</Button>
										)}
									</div>
								</li>
							);
						})}
					</ul>
				</Section>

				<Section title={t("Invitations")} icon={KeyRound}>
					<p className="text-muted-foreground mb-4 text-sm">{t("Invitation codes are the only way to create an account. A code can be limited to one email and expires automatically.")}</p>
					{createdCode && (
						<div className="mb-4 rounded-lg border border-emerald-600/30 bg-emerald-600/10 p-3">
							<p className="text-xs font-medium text-emerald-800 dark:text-emerald-300">{t("Invitation created. Share this code now; it will not be shown again.")}</p>
							<div className="mt-2 flex flex-wrap items-center gap-2">
								<code className="font-mono text-sm break-all">{createdCode}</code>
								<Button variant="outline" size="sm" onClick={() => void navigator.clipboard?.writeText(createdCode)}>{t("Copy")}</Button>
							</div>
						</div>
					)}
					<form className="mb-4 flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); createInvite.mutate(); }}>
						<div className="min-w-48 flex-1">
							<Label htmlFor="invite-email">{t("Restricted email (optional)")}</Label>
							<Input id="invite-email" type="email" placeholder="alice@example.com" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} />
						</div>
						<div>
							<Label htmlFor="invite-days">{t("Expires in")}</Label>
							<select id="invite-days" value={inviteDays} onChange={(event) => setInviteDays(Number(event.target.value))} className="h-8 rounded-lg border bg-transparent px-2 text-sm">
								<option value={1}>{t("1 day")}</option>
								<option value={7}>{t("7 days")}</option>
								<option value={30}>{t("30 days")}</option>
							</select>
						</div>
						<Button type="submit" disabled={createInvite.isPending}><KeyRound className="size-4" /> {t("Generate invitation")}</Button>
					</form>
					<ul className="divide-y rounded-lg border text-sm">
						{invitesQuery.data?.length === 0 && <li className="text-muted-foreground p-3 text-sm">{t("No invitations yet.")}</li>}
						{invitesQuery.data?.map((invite) => {
							const state = invite.revokedAt ? t("Revoked") : invite.usedAt ? t("Used") : invite.expiresAt <= Date.now() ? t("Expired") : t("Active");
							return (
								<li key={invite.id} className="flex flex-wrap items-center gap-2 p-3">
									<div className="min-w-0 flex-1">
										<p className="truncate font-medium">{invite.email ?? t("Any email")}</p>
										<p className="text-muted-foreground text-xs">{t("Created by {email}", { email: invite.createdBy })} · {t("Expires {time}", { time: formatRelativeShort(invite.expiresAt) })}</p>
									</div>
									<span className="rounded-full bg-muted px-2 py-0.5 text-xs">{state}</span>
									{!invite.usedAt && !invite.revokedAt && <Button variant="ghost" size="sm" onClick={() => revokeInvite.mutate(invite.id)}>{t("Revoke")}</Button>}
								</li>
							);
						})}
					</ul>
				</Section>

				<Dialog open={form !== null} onOpenChange={(open) => { if (!open) { setForm(null); setEditingEmail(null); } }}>
					<DialogContent className="sm:max-w-md">
						<form onSubmit={submit} className="grid gap-4">
							<DialogHeader>
								<DialogTitle>{editingEmail ? t("Edit user") : t("Create user")}</DialogTitle>
								<DialogDescription>{editingEmail ? t("Update the account, password or permissions.") : t("Create an account that can sign in with email and password.")}</DialogDescription>
							</DialogHeader>
							<div className="grid gap-1.5">
								<Label htmlFor="user-email">{t("Email")}</Label>
								<Input id="user-email" type="email" required disabled={editingEmail !== null} value={form?.email ?? ""} onChange={(event) => setForm((current) => current ? { ...current, email: event.target.value } : current)} />
							</div>
							<div className="grid gap-1.5">
								<Label htmlFor="user-name">{t("Display name")}</Label>
								<Input id="user-name" value={form?.displayName ?? ""} onChange={(event) => setForm((current) => current ? { ...current, displayName: event.target.value } : current)} />
							</div>
							<div className="grid gap-1.5">
								<Label htmlFor="user-password">{editingEmail ? t("New password (optional)") : t("Password")}</Label>
								<Input id="user-password" type="password" autoComplete="new-password" minLength={8} required={!editingEmail} value={form?.password ?? ""} onChange={(event) => setForm((current) => current ? { ...current, password: event.target.value } : current)} />
							</div>
							<div className="grid gap-1.5">
								<Label htmlFor="user-status">{t("Status")}</Label>
								<select id="user-status" value={form?.status ?? "active"} onChange={(event) => setForm((current) => current ? { ...current, status: event.target.value as "active" | "disabled" } : current)} className="h-8 rounded-lg border bg-transparent px-2 text-sm">
									<option value="active">{t("Active")}</option>
									<option value="disabled">{t("Disabled")}</option>
								</select>
							</div>
							<label className="flex items-center gap-2 text-sm">
								<input type="checkbox" checked={form?.isAdmin ?? false} onChange={(event) => setForm((current) => current ? { ...current, isAdmin: event.target.checked } : current)} />
								{t("Administrator")}
							</label>
							<DialogFooter>
								<Button type="button" variant="ghost" onClick={() => { setForm(null); setEditingEmail(null); }}>{t("Cancel")}</Button>
								<Button type="submit" disabled={save.isPending || !form?.email.trim() || (!editingEmail && !form?.password)}>{save.isPending ? t("Saving…") : t("Save")}</Button>
							</DialogFooter>
						</form>
					</DialogContent>
				</Dialog>

				<ConfirmDialog
					open={deleting !== null}
					onOpenChange={(open) => !open && setDeleting(null)}
					title={t("Delete local account for {email}?", { email: deleting?.email ?? "" })}
					description={t("The person can no longer sign in with a password. Mailbox memberships are kept and can be assigned again later.")}
					confirmLabel={t("Delete account")}
					onConfirm={() => deleting && remove.mutate(deleting.email)}
				/>
			</AdminSubpage>
		</>
	);
}
