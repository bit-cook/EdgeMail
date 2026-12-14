import { useQuery } from "@tanstack/react-query";
import { AtSign, Inbox, Languages, Users } from "lucide-react";
import { Link } from "react-router";
import { AdminSubpage, adminKeys } from "~/components/admin/shared";
import { LanguageSync } from "~/components/extensions/LanguageSync";
import { apiFetch, useMe } from "~/lib/api";
import { useI18n } from "~/lib/i18n";
import type { Domain, Mailbox } from "../../shared/api";
import { DomainsSection, MailboxesSection } from "./admin";
import type { Route } from "./+types/admin-mailboxes";

export function meta(_: Route.MetaArgs) {
	return [{ title: "Mailbox management - EdgeMail" }];
}

export default function AdminMailboxesPage() {
	const { t } = useI18n();
	const { data: me, isPending } = useMe();
	const domains = useQuery({ queryKey: adminKeys.domains, queryFn: () => apiFetch<Domain[]>("/admin/domains"), enabled: !!me?.isAdmin });
	const mailboxes = useQuery({ queryKey: adminKeys.mailboxes, queryFn: () => apiFetch<Mailbox[]>("/admin/mailboxes"), enabled: !!me?.isAdmin });
	const users = useQuery({ queryKey: adminKeys.users, queryFn: () => apiFetch<{ users: { email: string }[] }>("/admin/users"), enabled: !!me?.isAdmin });

	if (isPending) return <div className="min-h-svh bg-mail-canvas" aria-busy />;
	if (!me?.isAdmin) {
		return (
			<main className="flex min-h-svh items-center justify-center bg-mail-canvas p-6 text-center text-sm">
				<p>{t("Only administrators can manage mailboxes.")} <Link to="/" className="text-primary underline">{t("Back to mail")}</Link></p>
			</main>
		);
	}

	const stats = [
		{ label: t("Domains"), value: domains.data?.length ?? 0, icon: Languages },
		{ label: t("Mailboxes"), value: mailboxes.data?.length ?? 0, icon: Inbox },
		{ label: t("Aliases"), value: mailboxes.data?.reduce((sum, mailbox) => sum + mailbox.aliases.length, 0) ?? 0, icon: AtSign },
		{ label: t("People"), value: users.data?.users.length ?? 0, icon: Users },
	];

	return (
		<>
			<LanguageSync />
			<AdminSubpage title={t("Mailbox management")} description={t("Everything needed to run your mail domains and mailboxes.")}>
				<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
					{stats.map(({ label, value, icon: Icon }) => (
						<div key={label} className="rounded-2xl bg-mail-surface p-4 shadow-xs">
							<Icon className="text-muted-foreground mb-2 size-5" aria-hidden />
							<p className="text-2xl font-semibold tabular-nums">{value}</p>
							<p className="text-muted-foreground text-xs">{label}</p>
						</div>
					))}
				</div>
				<DomainsSection />
				<MailboxesSection />
			</AdminSubpage>
		</>
	);
}
