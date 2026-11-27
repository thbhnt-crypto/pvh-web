const librarySource = (() => {
  const origin = "https://content.digitallibrary.io";
  const catalogPath = "/wp-json/content-api/v1/books/vi";
  const hosts = new Set(["content.digitallibrary.io", "digitallibrary.io", "www.digitallibrary.io"]);
  const types = new Map([
    ["emergent-readers", "Mới tập đọc"], ["first-level", "Cấp độ 1"], ["second-level", "Cấp độ 2"],
    ["third-level", "Cấp độ 3"], ["fourth-level", "Cấp độ 4"],
    ...Array.from({length:5},(_,i)=>["level-"+(i+1),"Cấp độ "+(i+1)]),
  ]);
  const names = {amp:"&",quot:'"',apos:"'",lt:"<",gt:">",nbsp:" ",ndash:"–",mdash:"—",hellip:"…",copy:"©",ldquo:"“",rdquo:"”",lsquo:"‘",rsquo:"’"};

  function text(value, limit = 1200) {
    return String(value ?? "").replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
      .replace(/<br\s*\/?\s*>|<\/(?:p|div|h[1-6]|li|tr|blockquote)>/gi,"\n")
      .replace(/<[^>]*>/g, "").replace(/&(#[xX][\da-fA-F]+|#\d+|[A-Za-z]+);/g,(all,entity)=>{
        if (!entity.startsWith("#")) return names[entity] ?? all;
        const hex = entity[1].toLowerCase() === "x";
        const code = parseInt(entity.slice(hex ? 2 : 1),hex ? 16 : 10);
        return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
      }).replace(/[ \t\u00a0]+/g," ").replace(/\s*\n[ \t]*\n[\s\n]*/g,"\n\n").trim().normalize("NFC").slice(0,limit);
  }

  function address(value, pattern) {
    if (!value) return "";
    try {
      const url = new URL(value,origin);
      if (url.protocol !== "https:" || !hosts.has(url.hostname) || url.username || url.password || url.port || !pattern.test(url.pathname)) return "";
      url.hash = "";
      return url.href;
    } catch { return ""; }
  }

  const imagePath = /^\/wp-content\/uploads\/[^?#]+\.(?:jpe?g|png|gif|webp|avif)$/i;
  const bookPath = /^\/(?:vi\/)?book\/[^/]+\/?$/i;
  const languages = (item) => Array.isArray(item.language) && item.language.some((entry)=>entry.slug==="vi");
  const licenseName = "CC BY 4.0";
  const licenseUrl = "https://creativecommons.org/licenses/by/4.0/";

  function normalize(raw) {
    if (!Array.isArray(raw?.books)) throw new Error("Danh mục GDL không hợp lệ");
    const books = new Map();
    for (const item of raw.books) {
      if (!item || !languages(item) || !item.license?.length || !item.license.every(({slug})=>slug==="cc-by-4-0")) continue;
      const h5pId = Number(item.h5pId);
      const postId = Number(item.postId);
      const title = text(item.title,240);
      const source = address(item.postLink,bookPath);
      if (item.h5pLibrary?.name !== "H5P.InteractiveBookSimple" || !Number.isSafeInteger(h5pId) || h5pId<=0 ||
          !Number.isSafeInteger(postId) || postId<=0 || !source || !title) continue;
      const topic = (item.topic || []).find((term)=>types.has(term.slug)) || (item.topic || []).find((term)=>term.slug !== "library-books");
      books.set(postId,{
        postId, h5pId, source, title, bookId:text(item.bookId,60), description:text(item.description,600),
        level:topic ? types.get(topic.slug) || text(topic.name,55) : "",
        cover:address(item.thumbnail,imagePath), publisher:text(item.publisher,120),
        epub:address(item.epubUrl,/^\/(?:wp-json\/epub-generator\/v1\/book\/\d+|wp-content\/uploads\/[^?#]+\.epub)\/?$/i),
        licenseName, licenseUrl, updated:text(item.lastChanged,40),
      });
    }
    return [...books.values()];
  }

  async function get(path,maxBytes) {
    let target = new URL(path,origin);
    const signal = AbortSignal.timeout(6500);
    for (let attempt=0;attempt<3;attempt++) {
      const response = await fetch(target,{headers:{accept:"application/json"},redirect:"manual",signal});
      if ([301,302,303,307,308].includes(response.status)) {
        const next = response.headers.get("location");
        if (response.body) await response.body.cancel();
        if (!next) throw new Error("Chuyển hướng GDL rỗng");
        const url = new URL(next,target);
        if (url.protocol!=="https:" || !hosts.has(url.hostname) || url.pathname!==target.pathname ||
            url.username || url.password || url.port || url.search!==target.search) throw new Error("Chuyển hướng GDL không hợp lệ");
        target=url;
        continue;
      }
      if (!response.ok || !response.body || !response.headers.get("content-type")?.includes("json") ||
          Number(response.headers.get("content-length") || 0)>maxBytes) {
        if (response.body) await response.body.cancel();
        throw new Error("GDL trả dữ liệu không hợp lệ");
      }
      const reader=response.body.getReader();
      const decoder=new TextDecoder();
      let size=0;
      let value="";
      try {
        for (;;) {
          const {done,value:chunk}=await reader.read();
          if (done) break;
          size+=chunk.byteLength;
          if (size>maxBytes) {
            await reader.cancel();
            throw new Error("Dữ liệu GDL vượt giới hạn");
          }
          value+=decoder.decode(chunk,{stream:true});
        }
      } finally { reader.releaseLock(); }
      return JSON.parse(value+decoder.decode());
    }
    throw new Error("GDL chuyển hướng quá nhiều");
  }

  function image(h5pId, file) {
    if (typeof file !== "string" || !/^images\/[A-Za-z0-9_.%+-]+\.(?:jpe?g|png|gif|webp|avif)$/i.test(file)) return "";
    return address("/wp-content/uploads/h5p/content/"+h5pId+"/"+file,imagePath);
  }

  function blocks(entries, book, depth=0) {
    if (!Array.isArray(entries) || depth>8) return [];
    return entries.slice(0,75).flatMap((entry)=>{
      const item=entry?.content || entry;
      const params=item?.params;
      if (!params) return [];
      const type=String(item.library || "").split(" ")[0];
      if (type==="H5P.Image") {
        const src=image(book.h5pId,params.file?.path);
        if (!src) return [];
        const alt=text(params.alt || params.title,240);
        const credits=text(params.file?.copyright?.author || item.metadata?.authors?.map((author)=>author.name).join(", "),240);
        return [{type:"image",src,alt,...(credits?{credits}:{})}];
      }
      if (type==="H5P.AdvancedText" || type==="H5P.Text") {
        const value=text(params.text,9000);
        return value ? [{type:"text",value}] : [];
      }
      return blocks(params.content,book,depth+1);
    });
  }

  function reader(raw,book) {
    if (!raw || Number(raw.id)!==book.h5pId) throw new Error("Nội dung GDL không khớp");
    const data = typeof raw.params==="string" ? JSON.parse(raw.params) : raw.params;
    if (!Array.isArray(data?.chapters)) throw new Error("Sách chưa có cấu trúc đọc");
    const pages=data.chapters.slice(0,240).flatMap((chapter,index)=>{
      const content=blocks(chapter?.params?.content,book);
      return content.length ? [{title:text(chapter?.metadata?.title,90),position:index,blocks:content}] : [];
    });
    if (!pages.length) throw new Error("Sách chưa có trang đọc");
    const credits=(Array.isArray(data.bookCover?.contributors)?data.bookCover.contributors:[])
      .slice(0,16).flatMap(({name,type})=>name ? [{name:text(name,120),role:text(type,60)}] : []);
    return {pages,credits,publisher:text(data.bookCover?.publisher,100) || book.publisher};
  }

  return {
    normalize, reader,
    async catalog() { return normalize(await get(catalogPath,2_600_000)); },
    async content(book) { return reader(await get("/wp-json/content-api/v1/h5p/"+book.h5pId,1_400_000),book); },
  };
})();
