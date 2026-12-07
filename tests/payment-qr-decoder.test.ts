import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { decodePaymentQrImage, PAYMENT_QR_MAX_BYTES, PAYMENT_QR_MAX_PIXELS } from "../src/lib/validation/payment-qr-image.ts";

const png = new Uint8Array(readFileSync(new URL("./fixtures/payment-qr.png", import.meta.url)));
const jpeg = new Uint8Array(readFileSync(new URL("./fixtures/payment-qr.jpg", import.meta.url)));
const ordinary = new Uint8Array(readFileSync(new URL("./fixtures/ordinary.png", import.meta.url)));

test("decodes an actual PNG payment QR with jsQR", async () => {
  const image = await decodePaymentQrImage(png);
  assert.equal(image.mimeType, "image/png");
  assert.ok(image.width > 100 && image.height > 100);
  image.data.fill(0);
});

test("decodes an actual JPEG payment QR with jsQR", async () => {
  const image = await decodePaymentQrImage(jpeg);
  assert.equal(image.mimeType, "image/jpeg");
  assert.ok(image.width > 100 && image.height > 100);
  image.data.fill(0);
});

test("rejects a valid image with no readable QR", async () => {
  await assert.rejects(decodePaymentQrImage(ordinary), /No readable QR code/);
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

test("decoder code uses bounded pure-JavaScript PNG/JPEG and local QR decoders", () => {
  const source = readFileSync(new URL("../src/lib/validation/payment-qr-image.ts", import.meta.url), "utf8");
  assert.match(source, /from "pngjs"/);
  assert.match(source, /from "jpeg-js"/);
  assert.match(source, /from "jsqr"/);
  assert.match(source, /PAYMENT_QR_MAX_PIXELS = 4_000_000/);
  assert.doesNotMatch(source, /sharp|fetch\(/);
});
