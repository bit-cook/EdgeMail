import { describe, expect, it } from "vitest";
import { hashInviteCode, hashPassword, newInviteCode, verifyPassword } from "../workers/auth/password";

describe("local password hashing", () => {
	it("hashes with a random salt and verifies only the right password", async () => {
		const first = await hashPassword("correct horse battery staple");
		const second = await hashPassword("correct horse battery staple");
		expect(first).not.toBe(second);
		expect(first).toMatch(/^pbkdf2\$120000\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
		expect(await verifyPassword("correct horse battery staple", first)).toBe(true);
		expect(await verifyPassword("wrong password", first)).toBe(false);
	});

	it("fails closed for malformed or missing hashes", async () => {
		expect(await verifyPassword("anything", null)).toBe(false);
		expect(await verifyPassword("anything", "not-a-hash")).toBe(false);
		expect(await verifyPassword("anything", "pbkdf2$1$bad$bad")).toBe(false);
	});

	it("creates unambiguous invitation codes and hashes them case-insensitively", async () => {
		const codes = Array.from({ length: 100 }, () => newInviteCode());
		for (const code of codes) expect(code).toMatch(/^INV-[A-Z2-9]{4}(?:-[A-Z2-9]{4}){3}$/);
		expect(new Set(codes).size).toBe(codes.length);
		expect(await hashInviteCode(`  ${codes[0]!.toLowerCase()}  `)).toBe(await hashInviteCode(codes[0]!));
	});
});
