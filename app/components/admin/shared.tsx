import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "~/components/ui/button";
import { queryKeys, useMe } from "~/lib/api";
import { useI18n } from "~/lib/i18n";

export const adminKeys = {
	domains: ["admin", "domains"] as const,
	mailboxes: ["admin", "mailboxes"] as const,
	members: (id: string) => ["admin", "members", id] as const,
	aliases: (id: string) => ["admin", "aliases", id] as const,
	backups: (id: string) => ["admin", "backups", id] as const,
	audit: (query: string) => ["admin", "audit", query] as const,
	users: ["admin", "users"] as const,
	health: ["admin", "health"] as const,
	systemHealth: ["admin", "system-health"] as const,
	jobs: ["admin", "jobs"] as const,
	events: ["admin", "events"] as const,
	setup: ["admin", "setup"] as const,
};

export function Section({ title, icon: Icon, children }: { title: string; icon: LucideIcon; children: ReactNode }) {
	return (
		<section className="rounded-2xl bg-mail-surface p-5 shadow-xs">
			<h2 className="mb-4 flex items-center gap-2 text-base font-medium">
				<Icon className="size-5 text-muted-foreground" aria-hidden /> {title}
			</h2>
			{children}
		</section>
	);
}

export function useInvalidateAll() {
	const queryClient = useQueryClient();
	return () => {
		queryClient.invalidateQueries({ queryKey: ["admin"] });
		queryClient.invalidateQueries({ queryKey: queryKeys.me });
	};
}

export function AdminSubpage({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
	const { t } = useI18n();
	const { data: me } = useMe();
	return (
		<div className="min-h-svh bg-mail-canvas">
			<header className="flex h-16 items-center gap-3 px-4">
				<Button variant="ghost" size="icon-lg" className="rounded-full" asChild>
					<Link to="/admin" aria-label={t("Back to administration")}>
						<ArrowLeft className="size-5" />
					</Link>
				</Button>
				<div className="min-w-0">
					<h1 className="truncate text-xl">{title}</h1>
					{description && <p className="text-muted-foreground truncate text-xs">{description}</p>}
				</div>
				<span className="text-muted-foreground ml-auto hidden truncate text-sm sm:block">{me?.email}</span>
			</header>
			<main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 pb-16">{children}</main>
		</div>
	);
}
