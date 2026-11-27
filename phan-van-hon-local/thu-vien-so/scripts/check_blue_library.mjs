import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const origin=process.env.LIBRARY_QA_ORIGIN||"http://127.0.0.1:5174";
const output="D:/DICH/phan-van-hon-local/thu-vien-so/evidence/blue-library-2026-11-24";
await mkdir(output,{recursive:true});
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
const page=await browser.newPage();
await page.setViewport({width:1440,height:1000});
page.setDefaultTimeout(16000);
const errors=[];
page.on("pageerror",error=>errors.push(error.stack));
const results=[];
const wait=(fn,...args)=>page.waitForFunction(fn,{timeout:16000},...args);
const go=async(path)=>assert.equal((await page.goto(origin+path,{waitUntil:"domcontentloaded"})).status(),200,path);
async function shot(name,selector){
 if(selector) await page.$eval(selector,e=>e.scrollIntoView({block:"start",behavior:"instant"}));
 await page.evaluate(async()=>{await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,1000))]);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
 await new Promise(resolve=>setTimeout(resolve,850));
 await page.screenshot({path:output+"/"+name+".jpg",quality:82});
}
async function scenario(name,fn){
 try{await fn();results.push({name,status:"passed"});}
 catch(error){results.push({name,status:"failed",message:String(error)});}
 console.log(JSON.stringify(results.at(-1)));
}
try{
await scenario("Giữ sáu khối trang chủ, tông xanh dương và chuyển động banner",async()=>{
 await go("/");
 await wait(()=>document.querySelector(".school-slide.active"));
 assert.deepEqual(await page.$$eval(".content > section",els=>els.map(e=>e.classList[0])),["slide","book","quicklink","featured","blog","timeline"]);
 assert.equal(await page.$eval(".header-bot",e=>getComputedStyle(e).backgroundColor),"rgb(9, 89, 167)");
 assert.equal(await page.$eval(".school-slide.active",e=>e.dataset.slide),"0");
 await page.click("[data-slide-step='1']");
 assert.equal(await page.$eval(".school-slide.active",e=>e.dataset.slide),"1");
 await page.click("#slide-pause");
 assert.equal(await page.$eval("#slide-pause",e=>e.getAttribute("aria-pressed")),"true");
 await page.click("[data-slide-to='0']");
 await wait(()=>document.querySelector('.school-slide.active[data-slide="0"]'));
 await page.evaluate(async()=>Promise.race([Promise.allSettled([...document.images].filter(i=>i.getBoundingClientRect().top<1000).map(i=>i.decode())),new Promise(r=>setTimeout(r,2500))]));
 await shot("01-trang-chu");
 await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
 assert.equal(await page.$eval(".school-slide.active",e=>getComputedStyle(e).transitionDuration),"0s");
 await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"no-preference"}]);
});
await scenario("Sách mới, khối nhanh, ba ô giới thiệu và tin nguồn",async()=>{
 const covers=await page.$$eval(".book-block__item a",es=>es.map(e=>e.getAttribute("href")));
 assert(covers.every(h=>/^\/sach\/\d+$/.test(h)));
 assert.equal(covers.length,16);
 await shot("02-sach",".book");
 await shot("03-truy-cap-nhanh",".quicklink");
 await shot("04-gioi-thieu-nhanh",".featured");
 await shot("05-tin-giao-duc",".blog");
 assert((await page.$$eval("#school-news-grid [data-news-id]",e=>e.length))>0);
 const news=await(await fetch(origin+"/api/news")).json();
 assert(news.items.length>0);
 assert.equal(new Set(news.items.map(x=>x.sourceOrigin)).size,3);
 assert(news.items.every(x=>/^https:\/\//.test(x.url)&&x.sourceName&&x.date));
 await shot("06-thong-ke",".timeline");
});
await scenario("Tất cả trang con có nhận diện mới và hoạt động được",async()=>{
 const routes=[
 ["/gioi-thieu","07-gioi-thieu"],["/huong-dan","08-huong-dan"],
 ["/huong-dan/noi-quy","09-noi-quy"],["/huong-dan/cau-hoi-thuong-gap","10-hoi-dap"],
 ["/danh-muc/tin-tuc-su-kien","11-tin-tuc"],["/hoat-dong-thu-vien","12-hoat-dong"],
 ["/tra-cuu-truc-tuyen","13-tra-cuu"],["/sach/17727","14-chi-tiet"],
 ["/app/login","15-dang-nhap"]];
 for(const [path,name] of routes){
  await go(path);
  assert(!await page.evaluate(()=>/Trương Định|Tiểu học Trương/.test(document.body.innerText)),path);
  if(!path.includes("/app/login")) assert.equal(await page.$eval(".header-bot",e=>getComputedStyle(e).backgroundColor),"rgb(9, 89, 167)");
  await shot(name);
 }
});
await scenario("Tìm theo tác giả, mượn, đọc chữ và hình, lưu trang, trả và lịch sử",async()=>{
 await go("/tra-cuu-truc-tuyen");
 await page.select("[name=field]","author");
 await page.type("[name=keyword]","Sejal Mehta");
 await page.click("#searchBooksForm button[type=submit]");
 await wait(()=>document.querySelector(".book-item h3 a")?.textContent.includes("Hổ"));
 await page.click(".book-item h3 a");
 await page.waitForSelector("[data-borrow]");
 await page.click("[data-borrow]");
 await page.waitForSelector("#open-login");
 await page.click("#open-register");
 await page.type("[name=username]","bluecheck_"+Date.now().toString(36));
 await page.type("[name=password]","Thu-vien-xanh-2026!");
 await page.click('#open-login button[type=submit]');
 await page.waitForSelector('[data-recovery-continue]');
 await page.click('[data-recovery-continue]');
 await wait(()=>document.querySelector("#read-count")?.textContent==="1 / 11");
 await wait(()=>document.querySelector("#read-sheet img")?.naturalWidth>0);
 assert(await page.$eval("#read-sheet",e=>e.textContent.includes("Sejal Mehta")));
 await page.click("#read-next");
 await wait(()=>document.querySelector("#read-status")?.textContent.includes("Đã lưu trang 2"));
 await page.reload({waitUntil:"domcontentloaded"});
 await wait(()=>document.querySelector("#read-count")?.textContent==="2 / 11");
 await shot("16-doc-sach","#open-reader");
 await go("/app");
 await page.waitForSelector(".open-loan");
 await shot("17-dang-muon");
 await page.click(".open-account-actions button");
 await wait(()=>document.querySelector("#open-account").textContent.includes("Đã trả"));
 await shot("18-lich-su");
});
await scenario("Hỏi đáp mở đóng, trợ giúp và giảm chuyển động",async()=>{
 await go("/huong-dan/cau-hoi-thuong-gap");
 await page.click(".school-faq summary");
 assert(await page.$eval(".school-faq",e=>e.open));
 await page.click("#school-help-toggle");
 assert(await page.$eval("#school-help-panel",e=>!e.hidden));
 await page.keyboard.press("Escape");
 assert(await page.$eval("#school-help-panel",e=>e.hidden));
});
await scenario("Trang chủ và trang con trên điện thoại không tràn ngang",async()=>{
 await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 for(const [path,name] of [["/","19-dien-thoai"],["/gioi-thieu","20-gioi-thieu-mobile"],["/huong-dan","21-huong-dan-mobile"],["/tra-cuu-truc-tuyen","22-tra-cuu-mobile"],["/doc-sach/17727","23-doc-mobile"]]){
  await go(path);
  if(path.startsWith("/doc")) await wait(()=>document.querySelector("#read-count")?.textContent);
  await page.evaluate(async()=>{await document.fonts.ready;await Promise.race([Promise.allSettled([...document.images].filter(i=>i.getBoundingClientRect().top<844).map(i=>i.decode())),new Promise(r=>setTimeout(r,4000))]);});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),path+" "+JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll("body *")].filter(e=>e.getBoundingClientRect().right>innerWidth+.5).slice(0,8).map(e=>[e.tagName,e.id,e.className,e.getBoundingClientRect().right]))));
  await shot(name);
 }
});
}finally{
 await browser.close();
 await writeFile(output+"/checks.json",JSON.stringify({results,errors},null,2));
}
console.log(JSON.stringify({failed:results.filter(x=>x.status!=="passed"),errors}));
if(results.some(x=>x.status!=="passed")||errors.length)process.exitCode=1;
