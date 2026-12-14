import { ArrowLeft, KeyRound, Mail, UserPlus } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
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
		<main className="flex min-h-svh items-center justify-center bg-mail-canvas p-6">
			<div className="w-full max-w-sm rounded-2xl bg-mail-surface p-6 shadow-xs">
				<div className="mb-6 flex flex-col items-center gap-2 text-center">
					<UserPlus className="size-10 text-primary" aria-hidden />
					<h1 className="text-2xl font-semibold tracking-tight">{t("Create your account")}</h1>
					<p className="text-sm text-muted-foreground">{t("An invitation code from your administrator is required.")}</p>
				</div>
				<form className="grid gap-4" onSubmit={submit}>
					<div className="grid gap-1.5">
						<Label htmlFor="register-name">{t("Display name")}</Label>
						<Input id="register-name" autoComplete="name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
					</div>
					<div className="grid gap-1.5">
						<Label htmlFor="register-email">{t("Email")}</Label>
						<Input id="register-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
					</div>
					<div className="grid gap-1.5">
						<Label htmlFor="register-password">{t("Password")}</Label>
						<Input id="register-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
					</div>
					<div className="grid gap-1.5">
						<Label htmlFor="register-code">{t("Invitation code")}</Label>
						<Input id="register-code" required value={code} onChange={(event) => setCode(event.target.value)} placeholder="INV-XXXX-XXXX-XXXX-XXXX" className="font-mono" />
					</div>
					{error && <p role="alert" className="text-sm text-destructive">{error}</p>}
					<Button type="submit" size="lg" disabled={pending || !email.trim() || !password || !code.trim()}>
						<KeyRound className="size-4" aria-hidden /> {pending ? t("Creating account…") : t("Create account")}
					</Button>
				</form>
				<Button variant="ghost" className="mt-3 w-full" asChild>
					<Link to="/login"><ArrowLeft className="size-4" aria-hidden /> {t("Back to login")}</Link>
				</Button>
				<Button variant="ghost" className="w-full" asChild>
					<Link to="/"><Mail className="size-4" aria-hidden /> {t("Back to mail")}</Link>
				</Button>
			</div>
		</main>
	);
}
