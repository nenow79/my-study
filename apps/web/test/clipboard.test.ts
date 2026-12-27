import { test } from "node:test";
import assert from "node:assert/strict";
import { copyToClipboard } from "../src/lib/clipboard.ts";

test("reports success when clipboard accepts text", async () => {
  let written = "";
  const ok = await copyToClipboard("# Tekst", {
    writeText: async (text) => {
      written = text;
    },
  });
  assert.equal(ok, true);
  assert.equal(written, "# Tekst");
});

test("reports failure when clipboard denies access", async () => {
  const ok = await copyToClipboard("# Tekst", {
    writeText: async () => {
      throw new Error("NotAllowedError");
    },
  });
  assert.equal(ok, false);
});

test("reports failure when clipboard is unavailable", async () => {
  assert.equal(await copyToClipboard("# Tekst", undefined), false);
});
