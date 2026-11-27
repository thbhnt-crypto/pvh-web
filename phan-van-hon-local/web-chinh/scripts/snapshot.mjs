import { readFile, writeFile } from "node:fs/promises";

const source = await readFile("dist/server/index.js");
const { default:worker } = await import("data:text/javascript;base64," + source.toString("base64"));
const origin = "https://thptphanvanhon.hcm.edu.vn";
const previous = JSON.parse(await readFile("public/snapshot.json","utf8").catch(()=>"{}"));

async function read(path, url) {
  const address = new URL(path, "http://localhost");
  if (url) address.searchParams.set("url", url);
  const response = await worker.fetch(new Request(address));
  if (!response.ok) return null;
  const data = await response.json();
  return data.cached ? null : data;
}

async function capture(entries, load) {
  const gathered = {};
  for (let i = 0; i < entries.length; i += 3) {
    await Promise.all(entries.slice(i, i + 3).map(async (value) => {
      const data = await load(value);
      if (data) gathered[value] = data;
    }));
  }
  return gathered;
}

const home = await read("/api/home");
if (!home?.school?.length) throw new Error("The published RSS source returned no articles");
const client = await readFile("public/app.js", "utf8");
const sourceList = client.split("const sources = {")[1].split("};")[0];
const categoryPaths = [...sourceList.matchAll(/"(\/(?:[a-z0-9-]+\/c\/\d+|van-ban\/vbplus\/\d+\/0\/0\/0|lienhe|thongbao|thumoi|bacongkhai))"/g)]
  .map((match) => new URL(match[1], origin).href);
const categories = { ...previous.categories, ...await capture([...new Set(categoryPaths)], (url) => read("/api/category", url)) };
const articleUrls = [...new Set([...home.school, ...Object.values(categories).flatMap((value) => value.articles)].map((item)=>item.href))];
const details = { ...previous.details, ...await capture(articleUrls, (url) => read("/api/article", url)) };
const servicePaths = ["/DSLichCongTacTuan","/Thutuchanhchinh","/CongKhaiCoSoGiaoDuc","/Hoidap","/Thuvienanh","/cocautochuc","/bando","/lienhe","/videocate"];
const services = { ...previous.services, ...await capture(servicePaths, (path) => read("/api/service?path=" + encodeURIComponent(path))) };
await writeFile("public/snapshot.json", JSON.stringify({ ...home, categories, details, services }));
console.log(JSON.stringify({ rss:home.school.length, categories:Object.keys(categories).length, articleDetails:Object.keys(details).length, services:Object.keys(services).length }));
