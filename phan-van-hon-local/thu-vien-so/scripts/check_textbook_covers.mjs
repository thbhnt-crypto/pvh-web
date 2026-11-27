import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const base="http://127.0.0.1:5180",books=new Map();for(const grade of [10,11,12])for(const collection of ["thong-nhat","khac"]){const data=await(await fetch(base+"/api/textbooks/catalog?grade="+grade+"&collection="+collection)).json();for(const b of data.books)books.set(b.id,b);}
assert.equal(books.size,219);
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
const results=[];
try{const page=await browser.newPage();await page.goto(base+"/sach-giao-khoa",{waitUntil:"networkidle0"});const rows=[...books.values()];for(let offset=0;offset<rows.length;offset+=4){const batch=await page.evaluate(async books=>Promise.all(books.map(b=>new Promise(resolve=>{const img=new Image();const timer=setTimeout(()=>resolve({id:b.id,title:b.title,valid:false,error:"timeout"}),15000);img.onload=()=>{clearTimeout(timer);resolve({id:b.id,title:b.title,valid:img.naturalWidth>0,width:img.naturalWidth,height:img.naturalHeight});};img.onerror=()=>{clearTimeout(timer);resolve({id:b.id,title:b.title,valid:false,error:"image unavailable"});};img.referrerPolicy="no-referrer";img.src=b.cover;}))),rows.slice(offset,offset+4));results.push(...batch);if(results.length%40===0||results.length===219)console.log(JSON.stringify({checked:results.length,valid:results.filter(x=>x.valid).length}));await new Promise(r=>setTimeout(r,80));}
 await writeFile("D:/DICH/phan-van-hon-local/thu-vien-so/evidence/textbooks-2026-11-24/covers-219.json",JSON.stringify({checked:results.length,valid:results.filter(x=>x.valid).length,bookContentsFetched:false,results},null,2));assert(results.every(x=>x.valid));
}finally{await browser.close();}
