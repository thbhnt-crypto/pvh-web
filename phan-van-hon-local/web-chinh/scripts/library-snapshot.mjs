import {mkdir,readFile,writeFile} from "node:fs/promises";
const src=await readFile("worker/library-source.js","utf8");
const {default:gdl}=await import("data:text/javascript;base64,"+Buffer.from(src+"\nexport default librarySource;").toString("base64"));
const file="worker/data/library.json";
const previous=JSON.parse(await readFile(file,"utf8").catch(()=>"{}"));
const handoff="handoff/thu-vien-so-2026-11-23/";
let fetchedAt=new Date().toISOString();
let catalog;
try {
  catalog=await gdl.catalog();
  if (!catalog.length) throw new Error("Danh mục rỗng");
} catch {
  catalog=previous.books || gdl.normalize(JSON.parse(await readFile(handoff+"gdl-catalog-vi.json","utf8")));
  fetchedAt=previous.fetchedAt || new Date().toISOString();
}
const readers={};
const prior=new Map((previous.books || []).map(book=>[book.postId,book]));
for (const book of catalog) {
  const version=prior.get(book.postId);
  if (version?.updated===book.updated && version.h5pId===book.h5pId && previous.readers?.[book.postId]) {
    readers[book.postId]=previous.readers[book.postId];
  }
}
const pending=catalog.filter(book=>!readers[book.postId]);
const failures=[];
await Promise.all(Array.from({length:2},async()=>{
  while(pending.length){
    const book=pending.shift();
    try {
      readers[book.postId]=await gdl.content(book).catch(async()=>{
        await new Promise(resolve=>setTimeout(resolve,900));
        return gdl.content(book);
      });
    } catch(error) {
      if (book.h5pId===8024) {
        try { readers[book.postId]=gdl.reader(JSON.parse(await readFile(handoff+"gdl-sample-h5p-8024.json","utf8")),book); }
        catch { failures.push(book.postId); }
      } else {
        failures.push(book.postId);
        console.error(book.postId,error.message);
      }
    }
  }
}));
if (!readers[17727]) throw new Error("Thiếu cuốn mẫu đã kiểm trong bàn giao");
await mkdir("worker/data",{recursive:true});
const books=catalog.map((book)=>({...book,credits:readers[book.postId]?.credits||[]}));
await writeFile(file,JSON.stringify({fetchedAt,books,readers:Object.fromEntries(Object.entries(readers))}));
console.log(JSON.stringify({books:books.length,readers:Object.keys(readers).length,pages:Object.values(readers).reduce((sum,book)=>sum+book.pages.length,0),failures}));
