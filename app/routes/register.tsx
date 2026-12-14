import { ArrowLeft, KeyRound, Mail, ShieldCheck, UserPlus } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { AuthShell } from "~/components/auth/auth-shell";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { useI18n } from "~/lib/i18n";
import type { Route } from "./+types/register";

export function meta(_: Route.MetaArgs) {
	return [{ title: "Create account - EdgeMail" }];
}

export default function RegisterPage() {
	const { t } = useI18n();
	const navigate = useNavigate();
	const [displayName, setDisplayName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [code, setCode] = useState("");
	const [error, setError] = useState("");
	const [pending, setPending] = useState(false);

	if (import.meta.env.VITE_DEMO) return <Navigate to="/" replace />;

	const submit = async (event: React.FormEvent) => {
		event.preventDefault();
		setPending(true);
		setError("");
		try {
			const response = await fetch("/auth/register", {
				method: "POST",
				credentials: "same-origin",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ displayName: displayName.trim(), email: email.trim(), password, code: code.trim() }),
			});
			const data = (await response.json().catch(() => null)) as { error?: string } | null;
			if (!response.ok) {
				const message = data?.error === "Invalid or expired invitation code"
					? t("Invalid or expired invitation code")
					: data?.error === "An account already exists for this email"
						? t("An account already exists for this email")
						: data?.error || t("Couldn't create your account. Please try again.");
				throw new Error(message);
			}
			navigate("/", { replace: true });
		} catch (err) {
			setError((err as Error).message);
		} finally {
			setPending(false);
		}
	};

	return (
		<AuthShell
			icon={<UserPlus className="size-7" aria-hidden />}
			title={t("Create your account")}
			description={t("An invitation code from your administrator is required.")}
		>
			<form className="grid gap-5" onSubmit={submit}>
				<div className="grid gap-2">
					<Label htmlFor="register-name" className="text-sm font-medium">
						{t("Display name")}
					</Label>
					<Input
						id="register-name"
						autoComplete="name"
						value={displayName}
						onChange={(event) => setDisplayName(event.target.value)}
						className="h-11 rounded-xl px-3.5 text-base md:text-base"
						placeholder="Alice"
					/>
				</div>
				<div className="grid gap-2">
					<Label htmlFor="register-email" className="text-sm font-medium">
						{t("Email")}
					</Label>
					<Input
						id="register-email"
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
					<Label htmlFor="register-password" className="text-sm font-medium">
						{t("Password")}
					</Label>
					<Input
						id="register-password"
						type="password"
						autoComplete="new-password"
						minLength={8}
						required
						value={password}
						onChange={(event) => setPassword(event.target.value)}
						className="h-11 rounded-xl px-3.5 text-base md:text-base"
					/>
				</div>
				<div className="grid gap-2">
					<Label htmlFor="register-code" className="text-sm font-medium">
						{t("Invitation code")}
					</Label>
					<Input
						id="register-code"
						required
						value={code}
						onChange={(event) => setCode(event.target.value)}
						placeholder="INV-XXXX-XXXX-XXXX-XXXX"
						className="h-11 rounded-xl px-3.5 font-mono text-base md:text-base"
					/>
				</div>
				{error && (
					<p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 px-3.5 py-3 text-sm leading-5 text-destructive">
						{error}
					</p>
				)}
				<Button type="submit" size="lg" disabled={pending} className="h-12 w-full rounded-xl text-base shadow-lg shadow-primary/15 transition hover:bg-primary/90 hover:shadow-primary/25">
					<KeyRound className="size-4" aria-hidden /> {pending ? t("Creating account…") : t("Create account")}
				</Button>
			</form>
			<div className="mt-6 grid gap-3 border-t border-border/70 pt-5 text-center">
				<Link to="/login" className="inline-flex items-center justify-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline">
					<ArrowLeft className="size-4" aria-hidden /> {t("Back to login")}
				</Link>
				<Link to="/" className="inline-flex items-center justify-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground">
					<Mail className="size-4" aria-hidden /> {t("Back to mail")}
				</Link>
			</div>
			<p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs leading-5 text-muted-foreground">
				<ShieldCheck className="size-4 shrink-0 text-primary/70" aria-hidden /> {t("Protected by encrypted session cookies")}
			</p>
		</AuthShell>
	);
}
