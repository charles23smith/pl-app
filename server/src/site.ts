import { existsSync } from "node:fs";
import { extname, join } from "node:path";
import express, { type RequestHandler } from "express";

// Production (#80): one server, one address. The API is mounted under /api, the same paths the
// browser uses in dev (where Vite's proxy strips /api instead), and the built client is served from
// everywhere else. Same origin, so the session cookie and Google sign-in need no CORS.
export function createSite(api: RequestHandler, clientDir: string) {
  const indexHtml = join(clientDir, "index.html");
  if (!existsSync(indexHtml)) throw new Error(`No client build at ${clientDir}. Run npm run build first.`);

  const site = express();
  site.disable("x-powered-by");

  // The API handles every /api path itself, unknown ones included (JSON 401/404, never the page).
  site.use("/api", api);

  // Vite puts a content hash in these file names, so a new build means new names: cache them for good.
  site.use("/assets", express.static(join(clientDir, "assets"), { immutable: true, maxAge: "1y" }));

  // Everything else (index.html, sw.js, the manifest, icons) keeps its name between builds, so the
  // browser must check for a new one each time: that's how a deploy reaches an installed app.
  site.use(express.static(clientDir, { index: false, setHeaders: (res) => res.setHeader("Cache-Control", "no-cache") }));

  // Any other page path gets the app, so reloading works wherever the app is. A path that looks like
  // a file (has an extension) and wasn't found above is a real 404: an old build's script, say, must
  // never get index.html back as JavaScript.
  site.get("/{*path}", (req, res) => {
    if (extname(req.path)) {
      res.status(404).type("text").send("Not found");
      return;
    }
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(indexHtml);
  });

  return site;
}
