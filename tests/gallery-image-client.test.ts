import assert from "node:assert/strict";
import test from "node:test";
import { detectGallerySourceFormat } from "../src/lib/validation/gallery-upload.ts";
import { galleryImageTargetSize, normalizeGalleryImage } from "../src/lib/gallery-image-client.ts";

function ftyp(major: string, compatible: string[] = []): Uint8Array {
  const bytes = new Uint8Array(16 + compatible.length * 4);
  bytes.set([0, 0, 0, bytes.length, 0x66, 0x74, 0x79, 0x70]);
  bytes.set(new TextEncoder().encode(major), 8);
  compatible.forEach((brand, index) => bytes.set(new TextEncoder().encode(brand), 16 + index * 4));
  return bytes;
}

function jpegHeader(width: number, height: number): Uint8Array {
  return new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0]);
}

function pngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(29);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
}

test("HEIC and HEIF major and compatible brands are recognized without misclassifying JPEG or PNG", () => {
  for (const brand of ["heic", "heix", "hevc", "hevx", "heim", "heis", "heif", "hevm", "hevs", "mif1", "msf1"]) {
    assert.equal(detectGallerySourceFormat(ftyp(brand)), "heic", `major brand ${brand}`);
    assert.equal(detectGallerySourceFormat(ftyp("mif1", [brand])), "heic", `compatible brand ${brand}`);
  }
  assert.equal(detectGallerySourceFormat(ftyp("avif")), "avif");
  assert.equal(detectGallerySourceFormat(new Uint8Array([0xff, 0xd8, 0xff, 0]),), "jpeg");
  assert.equal(detectGallerySourceFormat(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])), "png");
});

test("large JPEG processing requests a resized bitmap and releases bitmap and canvas resources", async () => {
  assert.deepEqual(galleryImageTargetSize(4000, 4000), { width: 1600, height: 1600 });
  assert.deepEqual(galleryImageTargetSize(8000, 4000), { width: 1600, height: 800 });
  const globals = globalThis as unknown as Record<string, unknown>;
  const previous = { window: globals.window, document: globals.document, createImageBitmap: globals.createImageBitmap };
  let resizeOptions: ImageBitmapOptions | undefined;
  let bitmapClosed = 0;
  let canvas: { width: number; height: number; remove: () => void } | undefined;
  globals.window = { setTimeout, clearTimeout };
  globals.createImageBitmap = async (_source: ImageBitmapSource, options?: ImageBitmapOptions) => {
    resizeOptions = options;
    return { width: options?.resizeWidth ?? 4000, height: options?.resizeHeight ?? 4000, close() { bitmapClosed++; } } as ImageBitmap;
  };
  globals.document = { createElement() {
    canvas = { width: 0, height: 0, remove() {} };
    return Object.assign(canvas, {
      dataset: {},
      getContext: () => ({ imageSmoothingEnabled: false, imageSmoothingQuality: "low", drawImage() {} }),
      toBlob(callback: BlobCallback) { callback(new Blob([new Uint8Array([1, 2, 3])], { type: "image/jpeg" })); },
    });
  } } as unknown as Document;
  try {
    const header = jpegHeader(4000, 4000);
    const file = new File([header.buffer.slice(header.byteOffset, header.byteOffset + header.byteLength) as ArrayBuffer], "large.jpg", { type: "image/jpeg" });
    const normalized = await normalizeGalleryImage(file);
    assert.equal(normalized.type, "image/jpeg");
    assert.equal(resizeOptions?.resizeWidth, 1600);
    assert.equal(resizeOptions?.resizeHeight, 1600);
    const png = pngHeader(6000, 3000);
    const normalizedPngSource = await normalizeGalleryImage(new File([png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer], "large.png", { type: "image/png" }));
    assert.equal(normalizedPngSource.type, "image/jpeg");
    assert.equal(resizeOptions?.resizeWidth, 1600);
    assert.equal(resizeOptions?.resizeHeight, 800);
    assert.equal(bitmapClosed, 2);
    assert.equal(canvas?.width, 0);
    assert.equal(canvas?.height, 0);
  } finally {
    globals.window = previous.window;
    globals.document = previous.document;
    globals.createImageBitmap = previous.createImageBitmap;
  }
});
