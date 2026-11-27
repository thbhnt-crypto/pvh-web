import {writeFile} from "node:fs/promises";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const folder="D:/DICH/phan-van-hon-local/thu-vien-so/evidence/guide-review-2026-11-24";
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
const records=[];
try{
 const page=await browser.newPage();
 page.on("response",async r=>{const type=r.headers()["content-type"]||"";if(/json/.test(type)){const name="api-"+records.length;records.push({url:r.url(),status:r.status(),file:name+".json"});await writeFile(folder+"/"+name+".json",await r.text()).catch(()=>{});}});
 for(const address of ["https://taphuan.nxbgd.vn/tap-huan","https://hoclieu.vn/","https://hoc10.vn/thu-vien/"]){
  try{const response=await page.goto(address,{waitUntil:"networkidle2",timeout:25000});const title=await page.title();const text=await page.$eval("body",e=>e.innerText);await writeFile(folder+"/source-"+new URL(address).hostname+".html",await page.content());console.log(JSON.stringify({address,status:response.status(),title,text:text.slice(0,600),api:records}));}catch(error){console.log(JSON.stringify({address,error:String(error)}));}
 }
 await writeFile(folder+"/source-network.json",JSON.stringify(records,null,2));
}finally{await browser.close();}
