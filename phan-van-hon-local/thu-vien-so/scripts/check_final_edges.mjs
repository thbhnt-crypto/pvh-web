import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const origin="http://127.0.0.1:5174";
const out="D:/DICH/phan-van-hon-local/thu-vien-so/evidence/final-comparison-2026-11-24";
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
const page=await browser.newPage();page.setDefaultTimeout(18000);
const checks=[],errors=[];
page.on("pageerror",e=>errors.push(e.message));
const go=async p=>assert.equal((await page.goto(origin+p,{waitUntil:"domcontentloaded"})).status(),200);
const wait=(fn,...args)=>page.waitForFunction(fn,{timeout:18000},...args);
const shot=n=>page.screenshot({path:out+"/"+n+".jpg",quality:81});
async function run(name,fn){try{await fn();checks.push({name,status:"passed"});}catch(error){checks.push({name,status:"failed",message:String(error)});}console.log(JSON.stringify(checks.at(-1)));}
try{
await page.setViewport({width:1440,height:1000});
await run("Phân trang đầu, cuối, trước, sau và thứ tự dữ liệu",async()=>{
 await go("/tra-cuu-truc-tuyen");
 assert.equal(await page.$$eval(".book-item",es=>es.length),5);
 assert(await page.$eval(".open-book-results",e=>!!(e.compareDocumentPosition(document.querySelector(".pagination"))&Node.DOCUMENT_POSITION_FOLLOWING)));
 assert(await page.$$eval(".book-item",cards=>cards.every(card=>["Tác giả:","Nhà xuất bản:","Giấy phép:","Số trang:"].every(label=>card.textContent.includes(label))&&!card.textContent.includes("2 / 2")&&card.textContent.match(/Sẵn sàng:/g)?.length===1)));
 await page.click('.pagination a[aria-label="Trang 38"]');
 await wait(()=>document.querySelector('.pagination [aria-current="page"]')?.textContent==="38");
 assert.equal(await page.$$eval(".book-item",es=>es.length),5);
 assert.equal(await page.$('.pagination a[aria-label="Trang sau"]'),null);
 await shot("phan-trang-cuoi");
 await page.click('.pagination a[aria-label="Trang trước"]');
 await wait(()=>document.querySelector('.pagination [aria-current="page"]')?.textContent==="37");
 await page.click('.pagination a[aria-label="Trang 1"]');
 await wait(()=>document.querySelector('.pagination [aria-current="page"]')?.textContent==="1");
});
await run("Lọc danh mục, giữ bộ lọc khi chuyển trang, tìm rỗng và Back",async()=>{
 await page.select('[name=category]',"Cấp độ 2");
 await page.click('#searchBooksForm button[type=submit]');
 await wait(()=>document.querySelector(".list-group-item.active")?.textContent.includes("Cấp độ 2"));
 const current=await page.$eval(".book-item h3 a",e=>e.textContent);
 await page.click('.pagination a[aria-label="Trang sau"]');
 await wait(()=>document.querySelector('.pagination [aria-current="page"]')?.textContent==="2");
 assert.equal(await page.$eval('[name=category]',e=>e.value),"Cấp độ 2");
 assert.notEqual(await page.$eval(".book-item h3 a",e=>e.textContent),current);
 await page.$eval('[name=keyword]',e=>e.value="zz-nothing-88442");
 await page.click('#searchBooksForm button[type=submit]');
 await wait(()=>document.querySelector(".open-result-count")?.textContent==="0 sách");
 assert.equal(await page.$$eval(".book-item",es=>es.length),0);
 assert.match(await page.$eval(".open-book-results",e=>e.textContent),/Không tìm thấy/);
 await page.goBack({waitUntil:"domcontentloaded"});
 await wait(()=>document.querySelector('.pagination [aria-current="page"]')?.textContent==="2");
 await page.click(".book-item h3 a");
 await page.waitForSelector("[data-borrow]");
 await page.goBack({waitUntil:"domcontentloaded"});
 assert.equal(await page.$eval('[name=category]',e=>e.value),"Cấp độ 2");
});
await run("Phân trang tin tức, nguồn ngày đăng và tự cập nhật khi quay lại thẻ",async()=>{
 await go("/danh-muc/tin-tuc-su-kien");
 const payload=await(await fetch(origin+"/api/news")).json();
 assert(payload.items.length>30);
 const first=await page.$eval("[data-news-id]",e=>e.dataset.newsId);
 await page.click('.pagination a[href$="page=2"]');
 await wait(()=>document.querySelector("[data-news-page]")?.dataset.newsPage==="2");
 assert.notEqual(await page.$eval("[data-news-id]",e=>e.dataset.newsId),first);
 await page.click("[data-news-id] a");
 await page.waitForSelector('.school-article a[target="_blank"]');
 const source=await page.$eval('.school-article a[target="_blank"]',e=>e.href);
 assert(/^https:\/\/(?:vqa.moet.gov.vn|thptphanvanhon.hcm.edu.vn|thpttruongchinh.hcm.edu.vn)\//.test(source));
 let calls=0;
 await page.setRequestInterception(true);
 page.on("request",r=>{
  if(new URL(r.url()).pathname==="/api/news"){calls++;r.respond({status:200,contentType:"application/json",body:JSON.stringify(payload)});}
  else r.continue();
 });
 await go("/");
 await wait(()=>document.querySelector("#school-news-status")?.textContent.includes("Kiểm tra nguồn lúc"));
 assert(calls>0);
 const initialCalls=calls;
 await page.evaluate(()=>{
  document.querySelector("#school-news-status").textContent="Đang chờ lượt kiểm tra mới";
  document.dispatchEvent(new Event("visibilitychange"));
 });
 await wait(()=>document.querySelector("#school-news-status")?.textContent.includes("Kiểm tra nguồn lúc"));
 assert(calls>initialCalls);
 await page.setRequestInterception(false);
 page.removeAllListeners("request");
});
await run("Menu điện thoại, banner bàn phím và vuốt, giảm chuyển động",async()=>{
 await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 await go("/");
 await page.click(".navbar-toggler");
 await wait(()=>document.querySelector("#navbarSupportedContent")?.classList.contains("show"));
 await page.click('#navbarSupportedContent a[href="/huong-dan"]');
 await wait(()=>document.querySelector("h1.category-name")?.textContent.includes("Hướng dẫn"));
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await go("/");
 await page.click("[data-slide-to='0']");
 await page.focus("[data-slide-to='0']");
 await page.keyboard.press("ArrowRight");
 assert.equal(await page.$eval(".school-slide.active",e=>e.dataset.slide),"1");
 const box=await(await page.$(".school-slideshow")).boundingBox();
 const client=await page.createCDPSession();
 const x=box.x+box.width*.8,y=box.y+box.height*.5;
 await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
 await client.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x-80,y}]});
 await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
 assert.equal(await page.$eval(".school-slide.active",e=>e.dataset.slide),"2");
 await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
 assert.equal(await page.$eval(".school-slide.active",e=>getComputedStyle(e).transitionDuration),"0s");
});
}finally{await browser.close();await writeFile(out+"/edge-checks.json",JSON.stringify({checks,errors},null,2));}
console.log(JSON.stringify({failed:checks.filter(x=>x.status!=="passed"),errors}));
if(checks.some(x=>x.status!=="passed")||errors.length)process.exitCode=1;
