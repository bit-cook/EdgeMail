import { ArrowLeft, Cloud, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { AuthShell } from "~/components/auth/auth-shell";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { useI18n } from "~/lib/i18n";
import type { Route } from "./+types/login";

export function meta(_: Route.MetaArgs) {
	return [{ title: "Log in - EdgeMail" }];
}

export default function LoginPage() {
	const { t } = useI18n();
	const navigate = useNavigate();
	const [params] = useSearchParams();
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [showPassword, setShowPassword] = useState(false);
	const [error, setError] = useState(params.get("error") === "access" ? t("Cloudflare Access sign-in failed. Please try again or use your email and password.") : "");
	const [pending, setPending] = useState(false);

	if (import.meta.env.VITE_DEMO) return <Navigate to="/" replace />;

	const submit = async (event: React.FormEvent) => {
		event.preventDefault();
		setPending(true);
		setError("");
		try {
			const response = await fetch("/auth/login", {
				method: "POST",
				credentials: "same-origin",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ email: email.trim(), password }),
			});
			const data = (await response.json().catch(() => null)) as { error?: string } | null;
			if (!response.ok) throw new Error(data?.error === "Invalid email or password" ? t("Invalid email or password") : data?.error || t("Couldn't sign you in. Please try again."));
			const next = params.get("next");
			navigate(next && next.startsWith("/") && !next.startsWith("//") ? next : "/", { replace: true });
		} catch (err) {
			setError((err as Error).message);
		} finally {
			setPending(false);
		}
	};

	return (
		<AuthShell
			icon={<Mail className="size-7" aria-hidden />}
			title={t("Log in to EdgeMail")}
			description={t("Use the email account and password provided by your administrator.")}
		>
			<form className="grid gap-5" onSubmit={submit}>
				<div className="grid gap-2">
					<Label htmlFor="login-email" className="text-sm font-medium">
						{t("Email")}
					</Label>
					<Input
						id="login-email"
						type="email"
						autoComplete="username"
						required
						value={email}
						onChange={(event) => setEmail(event.target.value)}
						className="h-11 rounded-xl px-3.5 text-base md:text-base"
						placeholder="alice@example.com"
					/>
				</div>
				<div className="grid gap-2">
					<Label htmlFor="login-password" className="text-sm font-medium">
						{t("Password")}
					</Label>
					<div className="relative">
						<Input
							id="login-password"
							type={showPassword ? "text" : "password"}
							autoComplete="current-password"
							required
							value={password}
							onChange={(event) => setPassword(event.target.value)}
							className="h-11 rounded-xl px-3.5 pr-12 text-base md:text-base"
						/>
						<button
							type="button"
							onClick={() => setShowPassword((value) => !value)}
							className="text-muted-foreground absolute top-1/2 right-1.5 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg transition hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
							aria-label={showPassword ? t("Hide password") : t("Show password")}
						>
							{showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
						</button>
					</div>
				</div>
				{error && (
					<p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 px-3.5 py-3 text-sm leading-5 text-destructive">
						{error}
					</p>
				)}
				<Button type="submit" size="lg" disabled={pending} className="h-12 w-full rounded-xl text-base shadow-lg shadow-primary/15 transition hover:bg-primary/90 hover:shadow-primary/25">
					<LockKeyhole className="size-4" aria-hidden /> {pending ? t("Signing in…") : t("Log in")}
				</Button>
			</form>
			<div className="my-6 flex items-center gap-3 text-sm text-muted-foreground">
				<span className="h-px flex-1 bg-border" /> {t("or")} <span className="h-px flex-1 bg-border" />
			</div>
			<Button variant="outline" size="lg" className="h-12 w-full rounded-xl border-border bg-mail-surface text-base text-foreground shadow-sm transition hover:bg-muted" asChild>
				<a href="/access/login">
					<Cloud className="size-4" aria-hidden /> {t("Log in with Cloudflare Access")}
				</a>
			</Button>
			<div className="mt-6 grid gap-3 text-center">
				<Link to="/register" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
					{t("Have an invitation code? Create an account")}
				</Link>
				<Link to="/" className="inline-flex items-center justify-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground">
					<ArrowLeft className="size-4" aria-hidden /> {t("Back to mail")}
				</Link>
			</div>
			<p className="mt-6 flex items-center justify-center gap-1.5 border-t border-border/70 pt-5 text-center text-xs leading-5 text-muted-foreground">
				<ShieldCheck className="size-4 shrink-0 text-primary/70" aria-hidden /> {t("Protected by encrypted session cookies")}
			</p>
		</AuthShell>
	);
}
