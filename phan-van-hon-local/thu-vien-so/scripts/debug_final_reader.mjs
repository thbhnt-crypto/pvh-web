import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
try{
 const page=await browser.newPage();
 page.on("pageerror",e=>console.log("page",e.message));
 page.on("console",m=>{if(m.type()==="error")console.log("console",m.text().slice(0,150));});
 page.on("response",r=>{if(r.url().includes("/api/library"))console.log("API",r.status(),new URL(r.url()).pathname);});
 await page.goto("http://127.0.0.1:5174/doc-sach/43445",{waitUntil:"domcontentloaded"});
 await page.waitForFunction(()=>document.querySelector("#read-count")?.textContent||document.querySelector("#read-status")?.textContent!=="Đang mở sách…",{timeout:22000}).catch(()=>{});
 console.log(await page.evaluate(()=>({count:document.getElementById("read-count").textContent,status:document.getElementById("read-status").textContent,reader:document.getElementById("read-sheet").textContent.slice(0,90),title:document.title})));
}finally{await browser.close();}
