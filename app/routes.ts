import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
	index("routes/home.tsx"),
	route("login", "routes/login.tsx"),
	route("register", "routes/register.tsx"),
	route("unified", "routes/unified.tsx"),
	route("account", "routes/account.tsx"),
	route("admin", "routes/admin.tsx"),
	route("admin/mailboxes", "routes/admin-mailboxes.tsx"),
	route("admin/users", "routes/admin-users.tsx"),
	route("mail", "routes/mail.tsx"),
	route("mail/:mailboxId", "routes/mailbox.tsx", [
		index("routes/mailbox-index.tsx"),
		route("contacts", "routes/contacts.tsx"),
		route("analytics", "routes/analytics.tsx"),
		route("advanced", "routes/advanced.tsx"),
		route("settings", "routes/settings.tsx"),
		route("approvals", "routes/approvals.tsx"),
		route("screener", "routes/screener.tsx"),
		route("ext/:extensionId", "routes/extension-page.tsx"),
		route(":folder", "routes/folder.tsx", [route(":threadId", "routes/thread.tsx")]),
	]),
] satisfies RouteConfig;
