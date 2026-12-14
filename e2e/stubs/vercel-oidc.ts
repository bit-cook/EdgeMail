/** E2E runs outside Vercel; the AI SDK's optional OIDC lookup must be a no-op. */
export function getContext(): null {
	return null;
}

export function getVercelOidcToken(): string {
	return "";
}
