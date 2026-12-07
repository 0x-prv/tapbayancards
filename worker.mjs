import openNextWorker from "./.open-next/worker.js";
import { runScheduledCleanup } from "./src/lib/maintenance/scheduled-cleanup.ts";

const tapbayanWorker = {
  fetch(request, env, ctx) {
    return openNextWorker.fetch(request, env, ctx);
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
