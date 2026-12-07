import type { ReceivePayments } from "@/types/profile";
import { parseMediaKey } from "@/lib/storage/r2";

export function isPaymentQrKeyOwnedBy(storageKey: string, cardId: string): boolean {
  const media = parseMediaKey(storageKey);
  return Boolean(media && media.cardId === cardId && media.kind === "payment-qr");
}

export function isPaymentQrPubliclyEnabled(receivePayments: ReceivePayments | undefined, storageKey: string): boolean {
  return Boolean(receivePayments?.enabled && receivePayments.methods.some((method) => method.storageKey === storageKey && method.enabled));
}
