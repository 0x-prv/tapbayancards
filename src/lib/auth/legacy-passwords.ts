import { pbkdf2Sync, timingSafeEqual } from "node:crypto";

const HASH_ALGORITHM = "pbkdf2-sha256";
const WORKERS_PBKDF2_ITERATIONS = 100_000;
const MAX_PBKDF2_ITERATIONS = 600_000;

function fromBase64Url(value: string): Buffer {
  return Buffer.from(value, "base64url");
}

/**
 * Verifies hashes that the Worker intentionally refuses to compute in a
 * request. This module is for the operator-run migration script only; do not
 * import it from application routes.
 */
export function verifyLegacyPassword(password: string, encodedHash: string): boolean {
  try {
    const [algorithm, iterationText, saltText, digestText] = encodedHash.split("$");
    if (algorithm !== HASH_ALGORITHM || !iterationText || !saltText || !digestText) return false;
    const iterations = Number(iterationText);
    if (!Number.isInteger(iterations) || iterations <= WORKERS_PBKDF2_ITERATIONS || iterations > MAX_PBKDF2_ITERATIONS) return false;

    const salt = fromBase64Url(saltText);
    const expected = fromBase64Url(digestText);
    if (salt.length === 0 || expected.length === 0) return false;
    const actual = pbkdf2Sync(password, salt, iterations, expected.length, "sha256");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
