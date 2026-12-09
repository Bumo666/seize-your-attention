// Local static server for the v0.1 demo page. node:http only — no dependencies, no network
// beyond localhost. Run with `npm run demo`, then open http://localhost:5178/.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

const demoDir = resolve(import.meta.dirname, "..", "demo");
const port = 5178;

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url ?? "/", `http://localhost:${port}`).pathname);
    const target = resolve(demoDir, "." + (pathname === "/" ? "/index.html" : pathname));
    if (target !== demoDir && !target.startsWith(demoDir + sep)) {
      res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Forbidden");
      return;
    }
    const data = await readFile(target);
    res.writeHead(200, { "Content-Type": TYPES[extname(target)] ?? "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Demo page: http://localhost:${port}/  (Ctrl+C to stop)`);
});
