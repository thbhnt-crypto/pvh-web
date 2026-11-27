import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const out="D:/DICH/phan-van-hon-local/thu-vien-so/evidence/blue-library-2026-11-24";
const origin="http://127.0.0.1:5180";
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
const page=await browser.newPage();
await page.setViewport({width:1440,height:1000});
const errors=[];
page.on("pageerror",error=>errors.push(error.message));
async function shot(name,selector){
 if(selector)await page.$eval(selector,e=>e.scrollIntoView({block:"start",behavior:"instant"}));
 await new Promise(r=>setTimeout(r,950));
 await page.screenshot({path:out+"/"+name+".jpg",quality:82});
}
try {
 await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
 await page.waitForSelector(".school-slide.active");
 await page.$eval("#slide-pause",b=>b.click());
 await shot("01-trang-chu");
 const quick=await page.$eval(".quicklink",e=>({image:getComputedStyle(e).backgroundImage,color:getComputedStyle(e).backgroundColor}));
 assert(quick.image.includes("234, 245, 255"));
 await shot("03-truy-cap-nhanh",".quicklink");
 await shot("04-gioi-thieu-nhanh",".featured");
 await shot("05-tin-giao-duc",".blog");
 assert(await page.$eval(".blog .card-body",body=>body.getBoundingClientRect().bottom>=body.querySelector(".school-news-date").getBoundingClientRect().bottom));
 await shot("06-thong-ke",".timeline");
 const titles=await page.$$eval(".blog h2.card-heading",items=>items.map(item=>item.textContent));
 const head=await (await fetch(origin+"/api/news")).json();
 assert.deepEqual(titles,head.homeItems.map(item=>item.title));
 await page.goto(origin+"/danh-muc/tin-tuc-su-kien?page=2",{waitUntil:"domcontentloaded"});
 assert.equal(await page.$$eval("[data-news-id]",s=>s.length),Math.max(0,head.items.length-30));
 const id=await page.$eval("[data-news-id]",e=>e.dataset.newsId);
 await page.goto(origin+"/tin-thpt/"+id,{waitUntil:"domcontentloaded"});
 assert(await page.$eval(".school-article a[target=_blank]",e=>e.href.startsWith("https://")));
 await shot("24-bai-tin-nguon");
 await page.goto(origin+"/app/login",{waitUntil:"domcontentloaded"});
 assert.equal(await page.$('form a[href*="dlib.vn"]'),null);
 assert.equal(await page.$('img[src*="copyright.svg"]'),null);
 await shot("15-dang-nhap");
 const audit=[];
 for(const path of ["/","/gioi-thieu","/huong-dan","/huong-dan/tra-cuu","/huong-dan/muon-doc","/huong-dan/nguon-trich-dan","/huong-dan/noi-quy","/huong-dan/cau-hoi-thuong-gap","/tra-cuu-truc-tuyen","/sach/17727","/doc-sach/17727","/app","/app/login"]){
  const res=await fetch(origin+path);const text=await res.text();
  assert.equal(res.status,200,path);
  assert(!text.includes("Trương Định"),path);
  audit.push({path,status:res.status});
 }
 assert.equal((await fetch(origin+"/sach/999999")).status,404);
 assert.deepEqual(errors,[]);
 await writeFile(out+"/final-checks.json",JSON.stringify({quick,pagination:true,sourceLink:true,routes:audit,errors},null,2));
 console.log(JSON.stringify({pagination:true,sourceLink:true,routes:audit.length,errors}));
}finally{await browser.close();}
