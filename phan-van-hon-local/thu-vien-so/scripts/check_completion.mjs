import assert from "node:assert/strict";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";

const base=process.env.LIBRARY_QA_ORIGIN||"http://127.0.0.1:5174";
const root="D:/DICH/phan-van-hon-local/thu-vien-so";
const output=root+"/evidence/completion-2026-11-24";
await mkdir(output,{recursive:true});
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true,args:["--autoplay-policy=no-user-gesture-required"]});
const page=await browser.newPage();
await page.setViewport({width:1440,height:1000});
page.setDefaultTimeout(18000);
const errors=[],results=[];
page.on("pageerror",error=>errors.push(error.message));
const go=async path=>assert.equal((await page.goto(base+path,{waitUntil:"domcontentloaded"})).status(),200,path);
const wait=(fn,...args)=>page.waitForFunction(fn,{timeout:18000},...args);
const fill=async(selector,value)=>{await page.$eval(selector,e=>e.value="");await page.type(selector,value);};
async function shot(name){
 await page.evaluate(async()=>{document.querySelectorAll("img").forEach(i=>i.loading="eager");await Promise.race([Promise.allSettled([...document.images].map(i=>i.decode())),new Promise(r=>setTimeout(r,5000))]);await document.fonts.ready;});
 await page.screenshot({path:output+"/"+name+".jpg",quality:85,fullPage:true});
}
async function scenario(name,fn){try{await fn();results.push({name,passed:true});}catch(error){results.push({name,passed:false,error:String(error)});await page.screenshot({path:output+"/failure-"+results.length+".jpg"}).catch(()=>{});}console.log(JSON.stringify(results.at(-1)));}
const account="ui_"+Date.now().toString(36),first="Thu-vien-moi-2026!",second="Thu-vien-doi-2026!",third="Thu-vien-khoi-phuc-2026!";
let recovery="";
const request=(path,method="GET",body)=>page.evaluate(async(path,method,body)=>{
 const r=await fetch("/api/library"+path,{method,headers:body?{"Content-Type":"application/json"}:{},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()};
},path,method,body);
try{
await scenario("Đăng ký, lưu mã dự phòng, mượn và đọc thực tế",async()=>{
 await go("/sach/17727");await page.click("[data-borrow]");await page.waitForSelector("#open-login");await page.click("#open-register");
 await fill("[name=username]",account);await fill("[name=password]",first);await page.click("#open-login button[type=submit]");
 await page.waitForSelector("[data-recovery-continue]");recovery=await page.$eval(".school-recovery-code",e=>e.textContent);assert.match(recovery,/^PVH-/);
 // Keep secrets out of screenshots; only the closed dialog is captured.
 await page.click("[data-recovery-continue]");await wait(()=>document.querySelector("#read-count")?.textContent==="1 / 11");
 await wait(()=>document.querySelector("#read-sheet img")?.naturalWidth>0);await shot("01-doc-sach");
});
await scenario("Đổi mật khẩu và khôi phục một lần qua giao diện",async()=>{
 await go("/tai-khoan/bao-mat");await page.waitForSelector("#change-password-form button:not([disabled])");
 await fill("#change-password-form [name=currentPassword]",first);await fill("#change-password-form [name=newPassword]",second);await page.click("#change-password-form button[type=submit]");
 await wait(()=>document.querySelector("#change-password-form [role=status]")?.textContent.includes("Đã đổi"));await shot("02-bao-mat");
 await fill("#recovery-code-form [name=currentPassword]",second);await page.click("#recovery-code-form button[type=submit]");
 await page.waitForSelector("[data-recovery-continue]");recovery=await page.$eval(".school-recovery-code",e=>e.textContent);await page.click("[data-recovery-continue]");
 await request("/logout","POST");await go("/quen-mat-khau");
 await fill("[name=username]",account);await fill("[name=recoveryCode]",recovery);await fill("[name=newPassword]",third);await page.click("#reset-password-form button[type=submit]");
 await wait(()=>document.querySelector("#reset-password-form [role=status]")?.textContent.includes("Đã đặt lại"));await shot("03-khoi-phuc");
 const again=await request("/reset-password","POST",{username:account,recoveryCode:recovery,newPassword:first});assert.equal(again.status,401);
 await go("/app/login");await fill("[name=username]",account);await fill("[name=password]",third);await page.click("#open-login button[type=submit]");
 await wait(name=>document.querySelector("#open-account")?.textContent.includes(name),account);
});
await scenario("Chặn quyền quản trị và đường dẫn tệp riêng tư",async()=>{
 assert.equal((await request("/admin/summary")).status,403);await go("/quan-tri");
 await wait(()=>document.querySelector("#admin-library")?.textContent.includes("dành cho tài khoản quản trị"));
 for(const path of ["/data/qa-completion-admin-access.txt","/data/library.sqlite","/library_accounts.py"]){const r=await fetch(base+path);assert.equal(r.status,404,path);}
 await request("/logout","POST");assert.equal((await request("/admin/users")).status,401);
});
await scenario("Quản trị: tổng quan, tìm tài khoản, phiếu mượn, liên hệ, đồng bộ",async()=>{
 const privateText=await readFile(root+"/data/qa-completion-admin-access.txt","utf8");
 const username=privateText.match(/Tên đăng nhập: (.*)/)[1].trim();const password=privateText.match(/Mật khẩu khởi tạo: (.*)/)[1].trim();
 await go("/app/login?next=/quan-tri");await fill("[name=username]",username);await fill("[name=password]",password);await page.click("#open-login button[type=submit]");
 await wait(()=>document.querySelectorAll(".admin-stat").length===5);assert.equal(await page.$eval(".admin-stat strong",e=>e.textContent),"190");await shot("04-quan-tri");
 await page.click('[data-admin-tab="users"]');await page.waitForSelector('.admin-panel [aria-label="Tên tài khoản"]');await fill('.admin-panel [aria-label="Tên tài khoản"]',account);await page.click('.admin-panel form button[type=submit]');
 await wait(name=>document.querySelector(".admin-table tbody")?.rows.length===1&&document.querySelector(".admin-table tbody")?.textContent.includes(name),account);await shot("05-tai-khoan");
 await page.click(".admin-table tbody button");await page.waitForSelector("dialog[open]");await fill("dialog input[name=currentPassword]",password);await page.click("dialog button[type=submit]");
 await wait(()=>document.querySelector("dialog .school-recovery-code")?.textContent.startsWith("PVH-"));await page.evaluate(()=>document.querySelector("dialog").close());
 await page.click('[data-admin-tab="loans"]');await page.waitForSelector(".admin-panel select");await page.select(".admin-panel select","active");
 await wait(()=>document.querySelector(".admin-table tbody")?.textContent.includes("Hổ"));
 const returned=await page.evaluate(name=>{const row=[...document.querySelectorAll(".admin-table tbody tr")].find(r=>r.cells[0].textContent===name);if(!row)return false;row.querySelector("button").click();return true;},account);assert(returned);
 await wait(()=>document.querySelector("#admin-library > [role=status]")?.textContent.includes("Đã ghi nhận"));await shot("06-phieu-muon");
 await page.click('[data-admin-tab="contact"]');await page.waitForSelector("#admin-contact-form");assert((await page.$eval("[name=address]",e=>e.value)).includes("38ha"));
 await page.click("#admin-contact-form button[type=submit]");await wait(()=>document.querySelector("#admin-library > [role=status]")?.textContent.includes("Đã lưu"));await shot("07-thong-tin-truong");
 await page.click('[data-admin-tab="summary"]');await page.waitForSelector(".admin-stat");await page.click(".admin-panel > button");
 await wait(()=>document.querySelector("#admin-library > [role=status]")?.textContent.includes("Đã bắt đầu"));
});
await scenario("Học liệu: tám bìa thật, lọc môn, chi tiết và PDF có byte-range",async()=>{
 await go("/tai-lieu-thpt");assert.equal(await page.$$eval(".school-resource-card",es=>es.length),8);await shot("08-hoc-lieu-thpt");
 assert.equal(await page.$$eval(".school-resource-card img",es=>es.filter(i=>i.complete&&i.naturalWidth>0).length),8);
 await page.select("[name=mon]","Toán");await Promise.all([page.waitForNavigation({waitUntil:"domcontentloaded"}),page.click('form[method="GET"] button[type=submit]')]);assert.equal(await page.$$eval(".school-resource-card",es=>es.length),3);
 await go("/tai-lieu-thpt/introduction-python-programming");assert((await page.$eval(".content",e=>e.textContent)).includes("397 trang"));await shot("09-chi-tiet-hoc-lieu");
 const start=await fetch(base+"/api/resources/introduction-python-programming/pdf",{headers:{Range:"bytes=0-63"}});assert.equal(start.status,206);assert.equal(start.headers.get("content-type"),"application/pdf");assert((await start.text()).startsWith("%PDF-"));
 const end=await fetch(base+"/api/resources/introduction-python-programming/pdf",{headers:{Range:"bytes=-64"}});assert.equal(end.status,206);assert((await end.text()).includes("%%EOF"));
 assert.equal((await fetch(base+"/api/resources/physics/pdf",{headers:{Range:"bytes=999999999-"}})).status,416);
 const download=await fetch(base+"/api/resources/physics/pdf?download=1",{method:"HEAD"});assert.match(download.headers.get("content-disposition"),/attachment/);
 await go("/tai-lieu-thpt/introduction-python-programming/doc");await page.waitForSelector("iframe.school-pdf-reader");
 await new Promise(r=>setTimeout(r,4000));await shot("10-doc-pdf");
});
await scenario("Trang mới trên điện thoại không tràn ngang",async()=>{
 await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 for(const [path,name] of [["/tai-lieu-thpt","11-hoc-lieu-mobile"],["/tai-lieu-thpt/physics/doc","12-pdf-mobile"],["/quan-tri","13-quan-tri-mobile"],["/tai-khoan/bao-mat","14-bao-mat-mobile"]]){
  await go(path);if(path==="/quan-tri")await wait(()=>document.querySelector(".admin-stat"));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),path);await shot(name);
 }
});
}finally{await writeFile(output+"/browser-checks.json",JSON.stringify({results,errors},null,2));await browser.close();}
if(results.some(x=>!x.passed)||errors.length)process.exitCode=1;
