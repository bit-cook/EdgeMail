import { AlertCircle, Cloud, LoaderCircle, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router";
import type { Me } from "../../shared/api";
import { AuthShell } from "~/components/auth/auth-shell";
import { Button } from "~/components/ui/button";
import { apiUrl, lastMailbox } from "~/lib/api";
import { useI18n } from "~/lib/i18n";
import type { Route } from "./+types/home";

export function meta(_: Route.MetaArgs) {
	return [{ title: "EdgeMail" }];
}

/** Sends the user to their last-used mailbox (or the first one they can open). */
export default function Home() {
	const { t } = useI18n();
	const [me, setMe] = useState<Me | null>(null);
	const [checking, setChecking] = useState(true);
	const [failed, setFailed] = useState(false);

	useEffect(() => {
		let active = true;
		void fetch(apiUrl("/me"), { redirect: "manual", credentials: "same-origin" })
			.then(async (res) => {
				if (res.type === "opaqueredirect" || res.status === 401) return null;
				if (!res.ok) throw new Error(res.statusText);
				return (await res.json()) as Me;
			})
			.then((value) => {
				if (active) setMe(value);
			})
			.catch(() => {
				if (active) setFailed(true);
			})
			.finally(() => {
				if (active) setChecking(false);
			});
		return () => {
			active = false;
		};
	}, []);

	if (me && me.mailboxes.length > 0) {
		const remembered = lastMailbox();
		const target = me.mailboxes.find((m) => m.id === remembered) ?? me.mailboxes[0]!;
		return <Navigate to={`/mail/${target.id}/inbox`} replace />;
	}
	if (me?.isAdmin) return <Navigate to="/admin" replace />;

	return (
		<AuthShell icon={<Mail className="size-7" aria-hidden />} title="EdgeMail" description={t("A secure, simple webmail experience.")}>
			{checking ? (
				<div className="flex flex-col items-center gap-3 py-6 text-muted-foreground" role="status">
					<LoaderCircle className="size-5 animate-spin text-primary" aria-hidden />
					<p className="text-sm">{t("Loading your mail…")}</p>
				</div>
			) : me ? (
				<div className="rounded-2xl border border-border/70 bg-muted/40 p-5 text-center">
					<p className="font-medium text-foreground">{t("Signed in as {email}", { email: me.email })}</p>
					<p className="mt-2 text-sm leading-6 text-muted-foreground">
						{me.isAdmin ? (
							<>
								{t("There are no mailboxes yet.")}{" "}
								<Link to="/admin" className="font-medium text-primary underline underline-offset-4">
									{t("Add a domain and a mailbox")}
								</Link>
								.
							</>
						) : (
							t("You don't have access to any mailboxes yet. Ask an administrator to add you.")
						)}
					</p>
				</div>
			) : failed ? (
				<div className="rounded-2xl border border-destructive/20 bg-destructive/5 p-5 text-center">
					<AlertCircle className="mx-auto mb-2 size-5 text-destructive" aria-hidden />
					<p className="text-sm leading-6 text-destructive">{t("Couldn't check your sign-in. Please try again.")}</p>
					<Button variant="outline" className="mt-4 h-10 rounded-xl px-5" onClick={() => window.location.reload()}>
						{t("Retry")}
					</Button>
				</div>
			) : (
				<>
					<p className="mb-6 text-center text-sm leading-6 text-muted-foreground sm:text-base">
						{t("Log in with your email and password, or use Cloudflare Access.")}
					</p>
					<div className="grid gap-3">
						<Button asChild size="lg" className="h-12 w-full rounded-xl text-base shadow-lg shadow-primary/15 transition hover:bg-primary/90 hover:shadow-primary/25">
							<Link to="/login">
								<LockKeyhole className="size-4" aria-hidden /> {t("Log in with email")}
							</Link>
						</Button>
						<Button
							variant="outline"
							asChild
							size="lg"
							className="h-12 w-full rounded-xl border-border bg-mail-surface text-base text-foreground shadow-sm transition hover:bg-muted"
						>
							<a href="/access/login">
								<Cloud className="size-4" aria-hidden /> {t("Log in with Cloudflare Access")}
							</a>
						</Button>
					</div>
					<p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs leading-5 text-muted-foreground sm:text-sm">
						<ShieldCheck className="size-4 shrink-0 text-primary/70" aria-hidden /> {t("Protected by encrypted session cookies")}
					</p>
				</>
			)}
		</AuthShell>
	);
}
