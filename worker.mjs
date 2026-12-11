import openNextWorker from "./.open-next/worker.js";
import { runScheduledCleanup } from "./src/lib/maintenance/scheduled-cleanup.ts";
import { applySecurityHeaders } from "./src/lib/security/headers.ts";

const tapbayanWorker = {
  async fetch(request, env, ctx) {
    // Every page, API route, redirect and error that the worker returns gets the
    // site-wide security headers. Files served straight from assets use public/_headers.
    return applySecurityHeaders(await openNextWorker.fetch(request, env, ctx));
  },
  scheduled(controller, env, ctx) {
    ctx.waitUntil(runScheduledCleanup(env.DB, env.MEDIA_BUCKET, new Date(controller.scheduledTime))
      .then((result) => console.info("scheduled_cleanup_complete", result))
      .catch(() => {
        console.error("scheduled_cleanup_failed");
        throw new Error("Scheduled cleanup failed.");
      }));
  },
};

export default tapbayanWorker;
