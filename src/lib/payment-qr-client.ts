"use client";

import type heic2anyType from "heic2any";

const SOURCE_MAX_BYTES = 32 * 1024 * 1024;
const SOURCE_MAX_PIXELS = 24_000_000;
const TARGET_MAX_PIXELS = 4_000_000;
const TARGET_MAX_DIMENSION = 4096;
const OUTPUT_MAX_BYTES = 2 * 1024 * 1024;

type ImageFormat = "jpeg" | "png" | "webp" | "heif" | "avif" | "bmp" | "gif" | "unknown";
type DecodedSource = CanvasImageSource & { width: number; height: number; close?: () => void };

export async function detectPaymentImageFormat(file: File): Promise<ImageFormat> {
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)) return "png";
  if (String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "webp";
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return "bmp";
  if (String.fromCharCode(...bytes.slice(0, 3)) === "GIF") return "gif";
  if (String.fromCharCode(...bytes.slice(4, 8)) === "ftyp") {
    const brand = String.fromCharCode(...bytes.slice(8, 12));
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(brand)) return "heif";
    if (["avif", "avis"].includes(brand)) return "avif";
  }
  return "unknown";
}

async function loadNativeImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function decodeBitmap(file: File, format: ImageFormat): Promise<DecodedSource> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    if (format !== "heif") {
      try { return await loadNativeImage(file); }
      catch { throw new Error("This image could not be processed. Please try another screenshot."); }
    }
    try {
      // HEIC decoding is isolated to this lazy-loaded fallback; it never enters the public profile bundle.
      const decoderModule = await import("heic2any");
      const convert = (decoderModule.default ?? decoderModule) as typeof heic2anyType;
      const converted = await convert({ blob: file, toType: "image/png", quality: 1 });
      const blob = Array.isArray(converted) ? converted[0] : converted;
      if (!blob) throw new Error("No image frame was decoded.");
      try { return await createImageBitmap(blob, { imageOrientation: "from-image" }); }
      catch { return await loadNativeImage(blob); }
    } catch {
      throw new Error("This HEIC or HEIF image could not be processed. Please try another screenshot.");
    }
  }
}

export async function normalizePaymentQr(file: File): Promise<File> {
  if (!file.size || file.size > SOURCE_MAX_BYTES) throw new Error("This image is too large to process. Choose another screenshot.");
  const format = await detectPaymentImageFormat(file);
  if (format === "unknown") throw new Error("This image could not be processed. Please try another screenshot.");
  const bitmap = await decodeBitmap(file, format);
  try {
    const pixels = bitmap.width * bitmap.height;
    if (bitmap.width < 100 || bitmap.height < 100 || pixels > SOURCE_MAX_PIXELS) throw new Error("This image is too large to process. Choose another screenshot.");
    const scale = Math.min(1, Math.sqrt(TARGET_MAX_PIXELS / pixels), TARGET_MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(100, Math.floor(bitmap.width * scale));
    const height = Math.max(100, Math.floor(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { alpha: false, willReadFrequently: false });
    if (!context) throw new Error("This image could not be processed. Please try another screenshot.");
    context.imageSmoothingEnabled = scale < 1;
    context.imageSmoothingQuality = "high";
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);

    // Bounded quality/size attempts. PNG is preferred for QR edges; JPEG fallback uses high quality.
    const attempts: Array<{ type: "image/png" | "image/jpeg"; quality?: number }> = [
      { type: "image/png" }, { type: "image/jpeg", quality: 0.96 }, { type: "image/jpeg", quality: 0.92 },
    ];
    for (let resizePass = 0; resizePass < 3; resizePass++) {
      for (const attempt of attempts) {
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error("This image could not be processed. Please try another screenshot.")), attempt.type, attempt.quality));
        if (blob.size <= OUTPUT_MAX_BYTES) {
          const extension = attempt.type === "image/png" ? "png" : "jpg";
          return new File([blob], `payment-qr.${extension}`, { type: attempt.type, lastModified: Date.now() });
        }
      }
      if (resizePass < 2) {
        const nextWidth = Math.max(100, Math.floor(canvas.width * 0.82));
        const nextHeight = Math.max(100, Math.floor(canvas.height * 0.82));
        if (nextWidth === canvas.width || nextHeight === canvas.height) break;
        const reduced = document.createElement("canvas");
        reduced.width = nextWidth;
        reduced.height = nextHeight;
        const reducedContext = reduced.getContext("2d", { alpha: false });
        if (!reducedContext) break;
        reducedContext.imageSmoothingEnabled = true;
        reducedContext.imageSmoothingQuality = "high";
        reducedContext.drawImage(canvas, 0, 0, nextWidth, nextHeight);
        canvas.width = nextWidth;
        canvas.height = nextHeight;
        context.fillStyle = "#fff";
        context.fillRect(0, 0, nextWidth, nextHeight);
        context.drawImage(reduced, 0, 0);
      }
    }
    throw new Error("This screenshot could not be reduced safely. Choose a clearer or more tightly cropped screenshot.");
  } finally {
    bitmap.close?.();
  }
}
