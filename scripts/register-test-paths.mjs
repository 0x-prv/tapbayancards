import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { extname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const sourceDirectory = fileURLToPath(new URL("../src/", import.meta.url));

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/server" || specifier === "next/headers" || specifier === "next/navigation") return nextResolve(`${specifier}.js`, context);
    if (!specifier.startsWith("@/")) return nextResolve(specifier, context);

    const basePath = resolve(sourceDirectory, specifier.slice(2));
    const candidates = extname(basePath)
      ? [basePath]
      : [basePath + ".ts", basePath + ".tsx", basePath + ".js", basePath + "/index.ts"];

    for (const candidate of candidates) {
      if (existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context);
    }

    return nextResolve(specifier, context);
  },
});
