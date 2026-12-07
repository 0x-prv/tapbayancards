import type { D1Database, ExecutionContext, R2Bucket, ScheduledController } from "@cloudflare/workers-types";
import { decodePaymentQrImage } from "../../src/lib/validation/payment-qr-image";
import { encodePaymentQrForStorage } from "../../src/lib/validation/payment-qr-storage";
import { runScheduledCleanup } from "../../src/lib/maintenance/scheduled-cleanup";
import { decodeImagePixels } from "../../src/lib/validation/payment-qr-image";
import { encodeGalleryImage } from "../../src/lib/validation/gallery-image";

const paymentQrWorker = {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== "POST") return new Response("Not found", { status: 404 });
    try {
      const bytes = new Uint8Array(await request.arrayBuffer());
      if (new URL(request.url).pathname === "/gallery") {
        const decoded = await decodeImagePixels(bytes, { requireQr: false, minDimension: 1, maxBytes: 2 * 1024 * 1024 });
        const normalized = encodeGalleryImage(decoded);
        const verified = await decodeImagePixels(normalized.bytes, { requireQr: false, minDimension: 1 });
        verified.data.fill(0); decoded.data.fill(0);
        return Response.json({ readable: true, width: normalized.width, height: normalized.height, outputBytes: normalized.bytes.byteLength, mimeType: normalized.mimeType });
      }
      const result = await decodePaymentQrImage(bytes);
      const normalized = encodePaymentQrForStorage(result);
      const verified = await decodePaymentQrImage(normalized.bytes);
      verified.data.fill(0);
      result.data.fill(0);
      return Response.json({ readable: true, width: result.width, height: result.height, mimeType: result.mimeType, outputMimeType: normalized.mimeType, outputBytes: normalized.bytes.byteLength });
    } catch (error) {
      return Response.json({ readable: false, error: error instanceof Error ? error.message : "Image rejected." }, { status: 400 });
    }
  },
  scheduled(controller: ScheduledController, env: { DB: D1Database; MEDIA_BUCKET: R2Bucket }, ctx: ExecutionContext) {
    ctx.waitUntil(runScheduledCleanup(env.DB, env.MEDIA_BUCKET, new Date(controller.scheduledTime))
      .catch(() => { throw new Error("test cleanup failed"); }));
  },
};

export default paymentQrWorker;
