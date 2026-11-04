// Local preview: node dev.mjs  (open http://localhost:5173)
// With FAKE_AI=1 it answers with canned steps, so the screens can be tested without an API key.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";

const FAKE = process.env.FAKE_AI === "1";
const { POST } = FAKE ? {} : await import("./api/ai.js");
const types = { ".html": "text/html", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png" };

const fake = (kind) => {
  const s = (text, detail, minutes, energy = "low") => ({ text, detail, minutes, energy });
  if (kind === "plan")
    return { steps: [
      s("Pick Figma and stick with it for now", "Close the other tabs. One tool is enough.", 5),
      s("Write 3 sentences about yourself for the home page", "No design yet, just words.", 15),
      s("Make one frame: home page, no polish", "Boxes and text are fine.", 30, "okay"),
      s("Choose 2 projects to show", "Pick the ones you like talking about.", 15, "okay"),
    ] };
  if (kind === "comeback") return { step: s("Write one sentence about the project you'd most want to talk about", "About 5 minutes. One sentence counts.", 5) };
  return { step: s("Answer one question: what's a project you'd actually want to talk about?", "One sentence counts.", 5) };
};

createServer(async (req, res) => {
  if (req.url === "/api/ai" && req.method === "POST") {
    let raw = "";
    for await (const c of req) raw += c;
    if (FAKE) {
      await new Promise((r) => setTimeout(r, 900));
      res.writeHead(200, { "content-type": "application/json" });
      const b = JSON.parse(raw);
      if (b.kind === "adapt") return res.end(JSON.stringify({ step: { text: `${b.step} (${b.minutes} min, ${b.energy} energy version)`, detail: "Canned test answer.", minutes: b.minutes, energy: b.energy } }));
      return res.end(JSON.stringify(fake(b.kind)));
    }
    const out = await POST(new Request("http://x/api/ai", { method: "POST", body: raw }));
    res.writeHead(out.status, { "content-type": "application/json" });
    return res.end(await out.text());
  }
  const path = req.url.split("?")[0];
  const file = join(import.meta.dirname, path === "/" ? "index.html" : path);
  try {
    const data = await readFile(file);
    res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404).end("not found");
  }
}).listen(5173, () => console.log(`http://localhost:5173 ${FAKE ? "(fake AI)" : ""}`));
