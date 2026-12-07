import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { updateProfileAppearance } from "../src/lib/db/profiles.ts";
import { ownerProfileAppearanceSchema } from "../src/lib/validation/owner.ts";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("appearance setting accepts only the supported light and dark modes", () => {
  assert.equal(ownerProfileAppearanceSchema.parse({ appearanceMode: "light" }).appearanceMode, "light");
  assert.equal(ownerProfileAppearanceSchema.parse({ appearanceMode: "dark" }).appearanceMode, "dark");
  assert.equal(ownerProfileAppearanceSchema.safeParse({ appearanceMode: "system" }).success, false);
  assert.equal(ownerProfileAppearanceSchema.safeParse({}).success, false);
});

test("appearance route requires the authenticated owner session and never accepts a public card id", () => {
  const route = source("../src/app/api/owner/profile/route.ts");
  const patchRoute = route.split("export async function PATCH")[1] ?? "";
  assert.ok(patchRoute);
  assert.match(patchRoute, /requireOwnerRequest\(request\)/);
  assert.match(patchRoute, /updateProfileAppearance\(session\.cardId, parsed\.data\.appearanceMode, session\.sessionId\)/);
  assert.doesNotMatch(patchRoute, /requireOwnerRequest\(request, parsed\.data\.cardId\)/);
});

test("appearance persistence updates only the existing D1 appearance field and records the owner action", async () => {
  const prepared: Array<{ sql: string; bindings: unknown[] }> = [];
  const database = {
    prepare(sql: string) {
      const statement = {
        sql,
        bindings: [] as unknown[],
        bind(...bindings: unknown[]) {
          statement.bindings = bindings;
          return statement;
        },
      };
      prepared.push(statement);
      return statement;
    },
    async batch(statements: Array<{ sql: string; bindings: unknown[] }>) {
      assert.equal(statements.length, 2);
      return [{ meta: { changes: 1 } }, { meta: { changes: 1 } }];
    },
  };

  await updateProfileAppearance("card-123", "dark", "owner-session-456", database as never);
  assert.match(prepared[0].sql, /UPDATE public_profiles SET appearance_mode = \?1, updated_at/);
  assert.match(prepared[0].sql, /WHERE card_id = \?2/);
  assert.deepEqual(prepared[0].bindings, ["dark", "card-123"]);
  assert.match(prepared[1].sql, /profile_appearance_updated/);
  assert.deepEqual(prepared[1].bindings.slice(1, 3), ["owner-session-456", "card-123"]);
  assert.doesNotMatch(prepared[0].sql, /name\s*=|social_links|industry_id\s*=/);
});

test("appearance control persists for owners and keeps visitor preferences local", () => {
  const header = source("../src/components/profile/public-card-header.tsx");
  const view = source("../src/components/profile/public-profile-view.tsx");
  assert.match(header, /\{isOwner \? \(/);
  assert.match(header, /aria-pressed=\{currentAppearance === "dark"\}/);
  assert.match(header, /router\.refresh\(\)/);
  assert.match(header, /if \(isOwner\) \{/);
  assert.match(header, /onAppearanceChange\(nextAppearance\)/);
  assert.ok(header.includes("Switch to ${nextAppearance} appearance"));
  assert.match(view, /tapbayan:profile-appearance:/);
  assert.match(view, /if \(isOwner\) \{/);
  assert.match(view, /localStorage\.setItem/);
  assert.match(view, /useSyncExternalStore/);
});

test("Manage Appearance has no theme selector while the public profile retains its theme control", () => {
  const editor = source("../src/components/editor/appearance-editor.tsx");
  const dashboard = source("../src/components/owner/owner-dashboard.tsx");
  const header = source("../src/components/profile/public-card-header.tsx");
  assert.doesNotMatch(editor, /appearanceMode|onAppearanceChange|Public profile appearance|>Theme</);
  assert.match(editor, />Cover style<\/h2>/);
  assert.match(editor, /Profile Photo/);
  assert.match(header, /aria-pressed=\{currentAppearance === "dark"\}/);
  assert.match(header, /onAppearanceChange\(nextAppearance\)/);
  assert.match(dashboard, /appearanceMode: draft\.appearanceMode/);
});
