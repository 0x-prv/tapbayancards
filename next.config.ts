import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

export default function nextConfig(phase: string): NextConfig {
  if (phase === PHASE_DEVELOPMENT_SERVER) void initOpenNextCloudflareForDev();

  return {
    reactStrictMode: true,
    /* config options here */
    // OpenNext Workers currently cannot safely run Cache Components/PPR request
    // streaming with the Workers timer implementation. Keep request-scoped
    // cookies and D1 reads on the standard server-rendering path.
    cacheComponents: false,
    partialPrefetching: false,
    experimental: {
      // The standalone typecheck script runs tsc; use its API during builds so
      // Next does not need to spawn a child process in restricted build hosts.
      useTypeScriptCli: false,
    },
  };
}
