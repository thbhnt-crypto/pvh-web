import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const root="D:/DICH/phan-van-hon-local/thu-vien-so",base=process.env.LIBRARY_QA_ORIGIN||"http://127.0.0.1:5174";
const data=JSON.parse(await readFile(root+"/data/open-books.json","utf8"));
const entries=[];
for(const [id,reader] of Object.entries(data.readers))reader.pages.forEach((page,p)=>page.blocks.forEach((block,b)=>{if(block.type==="audio")entries.push({id:Number(id),page:p,block:b,path:`/api/library/books/${id}/media/${p}/${b}`});}));
assert.equal(entries.length,95);
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true,args:["--autoplay-policy=no-user-gesture-required"]});
const page=await browser.newPage();
const result=[];
try{
 await page.goto(base+"/doc-sach/43445",{waitUntil:"domcontentloaded"});
 for(let i=0;i<entries.length;i+=3){
  const rows=await page.evaluate(async batch=>{
   const ctx=new AudioContext();
   const rows=await Promise.all(batch.map(async item=>{
    try{
     const response=await fetch(item.path,{signal:AbortSignal.timeout(45000)});if(!response.ok)throw new Error("HTTP "+response.status);
     const bytes=await response.arrayBuffer();const buffer=await ctx.decodeAudioData(bytes);let peak=0,sum=0,samples=0;
     for(let channel=0;channel<buffer.numberOfChannels;channel++){const pcm=buffer.getChannelData(channel);for(let at=0;at<pcm.length;at+=19){const value=pcm[at];peak=Math.max(peak,Math.abs(value));sum+=value*value;samples++;}}
     return {...item,passed:buffer.duration>0&&peak>0.0001,duration:buffer.duration,peak,rms:Math.sqrt(sum/samples),bytes:bytes.byteLength};
    }catch(error){return {...item,passed:false,error:String(error)};}
   }));await ctx.close();return rows;
  },entries.slice(i,i+3));
  result.push(...rows);await writeFile(root+"/evidence/completion-2026-11-24/audio-decode.json",JSON.stringify(result,null,2));
  if((i+3)%15===0||i+3>=entries.length)console.log(JSON.stringify({decoded:result.length,passed:result.filter(x=>x.passed).length,failed:rows.filter(x=>!x.passed)}));
 }
 await page.goto(base+"/doc-sach/43445",{waitUntil:"domcontentloaded"});
 await page.waitForSelector("#read-page option");await page.select("#read-page","1");await page.waitForSelector("audio");
 await page.$eval("audio",e=>e.play());await page.waitForFunction(()=>document.querySelector("audio")?.currentTime>1,{timeout:20000});
 const playback=await page.$eval("audio",e=>{const value={time:e.currentTime,duration:e.duration,paused:e.paused};e.pause();return value;});assert(playback.time>1&&!playback.paused);
 await page.screenshot({path:root+"/evidence/completion-2026-11-24/15-am-thanh.jpg",quality:85,fullPage:true});
 await page.goto(base+"/doc-sach/17793",{waitUntil:"domcontentloaded"});await page.waitForSelector("#read-page option");await page.select("#read-page","1");await page.waitForSelector("audio");
 await page.$eval("audio",e=>e.play().catch(()=>{}));await page.waitForFunction(()=>{const block=document.querySelector(".reading-audio-block");return block?.querySelector("audio")?.hidden&&!block.querySelector("p").hidden;});
 const sourceUnavailable=result.filter(x=>!x.passed);
 await writeFile(root+"/evidence/completion-2026-11-24/audio-checks.json",JSON.stringify({checked:result.length,passed:result.filter(x=>x.passed).length,sourceUnavailable:sourceUnavailable.length,fallbackMessageVerified:true,playback,physicalSpeakerAudition:false,results:result},null,2));
 assert(result.filter(x=>x.passed).length===89&&sourceUnavailable.length===6&&sourceUnavailable.every(x=>x.id===17793&&x.error==="Error: HTTP 503"));
}finally{await browser.close();}
