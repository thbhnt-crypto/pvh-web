import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";

const mime = { ".html":"text/html; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".css":"text/css; charset=utf-8", ".webp":"image/webp", ".png":"image/png", ".jpg":"image/jpeg", ".json":"application/json; charset=utf-8", ".woff2":"font/woff2", ".txt":"text/plain; charset=utf-8" };
const files = {};
for (const directory of ["", "assets"]) {
  for (const filename of await readdir(join("public", directory))) {
    const resource = mime[extname(filename)];
    if (!resource) continue;
    const data = await readFile(join("public", directory, filename));
    const binary = resource.startsWith("image/") || resource === "font/woff2";
    files["/" + [directory, filename].filter(Boolean).join("/")] = [resource, data.toString(binary ? "base64" : "utf8")];
  }
}
if (!files["/index.html"]) throw new Error("Missing website entrypoint");
const modules = await Promise.all(["worker/library-source.js","worker/library-api.js","worker/official-updates.js","worker/index.js"]
  .map(path=>readFile(path,"utf8")));
const librarySeed = JSON.parse(await readFile("worker/data/library.json","utf8"));
await mkdir("dist/server", { recursive:true });
await writeFile("dist/server/index.js", "const files = " + JSON.stringify(files) + ";\nconst librarySeed = " +
  JSON.stringify(librarySeed) + ";\n" + modules.join("\n"));
console.log("Built worker with " + Object.keys(files).length + " frontend assets.");
