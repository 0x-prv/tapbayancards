import { GALLERY_MAX_EDGE } from "@/types/gallery";
import { detectGallerySourceFormat, jpegImageDimensions, pngImageDimensions, resizedDimensions } from "@/lib/validation/gallery-upload";

const SOURCE_MAX_BYTES = 32 * 1024 * 1024;
const SOURCE_MAX_PIXELS = 16_000_000;
const OUTPUT_MAX_BYTES = 2 * 1024 * 1024;
const PROCESSING_DEADLINE_MS = 25_000;

function bounded<T>(promise: Promise<T>, remainingMs: number, onLate?: (value: T) => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let complete = false;
    const timer = window.setTimeout(() => { complete = true; reject(new Error("Your browser took too long to resize this photo. Close other apps or try exporting a smaller JPEG or PNG.")); }, Math.max(1, remainingMs));
    promise.then((value) => { if (complete) { onLate?.(value); return; } complete = true; window.clearTimeout(timer); resolve(value); }, (error: unknown) => { if (complete) return; complete = true; window.clearTimeout(timer); reject(error); });
  });
}

function jpegExifRotatesAxes(bytes: Uint8Array): boolean {
  let offset = 2;
  while (offset + 4 <= bytes.length && bytes[offset] === 0xff) {
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++]!;
    if (marker === 0xda || marker === 0xd9) break;
    const length = (bytes[offset]! << 8) | bytes[offset + 1]!;
    if (length < 2 || offset + length > bytes.length) break;
    const start = offset + 2;
    if (marker === 0xe1 && length >= 16 && String.fromCharCode(...bytes.subarray(start, start + 6)) === "Exif\0\0") {
      const tiff = start + 6; const little = bytes[tiff] === 0x49 && bytes[tiff + 1] === 0x49;
      try {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const read16 = (at: number) => view.getUint16(at, little);
        const read32 = (at: number) => view.getUint32(at, little);
        if (read16(tiff + 2) !== 42) return false;
        const ifd = tiff + read32(tiff + 4); const count = Math.min(read16(ifd), 256);
        for (let i = 0; i < count; i++) {
          const entry = ifd + 2 + i * 12;
          if (entry + 12 > start + length - 8) break;
          if (read16(entry) === 0x0112 && read16(entry + 2) === 3 && read32(entry + 4) >= 1) return read16(entry + 8) >= 5;
        }
      } catch { return false; }
    }
    offset += length;
  }
  return false;
}

export function galleryImageTargetSize(width: number, height: number) {
  return resizedDimensions(width, height, GALLERY_MAX_EDGE);
}

async function decodeBitmap(source: Blob, format: ReturnType<typeof detectGallerySourceFormat>, headerBytes?: Uint8Array): Promise<ImageBitmap> {
  const rawDimensions = format === "jpeg" ? jpegImageDimensions(headerBytes ?? new Uint8Array()) : format === "png" ? pngImageDimensions(headerBytes ?? new Uint8Array()) : null;
  if (rawDimensions) {
    const rotates = format === "jpeg" && jpegExifRotatesAxes(headerBytes ?? new Uint8Array());
    const naturalWidth = rotates ? rawDimensions.height : rawDimensions.width;
    const naturalHeight = rotates ? rawDimensions.width : rawDimensions.height;
    const target = galleryImageTargetSize(naturalWidth, naturalHeight);
    if (target.width !== naturalWidth || target.height !== naturalHeight) {
      try {
        const resized = await createImageBitmap(source, { imageOrientation: "from-image", resizeWidth: target.width, resizeHeight: target.height, resizeQuality: "high" });
        if (resized.width === target.width && resized.height === target.height) return resized;
        if ((resized.width === naturalWidth && resized.height === naturalHeight) || (resized.width === naturalHeight && resized.height === naturalWidth)) return resized;
        resized.close();
      } catch { /* Older Safari versions may ignore or reject resize options; use the single-bitmap fallback below. */ }
    }
  }
  return createImageBitmap(source, { imageOrientation: "from-image" });
}

export async function normalizeGalleryImage(file: File): Promise<File> {
  const deadline = Date.now() + PROCESSING_DEADLINE_MS;
  const withDeadline = <T>(promise: Promise<T>, onLate?: (value: T) => void) => bounded(promise, deadline - Date.now(), onLate);
  if (file.size <= 0 || file.size > SOURCE_MAX_BYTES) throw new Error("Choose an image smaller than 32 MB.");
  const input = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
  const format = detectGallerySourceFormat(input);
  if (!format) throw new Error("This image could not be processed. Please try another screenshot.");
  let source: Blob = file;
  let bitmap: ImageBitmap | null = null;
  try {
    try { bitmap = await withDeadline(decodeBitmap(source, format, input), (late) => late.close()); }
    catch (error) {
      if (error instanceof Error && error.message.includes("took too long")) throw error;
      if (format !== "heic") throw error;
      const heicDecoder = await withDeadline(import("heic2any"));
      const converted = await withDeadline(heicDecoder.default({ blob: file, toType: "image/jpeg", quality: 0.96 }));
      source = Array.isArray(converted) ? converted[0] : converted;
      const convertedHeader = new Uint8Array(await source.slice(0, 256 * 1024).arrayBuffer());
      bitmap = await withDeadline(decodeBitmap(source, "jpeg", convertedHeader), (late) => late.close());
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes("took too long")) throw error;
    if (format === "heic") throw new Error("This HEIC/HEIF photo could not be converted by this browser. In Photos, choose Share → Options → Most Compatible, or export it as JPEG, then try again.");
    if (format === "avif") throw new Error("AVIF photos are not supported here. Export or share the photo as JPEG or PNG, then try again.");
    const dimensions = format === "jpeg" ? jpegImageDimensions(input) : format === "png" ? pngImageDimensions(input) : null;
    if (dimensions && dimensions.width * dimensions.height > GALLERY_MAX_EDGE * GALLERY_MAX_EDGE) throw new Error("This browser could not resize the high-resolution photo safely. Update Safari or export the photo as a smaller JPEG or PNG, then try again.");
    throw new Error("This JPEG or PNG could not be decoded by this browser. Try exporting it as a new JPEG or PNG.");
  }
  if (!bitmap) throw new Error("This image could not be processed. Please try another screenshot.");
  source = new Blob();
  let canvas: HTMLCanvasElement | null = null;
  try {
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > SOURCE_MAX_PIXELS) throw new Error("This image is too large to process safely.");
    const { width, height } = galleryImageTargetSize(bitmap.width, bitmap.height);
    canvas = document.createElement("canvas"); canvas.dataset.galleryProcessing = "true"; canvas.width = width; canvas.height = height;
    const processingCanvas = canvas;
    const context = processingCanvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("This image could not be processed. Please try another screenshot.");
    context.imageSmoothingEnabled = true; context.imageSmoothingQuality = "high"; context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close(); bitmap = null;
    for (const quality of [0.94, 0.90, 0.86, 0.82, 0.78]) {
      const blob = await withDeadline(new Promise<Blob>((resolve, reject) => processingCanvas.toBlob((result) => result ? resolve(result) : reject(new Error("Your browser could not finish encoding this photo. Close other apps or export it as a JPEG, then try again.")), "image/jpeg", quality)));
      if (blob.size <= OUTPUT_MAX_BYTES) return new File([blob], `${crypto.randomUUID()}.jpg`, { type: "image/jpeg", lastModified: Date.now() });
    }
    throw new Error("This image is too large after processing. Choose another image.");
  } finally {
    bitmap?.close();
    if (canvas) { canvas.width = 0; canvas.height = 0; canvas.remove(); }
  }
}
