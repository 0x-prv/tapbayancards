// Workers caps PBKDF2 at 100,000 iterations, so this is both the default and
// the only count the Worker will compute. A stored hash with a higher count
// predates that limit: it is verified and re-hashed offline by
// scripts/migrate-admin-password.ts via lib/auth/legacy-passwords.ts, and
// verifyPassword below refuses it rather than failing inside a request.
const WORKERS_MAX_ITERATIONS = 100_000;
const DEFAULT_ITERATIONS = WORKERS_MAX_ITERATIONS;
const SALT_BYTES = 16;
const KEY_BYTES = 32;
const HASH_ALGORITHM = "pbkdf2-sha256";

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(normalized);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function configuredIterations(value?: number): number {
  const iterations = value ?? DEFAULT_ITERATIONS;
  if (iterations !== WORKERS_MAX_ITERATIONS) {
    throw new Error(`PBKDF2 iterations must be ${WORKERS_MAX_ITERATIONS}, the most Workers will compute in a request.`);
  }
  return iterations;
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password) as unknown as BufferSource, "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as unknown as BufferSource, iterations }, key, KEY_BYTES * 8);
  return new Uint8Array(bits);
}

function constantTimeEqual(left: Uint8Array, right: Uint8Array): boolean {
  const length = Math.max(left.length, right.length);
  let difference = left.length ^ right.length;
  for (let index = 0; index < length; index += 1) difference |= (left[index % Math.max(left.length, 1)] ?? 0) ^ (right[index % Math.max(right.length, 1)] ?? 0);
  return difference === 0;
}

export async function hashPassword(password: string, options?: { iterations?: number }): Promise<string> {
  if (password.length < 12) throw new Error("Admin passwords must be at least 12 characters.");
  const iterations = configuredIterations(options?.iterations);
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const digest = await derive(password, salt, iterations);
  return [HASH_ALGORITHM, String(iterations), toBase64Url(salt), toBase64Url(digest)].join("$");
}

export async function verifyPassword(password: string, encodedHash: string): Promise<boolean> {
  try {
    const [algorithm, iterationText, saltText, digestText] = encodedHash.split("$");
    if (algorithm !== HASH_ALGORITHM || !iterationText || !saltText || !digestText) return false;
    const iterations = configuredIterations(Number(iterationText));
    const expected = fromBase64Url(digestText);
    const actual = await derive(password, fromBase64Url(saltText), iterations);
    return constantTimeEqual(actual, expected);
  } catch {
    return false;
  }
}
