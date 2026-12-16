import { z } from "zod";
import {
  CHRISTMAS_ACCOUNT_LABELS,
  CHRISTMAS_ACCOUNT_TYPES,
  CHRISTMAS_LIMITS,
  CHRISTMAS_PHOTO_URL_PATTERN,
  createDefaultChristmasMode,
  DEFAULT_CHRISTMAS_GREETING,
  formatChristmasAccountNumber,
  getChristmasAccountNumberError,
  normalizeChristmasAccountNumber,
  type ChristmasMode,
  type PublicChristmasMode,
} from "../../types/christmas.ts";

const singleLine = (max: number) => z.string().trim().max(max).refine((value) => !/[\r\n\u0000-\u001f\u007f]/.test(value), "Keep this on one line.");

const christmasAccountSchema = z.object({
  id: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/),
  type: z.enum(CHRISTMAS_ACCOUNT_TYPES),
  accountName: singleLine(CHRISTMAS_LIMITS.accountName).default(""),
  accountNumber: z.string().trim().max(CHRISTMAS_LIMITS.accountNumberInput),
  bankName: singleLine(CHRISTMAS_LIMITS.bankName).default(""),
}).strict().superRefine((account, context) => {
  const numberError = getChristmasAccountNumberError(account.type, account.accountNumber);
  if (numberError) context.addIssue({ code: "custom", path: ["accountNumber"], message: numberError });
  if (account.type === "bank" && !account.bankName) context.addIssue({ code: "custom", path: ["bankName"], message: "Add the bank name." });
}).transform((account) => ({
  ...account,
  // Saved in the canonical, copy-ready form so visitors paste exactly the digits.
  accountNumber: normalizeChristmasAccountNumber(account.type, account.accountNumber) ?? account.accountNumber,
  bankName: account.type === "bank" ? account.bankName : "",
}));

export const christmasModeSchema = z.object({
  enabled: z.boolean(),
  greeting: singleLine(CHRISTMAS_LIMITS.greeting).default(""),
  displayName: singleLine(CHRISTMAS_LIMITS.displayName).default(""),
  message: z.string().transform((value) => value.replace(/\r\n?/g, "\n").trim()).pipe(z.string().max(CHRISTMAS_LIMITS.message).refine((value) => !/[\u0000-\u0009\u000b-\u001f\u007f]/.test(value), "Remove special characters from the message.")).default(""),
  showQr: z.boolean().default(true),
  accounts: z.array(christmasAccountSchema).max(CHRISTMAS_LIMITS.accounts).default([]),
  photoUrl: z.string().trim().max(240).regex(CHRISTMAS_PHOTO_URL_PATTERN, "Upload the photo again.").nullable().default(null),
}).strict().superRefine((value, context) => {
  const ids = value.accounts.map((account) => account.id);
  if (new Set(ids).size !== ids.length) context.addIssue({ code: "custom", path: ["accounts"], message: "Each gift account needs its own ID." });
});

export type ChristmasModeInput = z.infer<typeof christmasModeSchema>;

/** Reads the stored JSON column; anything missing or unreadable is the default (off). */
export function readStoredChristmasMode(value: string | null | undefined): ChristmasMode {
  if (!value) return createDefaultChristmasMode();
  try {
    const parsed = christmasModeSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : createDefaultChristmasMode();
  } catch {
    return createDefaultChristmasMode();
  }
}

export function serializeChristmasMode(value: ChristmasModeInput): string {
  return JSON.stringify({ enabled: value.enabled, greeting: value.greeting, displayName: value.displayName, message: value.message, showQr: value.showQr, accounts: value.accounts.map(({ id, type, accountName, accountNumber, bankName }) => ({ id, type, accountName, accountNumber, bankName })), photoUrl: value.photoUrl ?? null });
}

const QR_LABELS: Record<string, string> = { gcash: "GCash", maya: "Maya", "bank-transfer": "Bank Transfer", "qr-ph": "QR Ph" };

type PaymentMethodLike = { method: string; imageUrl: string; enabled: boolean; storageKey?: string; bankName?: string };

/**
 * The welcome page as visitors see it, or undefined when Christmas mode is off.
 * QR codes come from the owner's payment QR list: only the ones switched on, and
 * only when the owner chose to show them. Storage keys never leave the server.
 */
export function toPublicChristmasMode(christmas: ChristmasMode | null | undefined, fallbackName: string, paymentMethods: PaymentMethodLike[] = []): PublicChristmasMode | undefined {
  if (!christmas?.enabled) return undefined;
  const accounts = christmas.accounts.flatMap((account) => {
    const normalized = normalizeChristmasAccountNumber(account.type, account.accountNumber);
    if (!normalized) return [];
    const label = account.type === "bank" ? account.bankName || CHRISTMAS_ACCOUNT_LABELS.bank : CHRISTMAS_ACCOUNT_LABELS[account.type];
    return [{ id: account.id, type: account.type, label, accountName: account.accountName, copyValue: normalized, displayNumber: formatChristmasAccountNumber(account.type, normalized) }];
  });
  const qrCodes = christmas.showQr ? paymentMethods.filter((method) => method.enabled && method.imageUrl).map((method) => ({ method: method.method, label: method.method === "bank-transfer" && method.bankName ? method.bankName : QR_LABELS[method.method] ?? "Payment QR", imageUrl: method.imageUrl })) : [];
  return {
    greeting: christmas.greeting || DEFAULT_CHRISTMAS_GREETING,
    displayName: christmas.displayName || fallbackName,
    message: christmas.message,
    accounts,
    qrCodes,
    photoUrl: christmas.photoUrl ?? null,
  };
}
