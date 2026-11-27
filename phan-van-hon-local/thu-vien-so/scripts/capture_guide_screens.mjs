import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {execFileSync} from "node:child_process";
import {randomBytes} from "node:crypto";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const root="D:/DICH/phan-van-hon-local/thu-vien-so",out=root+"/public/school/guides";
await mkdir(out,{recursive:true});await mkdir(root+"/evidence/guide-review-2026-11-24",{recursive:true});
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
let account="";
try{
 const page=await browser.newPage();await page.setViewport({width:1200,height:1000});await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
 const go=async path=>assert.equal((await page.goto("http://127.0.0.1:5180"+path,{waitUntil:"networkidle0"})).status(),200);
 const capture=async(selector,name)=>{const element=await page.$(selector);assert(element);await element.screenshot({path:out+"/"+name+".jpg",quality:88});};
 await go("/huong-dan");await page.screenshot({path:root+"/evidence/guide-review-2026-11-24/before.jpg",quality:84,fullPage:true});
 await go("/tra-cuu-truc-tuyen?keyword=H%E1%BB%95");await capture("#searchBooksForm","search");
 await go("/sach/17727");await page.evaluate(async()=>{await Promise.allSettled([...document.images].map(i=>i.decode()));});await capture(".content","borrow");
 await go("/doc-sach/17727");await page.waitForFunction(()=>document.querySelector("#read-count")?.textContent);await page.select("#read-page","2");await page.waitForFunction(()=>document.querySelector("#read-sheet img")?.naturalWidth>0);await capture("#open-reader","reader");
 account="guidecapture_"+randomBytes(5).toString("hex");
 const password=randomBytes(24).toString("base64url");
 const register=await page.evaluate(async(username,password)=>{const r=await fetch("/api/library/register",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username,password})});return r.status;},account,password);assert.equal(register,201);
 await page.evaluate(async()=>{const r=await fetch("/api/library/loans",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({postId:17727})});if(!r.ok)throw Error("borrow failed");});
 await go("/app");await page.waitForSelector(".open-loan");await capture(".open-loan","account");
 await page.evaluate(()=>fetch("/api/library/logout",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"}));
 await go("/tai-khoan/bao-mat");await go("/quen-mat-khau");await capture("#reset-password-form","recovery");
 await go("/tai-lieu-thpt/introduction-python-programming/doc");await new Promise(r=>setTimeout(r,1800));await capture("iframe.school-pdf-reader","pdf");
 console.log("Captured six real interface illustrations and the previous guide page.");
}finally{
 await browser.close();
 if(account)execFileSync("D:/DICH/re-toolkit/runtimes/python/Scripts/python.exe",["-c","import sqlite3,sys,re;name=sys.argv[1];assert re.fullmatch(r'guidecapture_[a-f0-9]{10}',name);c=sqlite3.connect('D:/DICH/phan-van-hon-local/thu-vien-so/data/library.sqlite');c.execute('PRAGMA foreign_keys=ON');row=c.execute('SELECT id FROM users WHERE username=?',(name,)).fetchone();\nif row:\n for table in ('sessions','loans','recovery_codes'):c.execute('DELETE FROM '+table+' WHERE user_id=?',(row[0],))\n c.execute('DELETE FROM users WHERE id=? AND username=?',(row[0],name));c.commit()\nc.close()",account]);
}
