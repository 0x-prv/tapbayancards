import test from "node:test";
import assert from "node:assert/strict";
import { buildNfcUrl, buildPublicUrl, getNfcUrlSizeBytes, hashActivationSecret, isCommonNdefUriSize, randomActivationSecret, randomCardId, provisioningResponseHasRawUrls } from "../src/lib/nfc/provisioning.ts";

test("provisioning credentials are high entropy and only hashes are comparable", async () => {
  const first = randomActivationSecret(); const second = randomActivationSecret();
  assert.notEqual(first, second); assert.ok(first.length >= 40);
  assert.notEqual(first, await hashActivationSecret(first));
  assert.notEqual(await hashActivationSecret(first), await hashActivationSecret(second));
});

test("NFC and public URLs are separate stable destinations", () => {
  const origin = new URL("https://cards.example.test"); const id = randomCardId(); const secret = randomActivationSecret();
  const nfc = buildNfcUrl(origin, id, secret); const publicUrl = buildPublicUrl(origin, "card-demo");
  assert.match(nfc, /\/nfc\//); assert.match(publicUrl, /\/card\/card-demo$/); assert.notEqual(nfc, publicUrl); assert.equal(getNfcUrlSizeBytes(nfc), new TextEncoder().encode(nfc).byteLength); assert.equal(isCommonNdefUriSize(nfc), getNfcUrlSizeBytes(nfc) <= 255);
});

test("raw URL disclosure is explicit to the one-time provisioning response", () => {
  assert.equal(provisioningResponseHasRawUrls([]), false);
  assert.equal(provisioningResponseHasRawUrls([{ card: {} as never, nfcUrl: "https://example.test/nfc/x/y", publicUrl: "https://example.test/card/x", nfcUrlBytes: 30 }]), true);
});
