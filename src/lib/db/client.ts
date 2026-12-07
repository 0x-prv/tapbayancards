import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { D1Database } from "@cloudflare/workers-types";

export class MissingD1BindingError extends Error {
  constructor() {
    super("Cloudflare D1 binding 'DB' is not configured.");
    this.name = "MissingD1BindingError";
  }
}

export function requireDatabase(database?: D1Database | null): D1Database {
  if (database) return database;

  try {
    const context = getCloudflareContext({ async: false });
    if (context.env.DB) return context.env.DB;
  } catch {
    // A clear binding error is more useful than leaking adapter internals.
  }

  throw new MissingD1BindingError();
}

export function newDatabaseId(): string {
  return crypto.randomUUID();
}
