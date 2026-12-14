/** Password hashing and opaque session tokens for local email/password sign-in. */

const PBKDF2_ITERATIONS = 120_000;
const SALT_BYTES = 16;
const KEY_BYTES = 32;

function base64Url(bytes: Uint8Array): string {
	return btoa(String.fromCharCode(...bytes))
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
	const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
	const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
	return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
	return diff === 0;
}

/** `pbkdf2$<iterations>$<salt>$<hash>`, all binary values base64url. */
export async function hashPassword(password: string): Promise<string> {
	const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
	const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
	const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS }, key, KEY_BYTES * 8);
	return `pbkdf2$${PBKDF2_ITERATIONS}$${base64Url(salt)}$${base64Url(new Uint8Array(bits))}`;
}

/** False for malformed hashes as well as wrong passwords. */
export async function verifyPassword(password: string, encoded: string | null): Promise<boolean> {
	if (!encoded) return false;
	const [scheme, iterations, salt, expected] = encoded.split("$");
	if (scheme !== "pbkdf2" || !iterations || !salt || !expected || Number(iterations) !== PBKDF2_ITERATIONS) return false;
	try {
		const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
		const bits = await crypto.subtle.deriveBits(
			{ name: "PBKDF2", hash: "SHA-256", salt: fromBase64Url(salt).buffer as ArrayBuffer, iterations: PBKDF2_ITERATIONS },
			key,
			KEY_BYTES * 8,
		);
		return equalBytes(new Uint8Array(bits), fromBase64Url(expected));
	} catch {
		return false;
	}
}

/** 32 random bytes, base64url. Only its SHA-256 hash is stored. */
export function newSessionToken(): string {
	return base64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function hashSessionToken(token: string): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
	return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Crockford base32: no I, L, O, U, 0 or 1, so codes stay unambiguous when copied. */
const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Human-readable invitation code, grouped for easier copying from chat or email. */
export function newInviteCode(): string {
	let value = "";
	while (value.length < 16) {
		// Reject the last eight values of each 256-byte range to avoid modulo bias.
		for (const byte of crypto.getRandomValues(new Uint8Array(32))) {
			if (byte >= 248) continue;
			value += INVITE_ALPHABET[byte & 31];
			if (value.length === 16) break;
		}
	}
	return `INV-${value.slice(0, 4)}-${value.slice(4, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}`;
}

export async function hashInviteCode(code: string): Promise<string> {
	return hashSessionToken(code.trim().toUpperCase());
}
