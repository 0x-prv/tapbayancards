export type GalleryImageDimensions = { width: number; height: number };

export type GallerySourceFormat = "jpeg" | "png" | "webp" | "gif" | "bmp" | "heic" | "avif" | null;

export function detectGallerySourceFormat(bytes: Uint8Array): GallerySourceFormat {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)) return "png";
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  if (ascii(0, 3) === "GIF") return "gif";
  if (ascii(0, 2) === "BM") return "bmp";
  if (ascii(4, 8) === "ftyp") {
    const brands = [ascii(8, 12)];
    for (let at = 16; at + 4 <= bytes.length; at += 4) brands.push(ascii(at, at + 4));
    if (brands.some((brand) => ["avif", "avis"].includes(brand))) return "avif";
    if (brands.some((brand) => ["heic", "heix", "hevc", "hevx", "heim", "heis", "heif", "hevm", "hevs", "mif1", "msf1"].includes(brand))) return "heic";
  }
  return null;
}

export function resizedDimensions(width: number, height: number, maxEdge: number): GalleryImageDimensions {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function pngImageDimensions(bytes: Uint8Array): GalleryImageDimensions | null {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 29 || !signature.every((value, index) => bytes[index] === value) || new TextDecoder().decode(bytes.subarray(12, 16)) !== "IHDR") return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

const PNG_CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function pngCrc(bytes: Uint8Array, start: number, end: number): number {
  let crc = 0xffffffff;
  for (let i = start; i < end; i++) crc = PNG_CRC_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Checks PNG chunk bounds and CRCs without inflating pixel data. */
export function isStructurallyValidPng(bytes: Uint8Array): boolean {
  const dimensions = pngImageDimensions(bytes);
  if (!dimensions) return false;
  let offset = 8; let seenHeader = false; let seenData = false; let dataEnded = false; let seenEnd = false;
  while (offset + 12 <= bytes.length) {
    const view = new DataView(bytes.buffer, bytes.byteOffset + offset, bytes.byteLength - offset);
    const length = view.getUint32(0);
    const chunkEnd = offset + 12 + length;
    if (chunkEnd > bytes.length) return false;
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (pngCrc(bytes, offset + 4, offset + 8 + length) !== new DataView(bytes.buffer, bytes.byteOffset + offset + 8 + length, 4).getUint32(0)) return false;
    if (!seenHeader && type !== "IHDR") return false;
    if (type === "IHDR") { if (seenHeader || length !== 13 || offset !== 8) return false; seenHeader = true; }
    else if (type === "IDAT") { if (dataEnded) return false; seenData = true; }
    else {
      if (seenData) dataEnded = true;
      if ((bytes[offset + 4]! & 0x20) === 0 && !["PLTE", "IEND"].includes(type)) return false;
      if (type === "IEND") { if (length !== 0 || !seenData || chunkEnd !== bytes.length) return false; seenEnd = true; break; }
    }
    offset = chunkEnd;
  }
  return seenHeader && seenData && seenEnd;
}

export function jpegImageDimensions(bytes: Uint8Array): GalleryImageDimensions | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return null;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) return null;
    const length = (bytes[offset]! << 8) | bytes[offset + 1]!;
    if (length < 2 || offset + length > bytes.length) return null;
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      if (length < 7) return null;
      return { height: (bytes[offset + 3]! << 8) | bytes[offset + 4]!, width: (bytes[offset + 5]! << 8) | bytes[offset + 6]! };
    }
    offset += length;
  }
  return null;
}

/** Validates JPEG marker/segment bounds and requires a complete scan ending in EOI. */
export function isStructurallyValidJpeg(bytes: Uint8Array): boolean {
  if (bytes.length < 8 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  let offset = 2; let inScan = false; let sawScan = false; let sawFrame = false;
  while (offset < bytes.length) {
    let marker: number;
    if (inScan) {
      while (offset < bytes.length && bytes[offset] !== 0xff) offset++;
      if (offset >= bytes.length) return false;
      while (offset < bytes.length && bytes[offset] === 0xff) offset++;
      if (offset >= bytes.length) return false;
      marker = bytes[offset++]!;
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      inScan = false;
    } else {
      if (bytes[offset] !== 0xff) return false;
      while (offset < bytes.length && bytes[offset] === 0xff) offset++;
      if (offset >= bytes.length) return false;
      marker = bytes[offset++]!;
    }
    if (marker === 0xd9) return sawFrame && sawScan && offset === bytes.length;
    if (marker === 0xd8 || marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) return false;
    if (offset + 2 > bytes.length) return false;
    const length = (bytes[offset]! << 8) | bytes[offset + 1]!;
    if (length < 2 || offset + length > bytes.length) return false;
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      if (length < 7 || !((bytes[offset + 3]! << 8) | bytes[offset + 4]!) || !((bytes[offset + 5]! << 8) | bytes[offset + 6]!)) return false;
      sawFrame = true;
    }
    offset += length;
    if (marker === 0xda) { if (!sawFrame) return false; sawScan = true; inScan = true; }
  }
  return false;
}
