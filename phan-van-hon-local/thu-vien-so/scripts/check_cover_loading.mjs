import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
try{
const page=await browser.newPage();await page.setViewport({width:1440,height:1000});
page.on("requestfailed",r=>{if(r.resourceType()==="image")console.log("image failed "+r.failure()?.errorText+" "+r.url().slice(0,120));});
await page.goto("http://127.0.0.1:5174/",{waitUntil:"domcontentloaded"});
try{await page.waitForFunction(()=>[...document.querySelectorAll(".book-block__item img")].filter(i=>i.getClientRects().length>0).every(i=>i.naturalWidth>0),{timeout:16000});}
catch{}
console.log(await page.$$eval(".book-block__item img",imgs=>imgs.filter(i=>i.getClientRects().length>0).map(i=>({alt:i.alt,complete:i.complete,width:i.naturalWidth}))));
await page.screenshot({path:"D:/DICH/phan-van-hon-local/thu-vien-so/evidence/final-comparison-2026-11-24/book-load-check.jpg",quality:80});
}finally{await browser.close();}
