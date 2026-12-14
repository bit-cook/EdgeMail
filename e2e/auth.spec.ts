import { expect, test } from "./fixtures";

test("a user signs in with email and password and signs out", async ({ page, request, consoleErrors }) => {
	const email = `login-${crypto.randomUUID().slice(0, 8)}@example.test`;
	const password = "a strong test password";
	expect((await request.post("/api/admin/users", { data: { email, displayName: "Login User", password, isAdmin: true } })).status()).toBe(201);

	try {
		await page.goto("/login");
		await expect(page.getByRole("heading", { name: "Log in to EdgeMail" })).toBeVisible();
		await page.getByLabel("Email").fill(email);
		await page.getByLabel("Password", { exact: true }).fill("wrong password");
		await page.getByRole("button", { name: "Log in", exact: true }).click();
		await expect(page.getByRole("alert")).toContainText("Invalid email or password");
		consoleErrors.splice(0);

		await page.getByLabel("Password", { exact: true }).fill(password);
		await page.getByRole("button", { name: "Log in", exact: true }).click();
		await expect(page).toHaveURL(/\/mail\/[^/]+\/inbox$/);
		await page.goto("/admin");
		await expect(page.getByRole("heading", { name: "Administration", exact: true })).toBeVisible();

		await page.goto("/account");
		await page.getByRole("link", { name: "Sign out" }).click();
		await expect(page).toHaveURL(/\/login$/);
	} finally {
		await request.delete(`/api/admin/users/${encodeURIComponent(email)}`).catch(() => null);
	}
});

test("registration requires an administrator invitation code", async ({ page, request, consoleErrors }) => {
	const email = `invite-${crypto.randomUUID().slice(0, 8)}@example.test`;
	const created = await request.post("/api/admin/invites", { data: { email, expiresInDays: 7 } });
	expect(created.status()).toBe(201);
	const { code } = await created.json() as { code: string };
	try {
		await page.goto("/register");
		await page.getByLabel("Display name").fill("Invited User");
		await page.getByLabel("Email").fill(email);
		await page.getByLabel("Password", { exact: true }).fill("invited password");
		await page.getByLabel("Invitation code").fill("INV-XXXX-XXXX-XXXX-XXXX");
		await page.getByRole("button", { name: "Create account", exact: true }).click();
		await expect(page.getByRole("alert")).toContainText("Invalid or expired invitation code");
		consoleErrors.splice(0);
		await page.getByLabel("Invitation code").fill(code);
		await page.getByRole("button", { name: "Create account", exact: true }).click();
		await expect(page).toHaveURL(/\/$/);
		await expect(page.getByText(/You don't have access to any mailboxes yet/)).toBeVisible();
	} finally {
		await request.delete(`/api/admin/users/${encodeURIComponent(email)}`).catch(() => null);
	}
});
