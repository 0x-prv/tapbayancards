import { PNG } from "pngjs";
import jpeg from "jpeg-js";

export const PAYMENT_QR_MAX_BYTES = 2 * 1024 * 1024;
export const PAYMENT_QR_MAX_DIMENSION = 4096;
export const PAYMENT_QR_MAX_PIXELS = 4_000_000;

export type DecodedPaymentImage = { data: Uint8ClampedArray; width: number; height: number; mimeType: "image/png" | "image/jpeg" };

function dimensionsAreSafe(width: number, height: number, minDimension = 100): boolean {
  return Number.isSafeInteger(width) && Number.isSafeInteger(height) && width >= minDimension && height >= minDimension && width <= PAYMENT_QR_MAX_DIMENSION && height <= PAYMENT_QR_MAX_DIMENSION && width * height <= PAYMENT_QR_MAX_PIXELS;
}

function pngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 29 || ![137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value) || new TextDecoder().decode(bytes.subarray(12, 16)) !== "IHDR") return null;
  if (bytes[28] !== 0) throw new Error("This PNG uses a layout we cannot safely check. Export it as a standard PNG or choose another image.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function jpegDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) return null;
    const length = (bytes[offset] << 8) | bytes[offset + 1];
    if (length < 2 || offset + length > bytes.length) return null;
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      if (length < 7) return null;
      return { height: (bytes[offset + 3] << 8) | bytes[offset + 4], width: (bytes[offset + 5] << 8) | bytes[offset + 6] };
    }
    offset += length;
  }
  return null;
}

function jpegOrientation(bytes: Uint8Array): number {
  let offset = 2;
  while (offset + 4 < bytes.length && bytes[offset] === 0xff) {
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xda || marker === 0xd9) break;
    const length = (bytes[offset] << 8) | bytes[offset + 1];
    if (length < 2 || offset + length > bytes.length) break;
    const start = offset + 2;
    if (marker === 0xe1 && length >= 16 && String.fromCharCode(...bytes.subarray(start, start + 6)) === "Exif\0\0") {
      const tiff = start + 6; const little = bytes[tiff] === 0x49 && bytes[tiff + 1] === 0x49;
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      try {
        const read16 = (position: number) => view.getUint16(position, little);
        const read32 = (position: number) => view.getUint32(position, little);
        if (read16(tiff + 2) !== 42) return 1;
        const ifd = tiff + read32(tiff + 4);
        const count = Math.min(read16(ifd), 256);
        for (let index = 0; index < count; index++) {
          const entry = ifd + 2 + index * 12;
          if (entry + 12 > tiff + length - 8) break;
          if (read16(entry) === 0x0112 && read16(entry + 2) === 3 && read32(entry + 4) >= 1) {
            const value = read16(entry + 8); return value >= 1 && value <= 8 ? value : 1;
          }
        }
      } catch { return 1; }
    }
    offset += length;
  }
  return 1;
}

function applyOrientation(image: DecodedPaymentImage, orientation: number): DecodedPaymentImage {
  if (orientation === 1) return image;
  const swaps = orientation >= 5;
  const width = swaps ? image.height : image.width; const height = swaps ? image.width : image.height;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let sx = x; let sy = y;
    if (orientation === 2) sx = image.width - 1 - x;
    else if (orientation === 3) { sx = image.width - 1 - x; sy = image.height - 1 - y; }
    else if (orientation === 4) sy = image.height - 1 - y;
    else if (orientation === 5) { sx = y; sy = x; }
    else if (orientation === 6) { sx = y; sy = image.height - 1 - x; }
    else if (orientation === 7) { sx = image.width - 1 - y; sy = image.height - 1 - x; }
    else if (orientation === 8) { sx = image.width - 1 - y; sy = x; }
    const from = (sy * image.width + sx) * 4; const to = (y * width + x) * 4;
    data[to] = image.data[from]; data[to + 1] = image.data[from + 1]; data[to + 2] = image.data[from + 2]; data[to + 3] = image.data[from + 3];
  }
  image.data.fill(0);
  return { ...image, data, width, height };
}

export async function decodeImagePixels(bytes: Uint8Array, options: { minDimension?: number; maxBytes?: number } = {}): Promise<DecodedPaymentImage> {
  const maxBytes = options.maxBytes ?? PAYMENT_QR_MAX_BYTES;
  const minDimension = options.minDimension ?? 100;
  if (!bytes.byteLength || bytes.byteLength > maxBytes) throw new Error("Keep each image under 2 MB.");
  const pngSize = pngDimensions(bytes);
  const jpegSize = pngSize ? null : jpegDimensions(bytes);
  const dimensions = pngSize ?? jpegSize;
  if (!dimensions) throw new Error("This file is not a valid PNG or JPEG image.");
  if (!dimensionsAreSafe(dimensions.width, dimensions.height, minDimension)) throw new Error("Use an image no larger than 4096 pixels per side and 4 million pixels total.");
  try {
    let decoded: { data: Uint8Array | Uint8ClampedArray; width: number; height: number };
    let mimeType: "image/png" | "image/jpeg";
    if (pngSize) {
      decoded = await new Promise<{ data: Uint8Array; width: number; height: number }>((resolve, reject) => {
        new PNG({ checkCRC: true }).parse(Buffer.from(bytes), (error, image) => {
          if (error || !image) reject(error ?? new Error("PNG could not be decoded."));
          else resolve(image);
        });
      });
      mimeType = "image/png";
    } else {
      decoded = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true, tolerantDecoding: false, maxResolutionInMP: 4, maxMemoryUsageInMB: 36 });
      mimeType = "image/jpeg";
    }
    if (decoded.width !== dimensions.width || decoded.height !== dimensions.height || !dimensionsAreSafe(decoded.width, decoded.height, minDimension) || decoded.data.byteLength !== decoded.width * decoded.height * 4) throw new Error("Image dimensions do not match the image data.");
    const data = new Uint8ClampedArray(decoded.data.buffer, decoded.data.byteOffset, decoded.data.byteLength);
    return applyOrientation({ data, width: decoded.width, height: decoded.height, mimeType }, jpegSize ? jpegOrientation(bytes) : 1);
  } catch (error) {
    if (error instanceof Error && /dimensions do not match/.test(error.message)) throw error;
    throw new Error("This image is damaged or could not be decoded. Choose another PNG or JPEG image.");
  }
}

/**
 * Validate and decode an uploaded payment QR image for re-encoding. Security checks are the
 * file signature, the 2 MB size limit, the 4 MP / 4096 px dimension limits and a full pixel
 * decode. QR readability is deliberately NOT required: real GCash, Maya and bank screenshots
 * often fail automated QR detection, and a failed detection must never block an owner's upload.
 */
export function decodePaymentQrImage(bytes: Uint8Array): Promise<DecodedPaymentImage> {
  return decodeImagePixels(bytes, { minDimension: 100, maxBytes: PAYMENT_QR_MAX_BYTES });
}
