import type { ReactNode } from "react";
import { cn } from "cn";

interface AuthShellProps {
	icon: ReactNode;
	title: string;
	description: string;
	children: ReactNode;
	className?: string;
}

/** Shared visual shell for the public landing, sign-in and registration pages. */
export function AuthShell({ icon, title, description, children, className }: AuthShellProps) {
	return (
		<main className="auth-canvas relative isolate flex min-h-svh items-center justify-center overflow-hidden px-4 py-10 sm:px-6 sm:py-14">
			<div aria-hidden className="auth-grid pointer-events-none absolute inset-0 -z-10" />
			<div aria-hidden className="auth-orbit pointer-events-none absolute -top-40 left-1/2 -z-10 size-[36rem] -translate-x-1/2 rounded-full" />
			<section
				className={cn(
					"auth-card w-full max-w-md rounded-3xl border border-border/80 bg-mail-surface/95 p-6 backdrop-blur-xl sm:p-9",
					className,
				)}
			>
				<header className="mb-7 flex flex-col items-center text-center">
					<div className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">{icon}</div>
					<h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">{title}</h1>
					<p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground sm:text-base">{description}</p>
				</header>
				{children}
			</section>
		</main>
	);
}
