import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import jpegJs from "jpeg-js";
import { PNG } from "pngjs";
import { decodePaymentQrImage, PAYMENT_QR_MAX_BYTES, PAYMENT_QR_MAX_PIXELS } from "../src/lib/validation/payment-qr-image.ts";

const png = new Uint8Array(readFileSync(new URL("./fixtures/payment-qr.png", import.meta.url)));
const jpeg = new Uint8Array(readFileSync(new URL("./fixtures/payment-qr.jpg", import.meta.url)));
const ordinary = new Uint8Array(readFileSync(new URL("./fixtures/ordinary.png", import.meta.url)));

test("accepts an actual PNG payment QR", async () => {
  const image = await decodePaymentQrImage(png);
  assert.equal(image.mimeType, "image/png");
  assert.ok(image.width > 100 && image.height > 100);
  image.data.fill(0);
});

test("accepts an actual JPEG payment QR", async () => {
  const image = await decodePaymentQrImage(jpeg);
  assert.equal(image.mimeType, "image/jpeg");
  assert.ok(image.width > 100 && image.height > 100);
  image.data.fill(0);
});

// Phone-sized "screenshot" with no machine-readable QR (simulates a GCash/Maya/bank screenshot that QR detection fails on).
function screenshotPixels(width: number, height: number) {
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const offset = (y * width + x) * 4;
    data[offset] = (x * 7) & 255; data[offset + 1] = (y * 3) & 255; data[offset + 2] = 200; data[offset + 3] = 255;
  }
  return { data, width, height };
}

test("accepts a valid PNG even when it contains no decodable QR code", async () => {
  const image = await decodePaymentQrImage(ordinary);
  assert.equal(image.mimeType, "image/png");
  image.data.fill(0);
  const pixels = screenshotPixels(390, 844);
  const png = new PNG({ width: pixels.width, height: pixels.height }); png.data.set(pixels.data);
  const screenshot = await decodePaymentQrImage(new Uint8Array(PNG.sync.write(png)));
  assert.equal(screenshot.mimeType, "image/png");
  assert.equal(screenshot.width, 390);
  assert.equal(screenshot.height, 844);
});

test("accepts a valid JPEG even when it contains no decodable QR code", async () => {
  const bytes = new Uint8Array(jpegJs.encode(screenshotPixels(360, 800), 90).data);
  const image = await decodePaymentQrImage(bytes);
  assert.equal(image.mimeType, "image/jpeg");
  assert.equal(image.width, 360);
  assert.equal(image.height, 800);
});

test("still rejects files whose signature is not PNG or JPEG", async () => {
  await assert.rejects(decodePaymentQrImage(new TextEncoder().encode("GIF89a not really an image")), /not a valid PNG or JPEG/);
  await assert.rejects(decodePaymentQrImage(new Uint8Array(readFileSync(new URL("./fixtures/payment-qr.webp", import.meta.url)))), /not a valid PNG or JPEG/);
});

test("rejects corrupt data and data over the compressed upload limit", async () => {
  await assert.rejects(decodePaymentQrImage(png.subarray(0, 40)), /damaged|not a valid PNG or JPEG/);
  await assert.rejects(decodePaymentQrImage(new Uint8Array(PAYMENT_QR_MAX_BYTES + 1)), /under 2 MB/);
});

test("rejects unsafe decoded dimensions before allocating RGBA pixels", async () => {
  const oversized = png.slice();
  new DataView(oversized.buffer).setUint32(16, 4097);
  await assert.rejects(decodePaymentQrImage(oversized), /dimensions|pixels/);
  const tooManyPixels = png.slice();
  new DataView(tooManyPixels.buffer).setUint32(16, 2048);
  new DataView(tooManyPixels.buffer).setUint32(20, 2048);
  assert.ok(2048 * 2048 > PAYMENT_QR_MAX_PIXELS);
  await assert.rejects(decodePaymentQrImage(tooManyPixels), /dimensions|pixels/);
});

test("decoder code uses bounded pure-JavaScript PNG/JPEG decoders and does not require QR decoding", () => {
  const source = readFileSync(new URL("../src/lib/validation/payment-qr-image.ts", import.meta.url), "utf8");
  assert.match(source, /from "pngjs"/);
  assert.match(source, /from "jpeg-js"/);
  assert.doesNotMatch(source, /jsqr|jsQR|No readable QR/);
  assert.match(source, /PAYMENT_QR_MAX_PIXELS = 4_000_000/);
  assert.doesNotMatch(source, /sharp|fetch\(/);
});
