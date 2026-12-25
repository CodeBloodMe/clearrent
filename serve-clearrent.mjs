// Serves all 4 ClearRent Open Agentic Websites on 4 independent local origins
// with full CORS headers so ActionBridgeClient iframes and public fetches work cleanly.
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
  ".hocon": "text/plain; charset=utf-8",
};

const sites = [
  { name: "ClearRent Hub", dir: "clearrent-hub", port: 8200 },
  { name: "GeoGuard Hazard Desk", dir: "clearrent-hazards", port: 8201 },
  { name: "WalkScope Desk", dir: "clearrent-livability", port: 8202 },
  { name: "StatuteBook Desk", dir: "clearrent-tenantlaw", port: 8203 },
];

for (const site of sites) {
  const baseDir = path.join(root, site.dir);
  const server = http.createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
    const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
    const full = path.resolve(baseDir, rel);
    if (!full.startsWith(baseDir)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    try {
      const data = await readFile(full);
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      res.end(data);
    } catch {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found: " + urlPath);
    }
  });
  server.listen(site.port, "127.0.0.1", () => {
    console.log(`[ClearRent] ${site.name.padEnd(24)} -> http://127.0.0.1:${site.port}/`);
  });
}
