import test from "node:test";
import assert from "node:assert/strict";
import { imageType, avatarVersion, avatarUrl } from "../src/domain/avatar.ts";

const bytes = (...v) => new Uint8Array(v);
const ascii = (s) => [...s].map((c) => c.charCodeAt(0));
test("image type from signature", () => {
  assert.equal(
    imageType(bytes(...ascii("RIFF"), 1, 2, 3, 4, ...ascii("WEBPVP8 "))),
    "image/webp",
  );
  assert.equal(imageType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0)), "image/jpeg");
  assert.equal(imageType(bytes(0x89, ...ascii("PNG"), 13, 10, 26, 10)), null);
  assert.equal(
    imageType(bytes(...ascii("RIFF"), 1, 2, 3, 4, ...ascii("WAVE"))),
    null,
  );
  assert.equal(imageType(bytes()), null);
});
test("version and url", () => {
  assert.equal(avatarVersion(new Date(36)), "10");
  assert.equal(avatarUrl("abc", "10"), "/api/players/abc/avatar?v=10");
});
test("center square", async () => {
  const { cropBox } = await import("../src/domain/avatar.ts");
  assert.deepEqual(cropBox(400, 300), { x: 50, y: 0, size: 300 });
  assert.deepEqual(cropBox(300, 401), { x: 0, y: 50, size: 300 });
  assert.deepEqual(cropBox(256, 256), { x: 0, y: 0, size: 256 });
});
