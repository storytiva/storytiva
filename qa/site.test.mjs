import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_SITE_URL, siteUrl } from "../src/lib/site.ts";

test("the public address defaults to the Storytiva subdomain", () => {
  assert.equal(siteUrl({}), "https://storytiva.jorgegrajales.dev");
  assert.equal(siteUrl({ NEXT_PUBLIC_SITE_URL: "  " }), DEFAULT_SITE_URL);
});

test("a self-hosted copy can name its own https address", () => {
  assert.equal(siteUrl({ NEXT_PUBLIC_SITE_URL: "https://libros.example.com/ruta" }), "https://libros.example.com");
  assert.equal(siteUrl({ NEXT_PUBLIC_SITE_URL: "http://localhost:3000" }), "http://localhost:3000");
});

test("plain http and malformed addresses fall back to the default", () => {
  assert.equal(siteUrl({ NEXT_PUBLIC_SITE_URL: "http://libros.example.com" }), DEFAULT_SITE_URL);
  assert.equal(siteUrl({ NEXT_PUBLIC_SITE_URL: "no es una url" }), DEFAULT_SITE_URL);
});
