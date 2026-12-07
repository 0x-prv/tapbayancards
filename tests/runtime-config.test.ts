import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Cloudflare compatibility disables unsupported Cache Components and PPR", () => {
  const config = readFileSync(new URL("../next.config.ts", import.meta.url), "utf8");
  assert.match(config, /initOpenNextCloudflareForDev/);
  assert.match(config, /PHASE_DEVELOPMENT_SERVER/);
  assert.match(config, /phase === PHASE_DEVELOPMENT_SERVER/);
  assert.match(config, /cacheComponents:\s*false/);
  assert.match(config, /partialPrefetching:\s*false/);
  assert.doesNotMatch(config, /turbopack:\s*{/);
});
