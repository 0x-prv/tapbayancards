/**
 * Christmas mode: an owner-controlled welcome page that greets visitors (the
 * owner's ninong and ninang) before the normal profile, with a note and the
 * accounts where gifts can be sent. Pure helpers only, shared by the editor,
 * the server schema and the public page.
 */

export const CHRISTMAS_ACCOUNT_TYPES = ["gcash", "maya", "bank"] as const;
export type ChristmasAccountType = (typeof CHRISTMAS_ACCOUNT_TYPES)[number];

export const CHRISTMAS_LIMITS = {
  greeting: 80,
  displayName: 80,
  message: 600,
  accountName: 80,
  bankName: 60,
  accountNumberInput: 40,
  accounts: 4,
} as const;

export const CHRISTMAS_ACCOUNT_LABELS: Record<ChristmasAccountType, string> = {
  gcash: "GCash",
  maya: "Maya",
  bank: "Bank",
};

export const DEFAULT_CHRISTMAS_GREETING = "Merry Christmas, Ninong at Ninang!";

export interface ChristmasAccount {
  id: string;
  type: ChristmasAccountType;
  accountName: string;
  accountNumber: string;
  bankName: string;
}

export interface ChristmasMode {
  enabled: boolean;
  greeting: string;
  displayName: string;
  message: string;
  /** Show the owner's payment QR codes (the ones turned on) on the welcome page. */
  showQr: boolean;
  accounts: ChristmasAccount[];
  /** Optional photo of the owner with their ninong or ninang (a media URL this card owns). */
  photoUrl: string | null;
}

/** What the public page receives: only what visitors should see. */
export interface PublicChristmasAccount {
  id: string;
  type: ChristmasAccountType;
  label: string;
  accountName: string;
  /** Digits only, ready to paste into a wallet or banking app. */
  copyValue: string;
  /** Grouped for reading. */
  displayNumber: string;
}

export interface PublicChristmasQr {
  method: string;
  label: string;
  imageUrl: string;
}

export interface PublicChristmasMode {
  greeting: string;
  displayName: string;
  message: string;
  accounts: PublicChristmasAccount[];
  qrCodes: PublicChristmasQr[];
  photoUrl: string | null;
}

export function createDefaultChristmasMode(): ChristmasMode {
  return { enabled: false, greeting: "", displayName: "", message: "", showQr: true, accounts: [], photoUrl: null };
}

export function cloneChristmasMode(value: ChristmasMode | null | undefined): ChristmasMode {
  const source = value ?? createDefaultChristmasMode();
  return { ...source, accounts: source.accounts.map((account) => ({ ...account })) };
}

/** A saved Christmas photo URL: /api/media/profiles/<card>/christmas/<file>.jpg|png */
export const CHRISTMAS_PHOTO_URL_PATTERN = /^\/api\/media\/profiles\/[A-Za-z0-9_-]{1,80}\/christmas\/[A-Za-z0-9_-]{1,80}\.(?:jpg|png)$/;

/**
 * Splits a greeting into a big first line and a smaller second line at the
 * first comma, so "Merry Christmas, Ninong at Ninang!" reads as two short
 * lines on a phone instead of one wrapped block.
 */
export function splitChristmasGreeting(greeting: string): { lead: string; rest: string } {
  const text = greeting.trim();
  const index = text.indexOf(",");
  if (index <= 0 || index >= text.length - 1) return { lead: text, rest: "" };
  const lead = text.slice(0, index + 1).trim();
  const rest = text.slice(index + 1).trim();
  return rest ? { lead, rest } : { lead: text, rest: "" };
}

const SEPARATORS = /[\s().-]/g;

/**
 * Returns the number in its canonical, copy-ready form, or null when it is not
 * a valid number for the account type. GCash and Maya use a Philippine mobile
 * number (stored as 09XXXXXXXXX); a bank account is 6 to 20 digits.
 */
export function normalizeChristmasAccountNumber(type: ChristmasAccountType, value: string): string | null {
  const compact = value.trim().replace(SEPARATORS, "");
  if (!compact) return null;
  if (type === "bank") return /^\d{6,20}$/.test(compact) ? compact : null;
  const match = /^(?:\+?63|0)?(9\d{9})$/.exec(compact);
  return match ? `0${match[1]}` : null;
}

export function formatChristmasAccountNumber(type: ChristmasAccountType, normalized: string): string {
  if (type !== "bank" && /^09\d{9}$/.test(normalized)) return `${normalized.slice(0, 4)} ${normalized.slice(4, 7)} ${normalized.slice(7)}`;
  return normalized.replace(/(\d{4})(?=\d)/g, "$1 ");
}

export function getChristmasAccountNumberError(type: ChristmasAccountType, value: string): string | undefined {
  if (!value.trim()) return "Add the account number.";
  if (normalizeChristmasAccountNumber(type, value)) return undefined;
  return type === "bank" ? "Use 6 to 20 digits for the bank account number." : `Use the ${CHRISTMAS_ACCOUNT_LABELS[type]} mobile number, like 0917 123 4567.`;
}

export function createChristmasAccountId(): string {
  const random = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID().replace(/-/g, "").slice(0, 12) : Math.random().toString(36).slice(2, 14);
  return `gift-${random}`;
}
