import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const origin=process.env.LIBRARY_QA_ORIGIN||"http://127.0.0.1:5174";
const out="D:/DICH/phan-van-hon-local/thu-vien-so/evidence/full-api-2026-11-24";
await mkdir(out,{recursive:true});
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
const page=await browser.newPage();
page.setDefaultTimeout(22000);
await page.setViewport({width:1440,height:1000});
const errors=[];page.on("pageerror",e=>errors.push(e.message));
const check=[];
const wait=(fn,...args)=>page.waitForFunction(fn,{timeout:25000},...args);
const go=async path=>assert.equal((await page.goto(origin+path,{waitUntil:"domcontentloaded"})).status(),200);
const shot=async name=>{
 await new Promise(r=>setTimeout(r,850));
 await page.screenshot({path:out+"/"+name+".jpg",quality:82});
};
try {
await go("/tra-cuu-truc-tuyen");
assert.match(await page.$eval(".open-result-count",e=>e.textContent),/190 sách/);
await shot("01-day-du-190-sach");
await page.type("[name=keyword]","Ong Mật");
await page.click("#searchBooksForm button[type=submit]");
await wait(()=>document.querySelector(".book-item h3 a")?.textContent.includes("Ong Mật"));
await page.click(".book-item h3 a");
await page.waitForSelector("[data-download-epub]");
assert.match(await page.$eval(".open-credits",e=>e.textContent),/CC BY-NC 4.0/);
await shot("02-giay-phep-nc");
await page.click('[data-download-epub]');
await wait(()=>document.querySelector(".open-feedback")?.textContent.includes("Đã tải tệp EPUB"));
await shot("03-tai-epub");
check.push("190 đầu sách, tìm kiếm API và tải EPUB cho sách nguồn không có EPUB");
await go("/doc-sach/43445");
await wait(()=>document.querySelector("#read-count")?.textContent);
await page.click("#read-next");
await wait(()=>document.querySelector("audio.reading-audio"));
await page.$eval("audio",audio=>{audio.preload="metadata";audio.load();});
await wait(()=>document.querySelector("audio")?.readyState>=1);
assert(await page.$eval("audio",e=>e.controls&&e.duration>0));
await shot("04-doc-dinh-dang-curious-co-am-thanh");
check.push("Trình đọc CuriousReader hiển thị chữ, ảnh và nạp được metadata âm thanh");
for(const id of [43443,17739]){
 await go("/sach/"+id);
 assert.match(await page.$eval(".open-credits",e=>e.textContent),/đối chiếu trong nội dung nguồn/);
}
check.push("Hai giấy phép thiếu ở danh mục đã được đối chiếu trong nội dung nguồn");
await go("/tra-cuu-truc-tuyen?keyword=rùa");
assert((await page.$$eval(".book-item",es=>es.length))>0);
await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
await go("/doc-sach/43445");
await wait(()=>document.querySelector("#read-count")?.textContent);
assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth));
await shot("05-doc-moi-tren-dien-thoai");
check.push("Định dạng sách mới trên điện thoại không tràn ngang");
assert.deepEqual(errors,[]);
console.log(JSON.stringify({passed:true,check,errors}));
}finally{
 await writeFile(out+"/browser-checks.json",JSON.stringify({check,errors},null,2));
 await browser.close();
}
