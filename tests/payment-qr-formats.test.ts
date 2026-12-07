import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createRequire } from "node:module";
import jsQR from "jsqr";
import { detectPaymentImageFormat, normalizePaymentQr } from "../src/lib/payment-qr-client.ts";
import { decodePaymentQrImage } from "../src/lib/validation/payment-qr-image.ts";

const formats = ["png", "jpg", "webp", "heic", "heif", "avif", "bmp", "gif"] as const;

test("detects actual raster formats from content despite wrong MIME and missing or uppercase extensions", async () => {
  for (const format of formats) {
    const bytes = readFileSync(new URL(`./fixtures/payment-qr.${format}`, import.meta.url));
    const name = format === "png" ? "UPPER.PNG" : format === "jpg" ? "screenshot" : `gallery-image.${format.toUpperCase()}`;
    const file = new File([bytes], name, { type: "application/octet-stream" });
    assert.equal(await detectPaymentImageFormat(file), format === "jpg" ? "jpeg" : format === "heic" || format === "heif" ? "heif" : format);
  }
});

test("rejects corrupt and unsupported content before conversion", async () => {
  const file = new File([new Uint8Array([0, 1, 2, 3, 4, 5])], "payment.PNG", { type: "image/png" });
  assert.equal(await detectPaymentImageFormat(file), "unknown");
  await assert.rejects(normalizePaymentQr(file), /could not be processed/);
});

test("generated WebP, AVIF, BMP, and first-frame GIF fixtures contain a readable QR", async () => {
  const sharp = createRequire(import.meta.url)("sharp") as (input: Buffer) => { raw(): { toBuffer(options: { resolveWithObject: true }): Promise<{ data: Buffer; info: { width: number; height: number; channels: number } }> } };
  for (const format of ["webp", "avif", "bmp", "gif"] as const) {
    const bytes = readFileSync(new URL(`./fixtures/payment-qr.${format}`, import.meta.url));
    let width: number;
    let height: number;
    let rgba: Uint8ClampedArray;
    if (format === "bmp") {
      const offset = bytes.readUInt32LE(10);
      width = bytes.readInt32LE(18);
      height = Math.abs(bytes.readInt32LE(22));
      const stride = Math.ceil(width * 3 / 4) * 4;
      rgba = new Uint8ClampedArray(width * height * 4);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const row = bytes.readInt32LE(22) > 0 ? height - 1 - y : y;
        const source = offset + row * stride + x * 3;
        const target = (y * width + x) * 4;
        rgba[target] = bytes[source + 2]!; rgba[target + 1] = bytes[source + 1]!; rgba[target + 2] = bytes[source]!; rgba[target + 3] = 255;
      }
    } else {
      const decoded = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
      width = decoded.info.width;
      height = decoded.info.height;
      rgba = new Uint8ClampedArray(width * height * 4);
      for (let pixel = 0; pixel < width * height; pixel++) {
        const source = pixel * decoded.info.channels;
        const target = pixel * 4;
        rgba[target] = decoded.data[source]!;
        rgba[target + 1] = decoded.data[source + Math.min(1, decoded.info.channels - 1)]!;
        rgba[target + 2] = decoded.data[source + Math.min(2, decoded.info.channels - 1)]!;
        rgba[target + 3] = 255;
      }
    }
    assert.ok(jsQR(rgba, width, height, { inversionAttempts: "dontInvert" }), `${format} fixture should contain the QR`);
  }
});

test("high-resolution source QR remains readable and server rejects it until client normalization", async () => {
  const bytes = readFileSync(new URL("./fixtures/payment-qr-highres.png", import.meta.url));
  const sharp = createRequire(import.meta.url)("sharp") as (input: Buffer) => { raw(): { toBuffer(options: { resolveWithObject: true }): Promise<{ data: Buffer; info: { width: number; height: number; channels: number } }> } };
  const decoded = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
  const rgba = new Uint8ClampedArray(decoded.info.width * decoded.info.height * 4);
  for (let pixel = 0; pixel < decoded.info.width * decoded.info.height; pixel++) {
    const source = pixel * decoded.info.channels;
    const target = pixel * 4;
    rgba[target] = decoded.data[source]!; rgba[target + 1] = decoded.data[source + Math.min(1, decoded.info.channels - 1)]!; rgba[target + 2] = decoded.data[source + Math.min(2, decoded.info.channels - 1)]!; rgba[target + 3] = 255;
  }
  assert.ok(jsQR(rgba, decoded.info.width, decoded.info.height, { inversionAttempts: "dontInvert" }));
  await assert.rejects(decodePaymentQrImage(bytes), /dimensions|pixels/);
});

test("source keeps HEIC fallback lazy and bounds output to server limits", async () => {
  const source = readFileSync(new URL("../src/lib/payment-qr-client.ts", import.meta.url), "utf8");
  assert.match(source, /await import\("heic2any"\)/);
  assert.match(source, /SOURCE_MAX_BYTES = 32 \* 1024 \* 1024/);
  assert.match(source, /SOURCE_MAX_PIXELS = 24_000_000/);
  assert.match(source, /TARGET_MAX_PIXELS = 4_000_000/);
  assert.match(source, /OUTPUT_MAX_BYTES = 2 \* 1024 \* 1024/);
  assert.match(source, /resizePass < 3/);
});
