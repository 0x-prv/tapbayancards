import test from "node:test";
import assert from "node:assert/strict";
import { buildVCardDataUrl, sanitizeVCardFilename } from "../src/lib/vcard.ts";
import { getContactActionDestinations, isValidPublicCta } from "../src/lib/profile-actions.ts";
import { readFileSync } from "node:fs";

test("vCard filenames are safe, readable, and always end in .vcf", () => {
  assert.equal(sanitizeVCardFilename("José O'Neil & Co."), "jose-o-neil-and-co.vcf");
  assert.equal(sanitizeVCardFilename("!!!"), "tapbayan-contact.vcf");
  assert.match(sanitizeVCardFilename("A".repeat(200)), /^a{80}\.vcf$/);
});

test("vCard data escapes contact fields without dropping valid contact data", () => {
  const url = buildVCardDataUrl({
    name: "Ana; Reyes",
    business: "A, B Studio",
    title: "Owner\nDesigner",
    phone: "+639171234567",
    email: "ana@example.com",
  });
  const decoded = decodeURIComponent(url.split(",")[1]);

  assert.match(decoded, /FN:Ana\\; Reyes/);
  assert.match(decoded, /ORG:A\\, B Studio/);
  assert.match(decoded, /TITLE:Owner\\nDesigner/);
  assert.match(decoded, /TEL;TYPE=CELL:\+639171234567/);
  assert.match(decoded, /EMAIL:ana@example.com/);
});

test("public CTA visibility accepts only configured safe destinations", () => {
  assert.equal(isValidPublicCta({ label: "Book", url: "mailto:owner@example.com" }), false);
  assert.equal(isValidPublicCta({ label: "Visit", url: "https://example.com" }), true);
  assert.equal(isValidPublicCta({ label: "Credential URL", url: "https://user:pass@example.com" }), false);
  assert.equal(isValidPublicCta({ label: "Empty", url: "mailto:" }), false);
  assert.equal(isValidPublicCta({ label: "", url: "https://example.com" }), false);
  assert.equal(isValidPublicCta({ label: "Unsafe", url: "javascript:alert(1)" }), false);
  assert.equal(isValidPublicCta(undefined), false);
});

test("contact actions only expose destinations for populated contact fields", () => {
  const actions = getContactActionDestinations({ phone: "+639171234567", email: "ana@example.com" }, "data:text/vcard,contact");
  assert.deepEqual(actions, [
    { kind: "save", href: "data:text/vcard,contact" },
    { kind: "call", href: "tel:+639171234567" },
    { kind: "sms", href: "sms:+639171234567" },
    { kind: "email", href: "mailto:ana@example.com" },
  ]);

  assert.deepEqual(getContactActionDestinations({ phone: "", email: "ana@example.com" }, "vcard"), [
    { kind: "save", href: "vcard" },
    { kind: "email", href: "mailto:ana@example.com" },
  ]);
});

test("public profile serialization excludes disabled, unknown, and unsafe social links", () => {
  const source = readFileSync(new URL("../src/lib/db/public-profile.ts", import.meta.url), "utf8");
  assert.match(source, /!link\.enabled/);
  assert.match(source, /!isSocialPlatform\(link\.platform\)/);
  assert.match(source, /url\.protocol !== "http:"/);
});

test("public profile data is never served with stale cache headers", () => {
  const headers = readFileSync(new URL("../src/lib/security/headers.ts", import.meta.url), "utf8");
  const publicRoute = readFileSync(new URL("../src/app/api/profiles/route.ts", import.meta.url), "utf8");
  const idRoute = readFileSync(new URL("../src/app/api/profiles/[id]/route.ts", import.meta.url), "utf8");
  const portfolioRoute = readFileSync(new URL("../src/app/api/profiles/[id]/portfolio/route.ts", import.meta.url), "utf8");
  const page = readFileSync(new URL("../src/app/(public)/card/[slug]/page.tsx", import.meta.url), "utf8");
  assert.match(headers, /"Cache-Control": "no-store, max-age=0"/);
  assert.doesNotMatch([publicRoute, idRoute, portfolioRoute].join("\n"), /public, max-age=60|stale-while-revalidate/);
  assert.match(page, /dynamic = "force-dynamic"/);
  assert.match(page, /revalidate = 0/);
});
