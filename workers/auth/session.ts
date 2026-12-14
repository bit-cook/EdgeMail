import { normalizeAddress } from "../../shared/address";
import { getRegistry } from "../registry/RegistryDO";
import { hashSessionToken, newSessionToken } from "./password";

export const SESSION_COOKIE = "cfw_session";
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

function cookie(request: Request, token: string, maxAge: number): string {
	const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
	return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function sessionCookie(request: Request, token: string): string {
	return cookie(request, token, SESSION_MAX_AGE_SECONDS);
}

export function clearedSessionCookie(request: Request): string {
	return cookie(request, "", 0);
}

export async function issueSession(request: Request, env: Env, rawEmail: string): Promise<{ token: string; expiresAt: number }> {
	const token = newSessionToken();
	const expiresAt = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
	await getRegistry(env).createUserSession({
		id: await hashSessionToken(token),
		userEmail: normalizeAddress(rawEmail),
		expiresAt,
		userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
		ip: request.headers.get("cf-connecting-ip") ?? null,
	});
	return { token, expiresAt };
}

/** Null when the cookie is missing, invalid, expired or belongs to a disabled account. */
export async function readSession(request: Request, env: Env): Promise<{ email: string; sessionId: string } | null> {
	const header = request.headers.get("cookie") ?? "";
	const token = header
		.split(";")
		.map((part) => part.trim())
		.find((part) => part.startsWith(`${SESSION_COOKIE}=`))
		?.slice(SESSION_COOKIE.length + 1);
	if (!token) return null;
	const registry = getRegistry(env);
	const sessionId = await hashSessionToken(token);
	const session = await registry.getUserSession(sessionId);
	if (!session || session.expiresAt <= Date.now()) return null;
	const user = await registry.getUser(session.userEmail);
	if (!user || user.status !== "active") return null;
	if (Date.now() - session.lastSeenAt > TOUCH_INTERVAL_MS) await registry.touchUserSession(sessionId, Date.now());
	return { email: user.email, sessionId };
}

export async function destroySession(request: Request, env: Env): Promise<void> {
	const header = request.headers.get("cookie") ?? "";
	const token = header
		.split(";")
		.map((part) => part.trim())
		.find((part) => part.startsWith(`${SESSION_COOKIE}=`))
		?.slice(SESSION_COOKIE.length + 1);
	if (token) await getRegistry(env).deleteUserSession(await hashSessionToken(token));
}
