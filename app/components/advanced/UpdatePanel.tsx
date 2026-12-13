/** Advanced → Update: which release this is, and whether GitHub has a newer one. */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowUpCircle, RefreshCw, ShieldAlert } from "lucide-react";
import type { UpdateInfo } from "../../../shared/api";
import { APP_VERSION } from "../../../shared/version";
import { Button } from "~/components/ui/button";
import { apiFetch, queryKeys, useUpdateStatus } from "~/lib/api";
import { formatRelativeShort } from "~/lib/format";
import { useI18n } from "~/lib/i18n";
import { cn } from "~/lib/utils";

/**
 * A deployment-level panel, so it has no mailbox of its own. Opening this page
 * is also what clears the dot beside Advanced (see the route).
 */
export function UpdatePanel() {
	const { t } = useI18n();
	const update = useUpdateStatus();
	const queryClient = useQueryClient();
	const info = update.data;
	const latest = info?.latest ?? null;
	const behind = !!info?.available && !!latest;
	const disabled = info?.error === "Update check is off";

	// The normal answer is cached for hours, so "Check again" has to ask for a fresh one.
	const check = useMutation({
		mutationFn: () => apiFetch<UpdateInfo>("/admin/update?fresh=1"),
		onSuccess: (fresh) => queryClient.setQueryData(queryKeys.update, fresh),
	});

	const headline = behind
		? info.advisory
			? t("Security update {version} is available", { version: latest })
			: t("Version {version} is available", { version: latest })
		: info?.ok
			? latest
				? t("You're on the latest release ({version})", { version: latest })
				: t("You're on {version}", { version: APP_VERSION })
			: t("You're on {version}", { version: APP_VERSION });

	const details = behind
		? t("You're on {version}{released}", {
				version: info.current,
				released: info.publishedAt ? t(" · released {time}", { time: formatRelativeShort(info.publishedAt) }) : "",
			})
		: disabled
			? t("Update checks are turned off for this deployment (UPDATE_CHECK=off).")
			: info?.ok
				? latest
					? t("Checked {time}", { time: formatRelativeShort(info.checkedAt) })
					: t("No releases have been published yet.")
				: (info?.error ? t(info.error) : t("Couldn't check for updates"));

	return (
		<section className="grid gap-4">
			<div>
				<h2 className="text-base font-medium">{t("Update")}</h2>
				<p className="mt-1 max-w-prose text-sm text-muted-foreground">
					{t("This build is {version}. When a newer release exists, a dot appears beside Advanced in the sidebar and goes away once you open this page. The check asks GitHub for the latest release; nothing about this deployment is sent except the version.", { version: APP_VERSION })}
				</p>
			</div>

			{update.isPending ? (
				<p className="text-sm text-muted-foreground">{t("Checking…")}</p>
			) : update.isError ? (
				<div className="rounded-2xl bg-mail-surface p-6 shadow-xs">
					<p className="text-sm">{t("You're on {version}.", { version: APP_VERSION })}</p>
					<p className="mt-1 text-sm text-muted-foreground">{t("Couldn't check for updates: {message}", { message: update.error.message })}</p>
					<Button variant="outline" className="mt-4" onClick={() => check.mutate()} disabled={check.isPending}>
						<RefreshCw className={cn(check.isPending && "animate-spin")} aria-hidden /> {t("Try again")}
					</Button>
				</div>
			) : !info ? null : (
				<div className={cn("rounded-2xl bg-mail-surface p-6 shadow-xs", info.advisory && "ring-1 ring-destructive/30")}>
					<p className="flex items-center gap-2 text-sm font-medium">
						{info.advisory ? (
							<ShieldAlert className="size-5 shrink-0 text-destructive" aria-hidden />
						) : behind ? (
							<ArrowUpCircle className="size-5 shrink-0 text-primary" aria-hidden />
						) : null}
						{headline}
					</p>
					{behind && info.notes && <p className="mt-2 max-w-prose text-sm text-muted-foreground">{info.notes}</p>}
					<p className="mt-2 text-xs text-muted-foreground">
						{details}
						{info.deployedAt ? t(" · deployed {time}", { time: formatRelativeShort(Date.parse(info.deployedAt)) }) : ""}
					</p>
					<div className="mt-4 flex flex-wrap gap-2">
						{behind && info.releaseUrl && (
							<Button asChild>
								<a href={info.releaseUrl} target="_blank" rel="noreferrer">
									{t("Release notes")}
								</a>
							</Button>
						)}
						{!disabled && (
							<Button variant="outline" onClick={() => check.mutate()} disabled={check.isPending}>
								<RefreshCw className={cn(check.isPending && "animate-spin")} aria-hidden />
								{behind ? t("Check again") : t("Check for updates")}
							</Button>
						)}
					</div>
				</div>
			)}
		</section>
	);
}
