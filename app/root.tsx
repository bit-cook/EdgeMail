import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { isRouteErrorResponse, Link, Links, Meta, Outlet, Scripts, ScrollRestoration, useNavigate } from "react-router";

import type { Route } from "./+types/root";
import { Toaster } from "./components/ui/sonner";
import { I18nProvider, translate } from "./lib/i18n";
import { useNonce } from "./lib/nonce";
import { registerServiceWorker, useServiceWorkerNavigation } from "./lib/pwa";
import { themeInitScript, useTheme } from "./lib/theme";
import "./app.css";

/** The static demo can't be installed: it lives below a path and has no server. */
const installable = !import.meta.env.VITE_DEMO;

export const links: Route.LinksFunction = () => [
	{ rel: "icon", href: `${import.meta.env.BASE_URL}favicon.ico`, sizes: "48x48" },
	...(installable
		? [
				{ rel: "icon", href: "/icons/icon.svg", type: "image/svg+xml" },
				{ rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
				// Behind Cloudflare Access the manifest needs the sign-in cookie.
				{ rel: "manifest", href: "/manifest.webmanifest", crossOrigin: "use-credentials" as const },
			]
		: []),
];

export function Layout({ children }: { children: React.ReactNode }) {
	const nonce = useNonce();
	// The pre-paint theme script sets data-theme/class on <html>, so hydration sees extra attributes.
	return (
		<html lang="zh-CN" suppressHydrationWarning>
			<head>
				<meta charSet="utf-8" />
				{/* viewport-fit=cover: the installed app draws under notches; app.css pads for them. */}
				<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
				<meta name="mobile-web-app-capable" content="yes" />
				<meta name="apple-mobile-web-app-title" content="EdgeMail" />
				<meta name="apple-mobile-web-app-status-bar-style" content="default" />
				{/* Applies the stored theme (and its browser chrome colour) before first paint. */}
				<script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeInitScript() }} />
				{/*
					A strict CSP has no `unsafe-eval`. Zod's JIT probe calls
					`new Function("")`; the throw is caught, but Firefox reports the
					attempt as a CSP violation. Zod keeps its config on this shared
					global, so disable the JIT before any module runs.
				*/}
				<script
					nonce={nonce}
					dangerouslySetInnerHTML={{
						__html: 'globalThis.__zod_globalConfig=Object.assign(globalThis.__zod_globalConfig||{},{jitless:true});',
					}}
				/>
				<Meta />
				<Links nonce={nonce} />
			</head>
			<body>
				{children}
				<ScrollRestoration nonce={nonce} />
				<Scripts nonce={nonce} />
			</body>
		</html>
	);
}

export default function App() {
	const navigate = useNavigate();
	useServiceWorkerNavigation(navigate);
	useEffect(() => registerServiceWorker(), []);
	const { resolved } = useTheme();
	const [queryClient] = useState(
		() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: true } } }),
	);
	return (
		<I18nProvider>
			<QueryClientProvider client={queryClient}>
				<Outlet />
				<Toaster position="bottom-left" theme={resolved} />
			</QueryClientProvider>
		</I18nProvider>
	);
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
	let message = translate("Something went wrong");
	let details = translate("An unexpected error occurred.");
	let stack: string | undefined;

	console.error("Route render failed", error);
	if (isRouteErrorResponse(error)) {
		message = error.status === 404 ? translate("Page not found") : translate("Error");
		details = error.status === 404 ? translate("The requested page could not be found.") : error.statusText || details;
	} else if (import.meta.env.DEV && error instanceof Error) {
		details = error.message;
		stack = error.stack;
	}

	return (
		<main className="container mx-auto p-4 pt-16" role="alert">
			<h1 className="text-xl font-medium">{message}</h1>
			<p className="text-muted-foreground">{details}</p>
			<div className="mt-4 flex gap-3 text-sm">
				<button type="button" onClick={() => window.location.reload()} className="text-primary underline">
					{translate("Retry")}
				</button>
				<Link to="/" className="text-primary underline">
					{translate("Back to mail")}
				</Link>
			</div>
			{stack && (
				<pre className="w-full overflow-x-auto p-4 text-xs">
					<code>{stack}</code>
				</pre>
			)}
		</main>
	);
}
