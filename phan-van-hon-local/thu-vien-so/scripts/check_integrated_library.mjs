import assert from "node:assert/strict";
import {mkdir,writeFile,readFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const root="D:/DICH/phan-van-hon-local/thu-vien-so",base="http://127.0.0.1:8800",mount="/thu-vien-so",out=root+"/evidence/integrated-2026-11-24";await mkdir(out,{recursive:true});
let ready=false;for(let attempt=0;attempt<30;attempt++){try{const r=await fetch(base+"/",{signal:AbortSignal.timeout(1500)});await r.body?.cancel();if(r.status===200){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,300));}assert(ready,"Integrated preview did not start");
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
const page=await browser.newPage(),checks=[],errors=[],badAssets=[];let account="",completed=false;
page.on("pageerror",e=>errors.push(e.message));page.on("response",r=>{const expected=r.status()===401&&r.url().endsWith("/api/library/loans");if(r.url().startsWith(base+mount)&&r.status()>=400&&!r.url().includes("/media/")&&!expected)badAssets.push({url:r.url(),status:r.status()});});
const go=async path=>assert.equal((await page.goto(base+path,{waitUntil:"networkidle0"})).status(),200,path);
const wait=(fn,...args)=>page.waitForFunction(fn,{timeout:25000},...args);
async function shot(name){await page.evaluate(async()=>{document.querySelectorAll("img").forEach(i=>i.loading="eager");await Promise.race([Promise.allSettled([...document.images].map(i=>i.decode())),new Promise(r=>setTimeout(r,4000))]);for(let y=0;y<Math.min(document.body.scrollHeight,14000);y+=750){scrollTo(0,y);await new Promise(r=>setTimeout(r,35));}scrollTo(0,0);await new Promise(r=>setTimeout(r,900));});await page.screenshot({path:out+"/"+name+".jpg",fullPage:true,quality:85});}
try{
 await page.setViewport({width:1440,height:1000});await go("/");assert(await page.$('a[data-category="library"]'));await page.click('a[data-category="library"]');await wait(()=>location.pathname==="/thu-vien-so/");await wait(()=>document.querySelector(".school-book-name"));await shot("01-thu-vien-trong-cong-truong");assert(await page.$('.library-portal-return[href="/"]'));assert.equal(await page.$$eval('.book-block__item a[href^="/thu-vien-so/sach-giao-khoa/"]',es=>es.length),16);checks.push("Menu Thư viện số mở giao diện mới cùng origin, có liên kết về cổng trường");
 for (let attempt = 0; attempt < 2; attempt++) {
   await page.click('.library-portal-return[href="/"]');
   await wait(() => location.pathname === "/" && document.querySelector(".main-nav"));
   const historyLength = await page.evaluate(() => history.length);
   await page.click('.main-nav a[data-category="library"]');
   await wait(() => location.pathname === "/thu-vien-so/" && document.querySelector(".school-book-name"));
   assert.equal(await page.evaluate(() => history.length), historyLength + 1);
   await page.goBack({waitUntil:"domcontentloaded"});
   assert.equal(new URL(page.url()).pathname, "/");
   await page.goForward({waitUntil:"domcontentloaded"});
   await wait(() => location.pathname === "/thu-vien-so/" && document.querySelector(".school-book-name"));
 }
 assert.equal((await page.reload({waitUntil:"domcontentloaded"})).status(), 200);
 await wait(() => document.querySelector(".school-book-name"));
 for (const [oldPath, newPath] of [
   [mount, mount + "/"],
   [mount + "/tai-khoan", mount + "/app"],
   [mount + "/dang-nhap?tiep=%2Fthu-vien-so%2Fdoc%2F17727", mount + "/app/login?next=%2Fdoc-sach%2F17727"],
   [mount + "/doc/17727", mount + "/doc-sach/17727"],
 ]) {
   const redirect = await fetch(base + oldPath, {redirect:"manual"});
   assert.equal(redirect.status, 302, oldPath);
   assert.equal(redirect.headers.get("location"), newPath);
 }
 await go(mount + "/dang-nhap?tao=1");
 assert.equal(await page.$eval('#open-login button[type="submit"]', button => button.textContent), "Đăng ký tài khoản");
 for (const asset of ["/library.js", "/library.css"]) {
   assert.equal((await fetch(base + asset)).status, 404);
 }
 checks.push("Mở lại nhiều lần, quay lại, đi tới và tải lại đều giữ thư viện mới; link cũ chuyển hướng");
 await go(mount+"/sach-giao-khoa?grade=12");await page.waitForSelector(".textbook-card");await page.click(".textbook-card");await page.waitForSelector(".textbook-detail-copy h1");const read=await page.$eval('.textbook-detail-copy .btn',e=>e.getAttribute("href"));assert(read.startsWith(mount+"/sach-giao-khoa/"));await page.click('.textbook-detail-copy .btn');await wait(()=>document.querySelector("#textbook-page-image")?.naturalWidth>0&&!document.querySelector("#textbook-page-image").hidden);await shot("02-doc-sgk");checks.push("Danh mục → chi tiết → đọc sách giáo khoa lớp 12 qua API cùng origin");
 await go(mount+"/sach/17727");await page.click("[data-borrow]");await page.waitForSelector("#open-login");await page.click("#open-register");account="integrated_"+Date.now().toString(36);await page.type("[name=username]",account);await page.type("[name=password]","Thuvien-tichhop-2026!");await page.click("#open-login button[type=submit]");await page.waitForSelector("[data-recovery-continue]");await page.click("[data-recovery-continue]");await wait(()=>document.querySelector("#read-count")?.textContent==="1 / 11");await wait(()=>document.querySelector("#read-sheet img")?.naturalWidth>0);
 await page.click("#read-next");await wait(()=>document.querySelector("#read-status")?.textContent.includes("Đã lưu trang 2"));await page.reload({waitUntil:"networkidle0"});await wait(()=>document.querySelector("#read-count")?.textContent==="2 / 11");await go(mount+"/app");await page.waitForSelector(".open-loan");await shot("03-tai-khoan-va-phieu");await page.click(".open-account-actions button");await wait(()=>document.querySelector("#open-account")?.textContent.includes("Đã trả"));checks.push("Đăng ký → lưu mã → tiếp tục mượn → đọc/lưu → tải lại → trả: cookie và trang con đúng tiền tố");
 await go(mount+"/huong-dan");await page.click('[data-guide-step="2"]');assert(await page.$eval("#guide-panel-2",e=>!e.hidden));await page.type("#guide-search","mat khau");assert.equal(await page.$$eval("[data-guide-topic]",es=>es.filter(e=>!e.hidden).length),1);await page.$eval("#guide-search",e=>{e.value="";e.dispatchEvent(new Event("input"));});await shot("04-huong-dan");await page.click('a[data-guide-topic][href$="/tai-khoan"]');await page.waitForSelector(".guide-article-main h1");checks.push("Hướng dẫn tương tác, tìm kiếm không dấu và các bài chi tiết hoạt động sau khi gộp");
 await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});for(const [path,name] of [[mount+"/","05-mobile-home"],[mount+"/huong-dan","06-mobile-guide"],[mount+"/sach-giao-khoa","07-mobile-sgk"]]){await go(path);if(path.endsWith("sach-giao-khoa"))await page.waitForSelector(".textbook-card");assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path);await shot(name);}checks.push("Ba trang chính thư viện trên điện thoại không tràn ngang");
 const pdf=await fetch(base+mount+"/api/resources/introduction-python-programming/pdf",{headers:{Range:"bytes=0-63"}});assert.equal(pdf.status,206);assert((await pdf.text()).startsWith("%PDF-"));checks.push("PDF truyền byte-range qua bản gộp, không tải cả kho");
 await page.evaluate(()=>fetch("/thu-vien-so/api/library/logout",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"}));
 const credentials=await readFile(root+"/data/library-admin-access.txt","utf8"),username=credentials.match(/Tên đăng nhập: (.*)/)[1].trim(),password=credentials.match(/Mật khẩu khởi tạo: (.*)/)[1].trim();
 await page.setViewport({width:1440,height:1000});await go(mount+"/app/login?next=/quan-tri");await page.type("[name=username]",username);await page.type("[name=password]",password);await page.click("#open-login button[type=submit]");await wait(()=>document.querySelectorAll(".admin-stat").length===6);assert((await page.$eval(".admin-grid",e=>e.textContent)).includes("219"));await shot("08-quan-tri");await page.click('[data-admin-tab="contact"]');await page.waitForSelector("#admin-contact-form");assert((await page.$eval("[name=address]",e=>e.value)).includes("38ha"));await page.evaluate(()=>fetch("/thu-vien-so/api/library/logout",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"}));checks.push("Đăng nhập quản trị, thống kê 219 SGK và thông tin trường hoạt động trên bản gộp");
 assert.equal((await fetch(base+mount+"/api/library/login",{method:"POST",headers:{Origin:"https://example.com","Content-Type":"application/json"},body:"{}"})).status,403);checks.push("Từ chối yêu cầu đăng nhập có Origin bên ngoài");
 await go(mount+"/");await page.click('.library-portal-return[href="/"]');await wait(()=>location.pathname==="/"&&document.querySelector(".main-nav"));await shot("00-trang-chinh");checks.push("Liên kết Cổng trường đưa người đọc về trang chính");
 assert.deepEqual(errors,[]);assert.deepEqual(badAssets,[]);completed=true;console.log(JSON.stringify({passed:true,checks,errors,badAssets}));
}finally{
 await writeFile(out+"/checks.json",JSON.stringify({passed:completed,checks,errors,badAssets},null,2));await browser.close();
 if(account)execFileSync("D:/DICH/re-toolkit/runtimes/python/Scripts/python.exe",["-c","import sqlite3,sys,re;n=sys.argv[1];assert re.fullmatch(r'integrated_[a-z0-9]+',n);c=sqlite3.connect('D:/DICH/phan-van-hon-local/thu-vien-so/data/library.sqlite');c.execute('PRAGMA foreign_keys=ON');r=c.execute('SELECT id FROM users WHERE username=?',(n,)).fetchone();\nif r:\n for t in ('sessions','loans','recovery_codes'):c.execute('DELETE FROM '+t+' WHERE user_id=?',(r[0],))\n c.execute('DELETE FROM users WHERE id=? AND username=?',(r[0],n));c.commit()\nc.close()",account]);
}
