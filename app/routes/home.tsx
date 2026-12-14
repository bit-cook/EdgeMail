import { Mail } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router";
import type { Me } from "../../shared/api";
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
		<main className="flex min-h-svh flex-col items-center justify-center gap-5 bg-mail-canvas p-6 text-center">
			<div className="flex flex-col items-center gap-2">
				<Mail className="size-11 text-primary" aria-hidden />
				<h1 className="text-3xl font-semibold tracking-tight">EdgeMail</h1>
				<p className="text-sm text-muted-foreground">{t("A secure, simple webmail experience.")}</p>
			</div>
			{checking ? (
				<p className="text-muted-foreground">{t("Loading your mail…")}</p>
			) : me ? (
				<div className="max-w-md space-y-2">
					<p className="font-medium">{t("Signed in as {email}", { email: me.email })}</p>
					<p className="text-muted-foreground text-sm">
						{me.isAdmin ? (
							<>
								{t("There are no mailboxes yet.")}{" "}
								<Link to="/admin" className="text-primary underline">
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
				<div className="max-w-md space-y-3">
					<p className="text-sm text-destructive">{t("Couldn't check your sign-in. Please try again.")}</p>
					<Button variant="outline" onClick={() => window.location.reload()}>{t("Retry")}</Button>
				</div>
			) : (
				<div className="flex max-w-md flex-col items-center gap-3">
					<p className="text-sm text-muted-foreground">{t("Log in with your email and password, or use Cloudflare Access.")}</p>
					<Button asChild size="lg" className="rounded-full px-6">
						<Link to="/login">{t("Log in with email")}</Link>
					</Button>
					<Button variant="outline" asChild className="rounded-full px-6">
						<a href="/access/login">{t("Log in with Cloudflare Access")}</a>
					</Button>
					<p className="text-xs text-muted-foreground">{t("Protected by encrypted session cookies")}</p>
				</div>
			)}
		</main>
	);
}
