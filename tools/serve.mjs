// Static file server that mounts dist/ under a per-run sub-path, to verify the
// build works at a non-root base path (like the playback harness does).
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname } from "node:path";

const ROOT = resolve(process.cwd(), "dist");
const PREFIX = "/runs/testrun/build";
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 5178;
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".wav": "audio/wav", ".webm": "video/webm", ".svg": "image/svg+xml" };

createServer(async (req, res) => {
  try {
    let url = decodeURIComponent((req.url || "/").split("?")[0]);
    if (url.startsWith(PREFIX)) url = url.slice(PREFIX.length);
    if (url === "" || url === "/") url = "/index.html";
    const fp = resolve(ROOT, "." + url);
    if (!fp.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    const data = await readFile(fp);
    res.writeHead(200, { "Content-Type": MIME[extname(fp)] || "application/octet-stream" });
    res.end(data);
  } catch { res.writeHead(404); res.end("not found"); }
}).listen(PORT, () => console.log(`serving dist at http://localhost:${PORT}${PREFIX}/`));
