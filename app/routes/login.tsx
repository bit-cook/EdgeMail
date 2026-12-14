import { ArrowLeft, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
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
		<main className="flex min-h-svh items-center justify-center bg-mail-canvas p-6">
			<div className="w-full max-w-sm rounded-2xl bg-mail-surface p-6 shadow-xs">
				<div className="mb-6 flex flex-col items-center gap-2 text-center">
					<Mail className="size-10 text-primary" aria-hidden />
					<h1 className="text-2xl font-semibold tracking-tight">{t("Log in to EdgeMail")}</h1>
					<p className="text-sm text-muted-foreground">{t("Use the email account and password provided by your administrator.")}</p>
				</div>
				<form className="grid gap-4" onSubmit={submit}>
					<div className="grid gap-1.5">
						<Label htmlFor="login-email">{t("Email")}</Label>
						<Input id="login-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
					</div>
					<div className="grid gap-1.5">
						<Label htmlFor="login-password">{t("Password")}</Label>
						<div className="relative">
							<Input
								id="login-password"
								type={showPassword ? "text" : "password"}
								autoComplete="current-password"
								required
								value={password}
								onChange={(event) => setPassword(event.target.value)}
								className="pr-10"
							/>
							<button
								type="button"
								onClick={() => setShowPassword((value) => !value)}
								className="text-muted-foreground absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 hover:text-foreground"
								aria-label={showPassword ? t("Hide password") : t("Show password")}
							>
								{showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
							</button>
						</div>
					</div>
					{error && <p role="alert" className="text-sm text-destructive">{error}</p>}
					<Button type="submit" size="lg" disabled={pending || !email.trim() || !password}>
						<LockKeyhole className="size-4" aria-hidden /> {pending ? t("Signing in…") : t("Log in")}
					</Button>
				</form>
				<div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
					<span className="h-px flex-1 bg-border" /> {t("or")} <span className="h-px flex-1 bg-border" />
				</div>
				<Button variant="outline" className="w-full" asChild>
					<a href="/access/login">{t("Log in with Cloudflare Access")}</a>
				</Button>
				<Button variant="ghost" className="mt-3 w-full" asChild>
					<Link to="/register">{t("Have an invitation code? Create an account")}</Link>
				</Button>
				<Button variant="ghost" className="w-full" asChild>
					<Link to="/"><ArrowLeft className="size-4" aria-hidden /> {t("Back to mail")}</Link>
				</Button>
			</div>
		</main>
	);
}
