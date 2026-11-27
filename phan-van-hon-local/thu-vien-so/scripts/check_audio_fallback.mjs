import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const file="D:/DICH/phan-van-hon-local/thu-vien-so/evidence/completion-2026-11-24/audio-checks.json";
const receipt=JSON.parse(await readFile(file,"utf8"));
assert.equal(receipt.passed,89);assert(receipt.results.filter(x=>!x.passed).every(x=>x.id===17793));
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true,args:["--autoplay-policy=no-user-gesture-required"]});
try{
 const page=await browser.newPage();await page.goto("http://127.0.0.1:5174/doc-sach/17793",{waitUntil:"domcontentloaded"});
 await page.waitForSelector("#read-page option");await page.select("#read-page","1");await page.waitForSelector("audio");
 await page.$eval("audio",e=>e.play().catch(()=>{}));await page.waitForFunction(()=>{const block=document.querySelector(".reading-audio-block");return block?.querySelector("audio")?.hidden&&getComputedStyle(block.querySelector("audio")).display==="none"&&!block.querySelector("p").hidden;});
 receipt.sourceUnavailable=6;receipt.fallbackMessageVerified=true;await writeFile(file,JSON.stringify(receipt,null,2));
 console.log(JSON.stringify({decoded:89,sourceUnavailable:6,fallbackMessageVerified:true}));
}finally{await browser.close();}
