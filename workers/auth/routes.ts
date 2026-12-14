import { Hono } from "hono";
import { z } from "zod";
import { normalizeAddress } from "../../shared/address";
import { auditAction, parseBody, parseOptionalBody, rateLimit } from "../api/common";
import { HttpError } from "../lib/http";
import { getRegistry } from "../registry/RegistryDO";
import { authenticate } from "./access";
import { hashInviteCode, hashPassword, verifyPassword } from "./password";
import { clearedSessionCookie, destroySession, issueSession, sessionCookie } from "./session";

const LoginBody = z.object({
	email: z.string().trim().min(3).max(320),
	password: z.string().min(1).max(200),
});
const LogoutBody = z.object({ access: z.boolean().optional() });
const RegisterBody = z.object({
	email: z.string().trim().min(3).max(320),
	password: z.string().min(8).max(200),
	displayName: z.string().trim().max(100).default(""),
	code: z.string().trim().min(4).max(100),
});

export const authRoutes = new Hono<{ Bindings: Env }>();

authRoutes.onError((err, c) => {
	if (err instanceof HttpError) return c.json({ error: err.message }, err.status);
	console.error("Authentication route failed", err);
	return c.json({ error: "Internal error" }, 500);
});

authRoutes.use("*", async (c, next) => {
	c.header("Cache-Control", "no-store");
	const origin = c.req.header("Origin");
	if (origin && c.req.method !== "GET" && c.req.method !== "HEAD" && origin !== new URL(c.req.url).origin) {
		throw new HttpError(403, "Cross-origin request refused");
	}
	await next();
});

/** Public email/password sign-in. It lives outside /api so Access never blocks it. */
authRoutes.post("/auth/login", async (c) => {
	const ip = c.req.header("cf-connecting-ip") ?? "unknown";
	await rateLimit(c.env.API_LIMITER, `login:${ip}`);
	const body = await parseBody(c.req.raw, LoginBody);
	const email = normalizeAddress(body.email);
	const registry = getRegistry(c.env);
	const user = await registry.getUser(email);
	if (!user || user.status !== "active" || !(await verifyPassword(body.password, user.passwordHash))) {
		throw new HttpError(401, "Invalid email or password");
	}
	const session = await issueSession(c.req.raw, c.env, email);
	await registry.recordUserLogin(email);
	c.header("Set-Cookie", sessionCookie(c.req.raw, session.token));
	return c.json({ ok: true, email });
});

/** Invitation-only registration. There is deliberately no open sign-up route. */
authRoutes.post("/auth/register", async (c) => {
	const ip = c.req.header("cf-connecting-ip") ?? "unknown";
	await rateLimit(c.env.API_LIMITER, `register:${ip}`);
	const body = await parseBody(c.req.raw, RegisterBody);
	const email = normalizeAddress(body.email);
	const registry = getRegistry(c.env);
	if (await registry.getUser(email)) throw new HttpError(409, "An account already exists for this email");
	const passwordHash = await hashPassword(body.password);
	const invite = await registry.consumeInvite(await hashInviteCode(body.code), email);
	if (!invite) throw new HttpError(400, "Invalid or expired invitation code");
	await registry.ensureUser(email, body.displayName);
	await registry.setUserPassword(email, passwordHash);
	const session = await issueSession(c.req.raw, c.env, email);
	await registry.recordUserLogin(email);
	await auditAction(c.env, { email, kind: "user" }, "invite.used", invite.id, { email });
	c.header("Set-Cookie", sessionCookie(c.req.raw, session.token));
	return c.json({ ok: true, email }, 201);
});

authRoutes.post("/auth/logout", async (c) => {
	const body = (await parseOptionalBody(c.req.raw, LogoutBody)) ?? {};
	await destroySession(c.req.raw, c.env);
	c.header("Set-Cookie", clearedSessionCookie(c.req.raw));
	return c.json({ ok: true, redirect: body.access ? "/cdn-cgi/access/logout" : "/login" });
});

/** Access-protected entry point; Cloudflare performs the interactive login first. */
authRoutes.get("/access", (c) => c.redirect("/access/callback", 302));
authRoutes.get("/access/login", (c) => c.redirect("/access/callback", 302));

/** Exchanges a verified Access identity for the same local session used by password sign-in. */
authRoutes.get("/access/callback", async (c) => {
	try {
		const identity = await authenticate(c.req.raw, c.env);
		const registry = getRegistry(c.env);
		const user = await registry.ensureUser(identity.email);
		if (user.status !== "active") throw new Error("Account disabled");
		const session = await issueSession(c.req.raw, c.env, identity.email);
		await registry.recordUserLogin(identity.email);
		c.header("Set-Cookie", sessionCookie(c.req.raw, session.token));
		return c.redirect("/", 302);
	} catch {
		return c.redirect("/login?error=access", 302);
	}
});
