import { PNG } from "pngjs";
import jpegEncoder from "jpeg-js";
import { PAYMENT_QR_MAX_BYTES, type DecodedPaymentImage } from "./payment-qr-image.ts";

export type NormalizedPaymentQr = { bytes: Uint8Array; mimeType: "image/png" | "image/jpeg" };

/** Re-encode decoded pixels to strip source metadata and store a web-safe QR image. */
export function encodePaymentQrForStorage(image: DecodedPaymentImage): NormalizedPaymentQr {
  const pixels = new PNG({ width: image.width, height: image.height });
  pixels.data.set(image.data);
  let bytes: Uint8Array = PNG.sync.write(pixels);
  let mimeType: NormalizedPaymentQr["mimeType"] = "image/png";
  if (bytes.byteLength > PAYMENT_QR_MAX_BYTES) {
    const jpegBytes = jpegEncoder.encode({ data: image.data, width: image.width, height: image.height }, 94).data;
    if (jpegBytes.byteLength < bytes.byteLength) {
      bytes = jpegBytes;
      mimeType = "image/jpeg";
    }
  }
  if (!bytes.byteLength || bytes.byteLength > PAYMENT_QR_MAX_BYTES) throw new Error("This screenshot is too large after processing. Choose a smaller screenshot.");
  if (image.width * image.height > 4_000_000 || image.width > 4096 || image.height > 4096) throw new Error("This screenshot is too large after processing. Choose a smaller screenshot.");
  return { bytes, mimeType };
}
