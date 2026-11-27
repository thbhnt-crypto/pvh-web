import { createServer } from "node:http";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { serveLibrary } from "./library-preview-bridge.mjs";

const source = await readFile("dist/server/index.js");
const { default:worker } = await import("data:text/javascript;base64," + source.toString("base64"));
const port = Number(process.argv[2] || 8800);
const libraryOrigin = process.env.LIBRARY_PREVIEW_ORIGIN || "http://127.0.0.1:5180";
await mkdir(".local", { recursive:true });
const db = new DatabaseSync(process.env.PORTAL_DB_PATH || ".local/questions.sqlite");
for (const name of (await readdir("drizzle")).filter(name=>name.endsWith(".sql")).sort()) {
  db.exec(await readFile("drizzle/" + name, "utf8"));
}
const env = { DB:{ prepare(sql) {
  const statement = db.prepare(sql);
  return { bind(...values) {
    return {
      async run() { return {meta:{changes:statement.run(...values).changes}}; },
      async first() { return statement.get(...values) || null; },
      async all() { return {results:statement.all(...values)}; },
    };
  } };
} } };
createServer(async (incoming, outgoing) => {
  try {
    const init = {method:incoming.method,headers:incoming.headers};
    if (["POST","PATCH"].includes(incoming.method)) {
      const chunks = [];
      let length = 0;
      for await (const chunk of incoming) {
        length += chunk.length;
        if (length > 16384) {
          outgoing.writeHead(413).end("Dữ liệu quá dài");
          return;
        }
        chunks.push(chunk);
      }
      init.body = Buffer.concat(chunks);
    }
    const previewOrigin="http://127.0.0.1:"+port;
    if (await serveLibrary(incoming, outgoing, init.body, previewOrigin, libraryOrigin)) return;
    const result = await worker.fetch(new Request(previewOrigin + incoming.url, init),env);
    outgoing.writeHead(result.status, Object.fromEntries(result.headers));
    outgoing.end(Buffer.from(await result.arrayBuffer()));
  } catch {
    outgoing.writeHead(500).end("Preview error");
  }
}).listen(port, "127.0.0.1", () => console.log("Local preview at http://127.0.0.1:" + port + "/"));
