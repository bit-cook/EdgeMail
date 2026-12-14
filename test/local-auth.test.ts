import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { CreateInviteResponse, DirectoryUsers, Me } from "../shared/api";
import { readSession } from "../workers/auth/session";
import { createWorker } from "../workers";

const BASE = "http://localhost";

function call(path: string, init?: RequestInit) {
	return exports.default.fetch(new Request(`${BASE}${path}`, init));
}

function post(path: string, body: unknown, method = "POST", cookie?: string) {
	return call(path, {
		method,
		headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
		body: JSON.stringify(body),
	});
}

function sessionCookie(response: Response): string {
	const value = response.headers.get("set-cookie");
	if (!value) throw new Error("Missing Set-Cookie");
	return value.split(";")[0]!;
}

describe("local email and password accounts", () => {
	it("routes the exact Access entry point to the callback", async () => {
		const worker = createWorker(() => new Response("Not found", { status: 404 }));
		const response = await worker.fetch(new Request(`${BASE}/access`) as Parameters<typeof worker.fetch>[0], env, {} as ExecutionContext);
		const login = await worker.fetch(new Request(`${BASE}/access/login`) as Parameters<typeof worker.fetch>[0], env, {} as ExecutionContext);
		expect(response.status).toBe(302);
		expect(response.headers.get("location")).toBe("/access/callback");
		expect(login.status).toBe(302);
		expect(login.headers.get("location")).toBe("/access/callback");
	});

	it("creates an account, signs in, uses the session and refuses non-admin access", async () => {
		const email = `local-${crypto.randomUUID().slice(0, 8)}@example.test`;
		expect((await post("/api/admin/users", { email, displayName: "Local User", password: "a strong password" })).status).toBe(201);

		const listed = await (await call("/api/admin/users")).json<DirectoryUsers>();
		expect(listed.users.find((user) => user.email === email)?.localAccount).toMatchObject({ displayName: "Local User", status: "active", hasPassword: true });

		expect((await post("/auth/login", { email, password: "wrong password" })).status).toBe(401);
		const login = await post("/auth/login", { email, password: "a strong password" });
		expect(login.status).toBe(200);
		expect(login.headers.get("set-cookie")).toMatch(/cfw_session=.*HttpOnly.*SameSite=Lax/);
		const cookie = sessionCookie(login);

		const me = await (await call("/api/me", { headers: { cookie } })).json<Me>();
		expect(me).toMatchObject({ email, isAdmin: false, authMethod: "password" });
		expect((await call("/api/admin/users", { headers: { cookie } })).status).toBe(403);

		const logout = await post("/auth/logout", {}, "POST", cookie);
		expect(logout.status).toBe(200);
		expect(logout.headers.get("set-cookie")).toMatch(/cfw_session=;.*Max-Age=0/);
		expect(await readSession(new Request(`${BASE}/api/me`, { headers: { cookie } }), env)).toBeNull();
	});

	it("resets passwords, disables accounts and deletes local logins", async () => {
		const email = `manage-${crypto.randomUUID().slice(0, 8)}@example.test`;
		await post("/api/admin/users", { email, password: "first password", isAdmin: true });
		const firstLogin = await post("/auth/login", { email, password: "first password" });
		expect(firstLogin.status).toBe(200);
		const firstCookie = sessionCookie(firstLogin);

		expect((await post(`/api/admin/users/${encodeURIComponent(email)}`, { password: "second password" }, "PATCH")).status).toBe(200);
		expect(await readSession(new Request(`${BASE}/api/me`, { headers: { cookie: firstCookie } }), env)).toBeNull();
		expect((await post("/auth/login", { email, password: "first password" })).status).toBe(401);
		expect((await post("/auth/login", { email, password: "second password" })).status).toBe(200);

		expect((await post(`/api/admin/users/${encodeURIComponent(email)}`, { status: "disabled" }, "PATCH")).status).toBe(200);
		expect((await post("/auth/login", { email, password: "second password" })).status).toBe(401);

		expect((await call(`/api/admin/users/${encodeURIComponent(email)}`, { method: "DELETE" })).status).toBe(204);
		expect((await post("/auth/login", { email, password: "second password" })).status).toBe(401);
	});
});

describe("invitation-only registration", () => {
	it("requires a valid unused invitation and enforces email restrictions", async () => {
		const email = `invited-${crypto.randomUUID().slice(0, 8)}@example.test`;
		const created = await post("/api/admin/invites", { email, expiresInDays: 7 });
		expect(created.status).toBe(201);
		const { code, invite } = await created.json<CreateInviteResponse>();
		expect(code).toMatch(/^INV-[A-Z0-9]{4}(?:-[A-Z0-9]{4}){3}$/);
		expect(invite.email).toBe(email);

		expect((await post("/auth/register", { email, password: "invited password", code: "INV-XXXX-XXXX-XXXX-XXXX" })).status).toBe(400);
		expect((await post("/auth/register", { email: `other-${crypto.randomUUID().slice(0, 8)}@example.test`, password: "invited password", code })).status).toBe(400);
		const registered = await post("/auth/register", { email, displayName: "Invited User", password: "invited password", code });
		expect(registered.status).toBe(201);
		const cookie = sessionCookie(registered);
		const me = await (await call("/api/me", { headers: { cookie } })).json<Me>();
		expect(me).toMatchObject({ email, authMethod: "password", isAdmin: false });
		expect((await post("/auth/register", { email: `reuse-${crypto.randomUUID().slice(0, 8)}@example.test`, password: "invited password", code })).status).toBe(400);
	});

	it("lets an administrator revoke an unused invitation", async () => {
		const created = await post("/api/admin/invites", { expiresInDays: 1 });
		const { code, invite } = await created.json<CreateInviteResponse>();
		expect((await call(`/api/admin/invites/${invite.id}`, { method: "DELETE" })).status).toBe(204);
		const email = `revoked-${crypto.randomUUID().slice(0, 8)}@example.test`;
		expect((await post("/auth/register", { email, password: "invited password", code })).status).toBe(400);
	});
});
