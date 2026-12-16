import type { ReceivePayments } from "@/types/profile";
import type { ChristmasMode } from "@/types/christmas";
import { parseMediaKey } from "@/lib/storage/r2";

export function isPaymentQrKeyOwnedBy(storageKey: string, cardId: string): boolean {
  const media = parseMediaKey(storageKey);
  return Boolean(media && media.cardId === cardId && media.kind === "payment-qr");
}

export function isPaymentQrPubliclyEnabled(receivePayments: ReceivePayments | undefined, storageKey: string): boolean {
  return Boolean(receivePayments?.enabled && receivePayments.methods.some((method) => method.storageKey === storageKey && method.enabled));
}

/**
 * The Christmas welcome page can show the owner's payment QR codes even when
 * "Accept payments" is off: only while Christmas mode is on, the owner chose to
 * show QR codes, and that QR is switched on.
 */
export function isPaymentQrShownForChristmas(christmas: ChristmasMode | undefined, receivePayments: ReceivePayments | undefined, storageKey: string): boolean {
  return Boolean(christmas?.enabled && christmas.showQr && receivePayments?.methods.some((method) => method.storageKey === storageKey && method.enabled));
}
