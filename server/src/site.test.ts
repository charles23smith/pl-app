import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSite } from "./site.js";

// A stand-in client build and API: the real API needs a database, and what's tested here is only
// how the production site routes requests between the two.
let dir: string;
let server: Server;
let base: string;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "pl-app-site-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), "<!doctype html><title>pl-app</title>");
  writeFileSync(join(dir, "sw.js"), "// service worker");
  writeFileSync(join(dir, "assets", "index-abc123.js"), "console.log('app')");

  const api = express();
  api.get("/health", (_req, res) => res.json({ status: "ok" }));
  api.use((_req, res) => res.status(404).json({ error: "Not found" }));

  server = createSite(api, dir).listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server?.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("createSite (production: app and API on one address)", () => {
  it("serves the API under /api", async () => {
    const res = await fetch(`${base}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("answers an unknown /api path from the API, never with the page", async () => {
    const res = await fetch(`${base}/api/nope`);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });

  it("serves the app at / and on any other page path, so a reload works", async () => {
    for (const path of ["/", "/today", "/some/deep/screen"]) {
      const res = await fetch(base + path);
      expect(res.status, path).toBe(200);
      expect(res.headers.get("content-type"), path).toMatch(/text\/html/);
      expect(res.headers.get("cache-control"), path).toBe("no-cache");
      expect(await res.text(), path).toContain("<title>pl-app</title>");
    }
  });

  it("caches hashed assets for good, and makes the service worker be checked every time", async () => {
    const asset = await fetch(`${base}/assets/index-abc123.js`);
    expect(asset.status).toBe(200);
    expect(asset.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");

    const sw = await fetch(`${base}/sw.js`);
    expect(sw.status).toBe(200);
    expect(sw.headers.get("content-type")).toMatch(/javascript/);
    expect(sw.headers.get("cache-control")).toBe("no-cache");
  });

  it("gives a missing file a 404, not the page", async () => {
    for (const path of ["/assets/index-old999.js", "/missing.png"]) {
      const res = await fetch(base + path);
      expect(res.status, path).toBe(404);
      expect(res.headers.get("content-type"), path).not.toMatch(/text\/html/);
    }
  });

  it("refuses to start without a client build", () => {
    expect(() => createSite(express(), join(dir, "no-such-build"))).toThrow(/npm run build/);
  });
});
