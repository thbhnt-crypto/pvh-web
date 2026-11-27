import {writeFile} from "node:fs/promises";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const root="D:/DICH/phan-van-hon-local/thu-vien-so/evidence/guide-review-2026-11-24";
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
try{
 const page=await browser.newPage();const api=[];
 page.on("response",async response=>{if(/json|application\/pdf/.test(response.headers()["content-type"]||"")){api.push({url:response.url(),status:response.status(),type:response.headers()["content-type"]});if(/json/.test(response.headers()["content-type"]||""))await writeFile(root+"/nxb-api-"+api.length+".json",await response.text()).catch(()=>{});}});
 for(const path of ["/tap-huan?grade=10","/tap-huan?grade=11","/tap-huan?grade=12","/tap-huan/chi-tiet-sach/ngu-van-10-tap-mot-939855181.939855181"]){
  await page.goto("https://taphuan.nxbgd.vn"+path,{waitUntil:"networkidle2",timeout:30000});await writeFile(root+"/nxb-"+(path.includes("chi-tiet")?"detail":path.split("=").at(-1))+".html",await page.content());console.log(JSON.stringify({path,text:(await page.$eval("body",e=>e.innerText)).slice(-2300),api}));
 }
 await writeFile(root+"/nxb-public-network.json",JSON.stringify(api,null,2));
 const links=await page.$$eval("a",es=>es.map(e=>({text:e.textContent.trim(),href:e.href})).filter(e=>/sách|pdf|đọc|tải/i.test(e.text)));console.log(JSON.stringify({links}));
}finally{await browser.close();}
