import jpeg from "jpeg-js";
import type { DecodedPaymentImage } from "./payment-qr-image.ts";
import { GALLERY_MAX_EDGE, GALLERY_MAX_OUTPUT_BYTES } from "@/types/gallery";

/** Bounded Worker-safe JPEG normalization. It stores pixels only; source metadata is discarded. */
export function encodeGalleryImage(image: DecodedPaymentImage): { bytes: Uint8Array; width: number; height: number; mimeType: "image/jpeg" } {
  if (!Number.isSafeInteger(image.width * image.height) || image.width < 1 || image.height < 1 || image.width * image.height > 4_000_000 || image.data.byteLength !== image.width * image.height * 4) throw new Error("This image is too large to process safely.");
  const scale = Math.min(1, GALLERY_MAX_EDGE / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const fy = Math.max(0, Math.min(image.height - 1, (y + 0.5) / scale - 0.5));
    const y0 = Math.floor(fy); const y1 = Math.min(image.height - 1, y0 + 1); const wy = fy - y0;
    for (let x = 0; x < width; x++) {
      const fx = Math.max(0, Math.min(image.width - 1, (x + 0.5) / scale - 0.5));
      const x0 = Math.floor(fx); const x1 = Math.min(image.width - 1, x0 + 1); const wx = fx - x0;
      const source00 = (y0 * image.width + x0) * 4; const source10 = (y0 * image.width + x1) * 4;
      const source01 = (y1 * image.width + x0) * 4; const source11 = (y1 * image.width + x1) * 4;
      const target = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const top = image.data[source00 + channel] * (1 - wx) + image.data[source10 + channel] * wx;
        const bottom = image.data[source01 + channel] * (1 - wx) + image.data[source11 + channel] * wx;
        pixels[target + channel] = Math.round(top * (1 - wy) + bottom * wy);
      }
      pixels[target + 3] = 255;
    }
  }
  for (const quality of [88, 82, 76, 70, 64]) {
    const bytes = jpeg.encode({ data: pixels, width, height }, quality).data;
    if (bytes.byteLength <= GALLERY_MAX_OUTPUT_BYTES) return { bytes, width, height, mimeType: "image/jpeg" };
  }
  throw new Error("This image is too large after processing. Choose another image.");
}
