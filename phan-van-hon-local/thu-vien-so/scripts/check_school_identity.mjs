import assert from "node:assert/strict";
import {writeFile,readFile} from "node:fs/promises";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const base="http://127.0.0.1:5180";
const out="D:/DICH/phan-van-hon-local/thu-vien-so/evidence/blue-library-2026-11-24";
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
const page=await browser.newPage();
const errors=[];
page.on("pageerror",e=>errors.push(e.message));
try {
 await page.setViewport({width:1440,height:1000});
 for (const [path,name] of [["/","01-trang-chu"],["/gioi-thieu","07-gioi-thieu"],["/huong-dan","08-huong-dan"],["/huong-dan/noi-quy","09-noi-quy"],["/huong-dan/cau-hoi-thuong-gap","10-hoi-dap"],["/tra-cuu-truc-tuyen","13-tra-cuu"],["/sach/17727","14-chi-tiet"],["/app/login","15-dang-nhap"]]) {
  assert.equal((await page.goto(base+path,{waitUntil:"domcontentloaded"})).status(),200);
  const body=await page.$eval("body",e=>e.innerText);
  assert(!/Trần Văn Hớn|Trương Định/.test(body),path);
  assert(body.includes("Phan Văn Hớn"),path);
  const logo=await page.$('img[src="/school/logo.jpg"]');
  assert(logo,path);
  await logo.evaluate(img=>img.decode());
  if(path==="/")await page.click("#slide-pause");
  await new Promise(r=>setTimeout(r,1000));
  await page.screenshot({path:out+"/"+name+".jpg",quality:82});
 }
 await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 await page.goto(base,{waitUntil:"domcontentloaded"});
 await new Promise(r=>setTimeout(r,1000));
 assert(await page.$eval(".logo-mb img",e=>e.src.endsWith("/school/logo.jpg")));
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth));
 await page.screenshot({path:out+"/19-dien-thoai.jpg",quality:82});
 const source=JSON.parse(await readFile(out+"/checks.json","utf8"));
 assert(source.results.every(test=>test.status==="passed"));
 assert.deepEqual(errors,[]);
 await writeFile(out+"/identity-checks.json",JSON.stringify({name:"Thư viện Trường THPT Phan Văn Hớn",mainSiteLogo:true,mobile:true,errors},null,2));
 console.log(JSON.stringify({school:"THPT Phan Văn Hớn",logoDesktopAndLogin:true,logoMobile:true,oldNames:false,errors}));
} finally {await browser.close();}
