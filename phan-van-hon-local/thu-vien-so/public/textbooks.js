/* Publisher metadata arrives as JSON; only the displayed page image is requested. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const make = (tag, cls, text) => {const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
  const link = (href,text,cls="") => {const e=make("a",cls,text);e.href=href;return e;};
  const fold = value => String(value).toLowerCase().replaceAll("đ","d").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  async function api(path){const r=await fetch("/api/textbooks"+path,{cache:"no-store",signal:AbortSignal.timeout(35000)});const data=await r.json();if(!r.ok)throw Error(data.error||"Nguồn sách đang gián đoạn.");return data;}
  function external(href,text){const e=link(href,text);e.target="_blank";e.rel="noopener";return e;}
  const catalogue=$("textbook-catalog");
  if(catalogue){
    const form=$("textbook-filter"),grid=$("textbook-grid"),status=$("textbook-status"),pagination=$("textbook-pagination");
    let books=[],page=1,loading=0,checkedAt=0;
    const query=new URLSearchParams(location.search);form.grade.value=["10","11","12"].includes(query.get("grade"))?query.get("grade"):"10";form.collection.value=query.get("collection")==="khac"?"khac":"thong-nhat";form.keyword.value=query.get("keyword")||"";
    function render(){
      const text=fold(form.keyword.value).trim();const selected=books.filter(b=>(!form.subject.value||b.subject===form.subject.value)&&(!text||fold(b.title+" "+b.subject).includes(text)));
      const count=Math.max(1,Math.ceil(selected.length/16));page=Math.max(1,Math.min(page,count));grid.replaceChildren();
      for(const book of selected.slice((page-1)*16,page*16)){
        const card=link("/sach-giao-khoa/"+book.id,"","textbook-card"),cover=make("div","textbook-cover"),image=make("img");image.src=book.cover;image.alt=book.title;image.loading="lazy";image.referrerPolicy="no-referrer";image.addEventListener("error",()=>{image.hidden=true;cover.classList.add("cover-unavailable");cover.append(make("span","","Chưa tải được ảnh bìa"));},{once:true});cover.append(image);
        const copy=make("div","textbook-card-copy");copy.append(make("p","textbook-card-meta",book.subject+" · Lớp "+book.grade),make("h2","",book.title),make("span","textbook-card-read","Xem sách"));card.append(cover,copy);grid.append(card);
      }
      if(!selected.length)grid.append(make("p","textbook-empty","Chưa có sách phù hợp. Thử đổi môn học hoặc từ khóa."));
      status.textContent=selected.length+" sách lớp "+form.grade.value+" · Tiếng Việt · Nguồn NXB Giáo dục Việt Nam";
      pagination.replaceChildren();if(count>1)for(let number=1;number<=count;number++){const b=make("button",number===page?"active":"",number);b.type="button";b.setAttribute("aria-label","Trang "+number);if(number===page)b.setAttribute("aria-current","page");b.addEventListener("click",()=>{page=number;render();form.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});});pagination.append(b);}
      const q=new URLSearchParams({grade:form.grade.value,collection:form.collection.value});if(form.subject.value)q.set("subject",form.subject.value);if(form.keyword.value)q.set("keyword",form.keyword.value);history.replaceState(null,"","/sach-giao-khoa?"+q);
    }
    async function load(){const ticket=++loading;grid.setAttribute("aria-busy","true");status.textContent="Đang kiểm tra danh mục lớp "+form.grade.value+"…";try{const data=await api("/catalog?grade="+form.grade.value+"&collection="+form.collection.value);if(ticket!==loading)return;books=data.books;checkedAt=data.checkedAt;const current=form.subject.value||query.get("subject");form.subject.replaceChildren(new Option("Tất cả môn học",""));for(const subject of [...new Set(books.map(b=>b.subject))])form.subject.append(new Option(subject,subject));form.subject.value=[...form.subject.options].some(o=>o.value===current)?current:"";page=1;render();if(data.cached)status.textContent+=" · Đang dùng danh mục đã lưu";}catch(error){if(ticket===loading){status.textContent=error.message;if(!books.length)grid.replaceChildren(link("https://taphuan.nxbgd.vn/tap-huan?grade="+form.grade.value,"Mở danh mục tại NXB","btn btn-outline-primary"));}}finally{if(ticket===loading)grid.setAttribute("aria-busy","false");}}
    form.addEventListener("submit",event=>{event.preventDefault();page=1;render();});form.grade.addEventListener("change",load);form.collection.addEventListener("change",load);form.subject.addEventListener("change",()=>{page=1;render();});form.keyword.addEventListener("input",()=>{page=1;render();});
    document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&Date.now()/1000-checkedAt>21600)load();});load();
    setInterval(()=>{if(document.visibilityState==="visible"&&Date.now()/1000-checkedAt>21600)load();},600000);
  }
  const detail=$("textbook-detail");
  if(detail)(async()=>{try{const book=(await api("/books/"+detail.dataset.book)).book;
    const layout=make("article","textbook-detail-layout"),image=make("img","textbook-detail-cover");image.src=book.cover;image.alt=book.title;
    const copy=make("div","textbook-detail-copy");copy.append(make("p","textbook-kicker",book.subject+" · LỚP "+book.grade),make("h1","",book.title),make("p","textbook-detail-description","Sách giáo khoa tiếng Việt từ nguồn Nhà xuất bản Giáo dục Việt Nam. Mở sách để đọc từng trang ngay trên thư viện."));
    const meta=make("dl","textbook-detail-meta");for(const [title,value]of[["Lớp học","Lớp "+book.grade],["Môn học",book.subject],["Ngôn ngữ",book.language],["Đơn vị phát hành",book.publisher],["Danh mục",book.collectionName]])meta.append(make("dt","",title),make("dd","",value));copy.append(meta);
    const actions=make("div","d-flex flex-wrap gap-2");actions.append(link("/sach-giao-khoa/"+book.id+"/doc","Đọc sách","btn btn-primary"),external(book.source,"Thông tin tại NXB"));copy.append(actions,make("p","textbook-source-note","Sử dụng miễn phí cho giảng dạy, học tập; không sử dụng cho mục đích kinh doanh."));layout.append(image,copy);detail.querySelector("[role=status]").remove();detail.append(layout);document.title=book.title+" | Thư viện THPT Phan Văn Hớn";
  }catch(error){detail.querySelector("[role=status]").textContent=error.message;}})();
  const reader=$("textbook-reader");
  if(reader)(async()=>{
    const status=$("textbook-reader-status"),image=$("textbook-page-image"),error=$("textbook-page-error"),previous=$("textbook-prev"),next=$("textbook-next"),input=$("textbook-page"),stage=$("textbook-page-stage");
    let current=0,pages=[],zoom=100,loadId=0;const key="pvh-textbook-page:"+reader.dataset.book;
    function paint(){const ticket=++loadId;image.hidden=true;error.hidden=true;status.textContent="Đang tải trang "+(current+1)+"…";image.alt="Trang "+(current+1)+" của "+$("textbook-reader-title").textContent;image.onload=()=>{if(ticket!==loadId)return;image.hidden=false;status.textContent="Trang "+(current+1)+" / "+pages.length;try{localStorage.setItem(key,String(current));}catch{}};image.onerror=()=>{if(ticket!==loadId)return;image.hidden=true;error.hidden=false;status.textContent="Chưa tải được trang "+(current+1)+". Bạn có thể thử lại hoặc mở tại nguồn.";};image.src=pages[current];input.value=current+1;previous.disabled=current===0;next.disabled=current===pages.length-1;input.disabled=false;stage.scrollLeft=0;}
    function move(position){if(!Number.isFinite(position))return;current=Math.max(0,Math.min(pages.length-1,Math.floor(position)));paint();}
    previous.addEventListener("click",()=>move(current-1));next.addEventListener("click",()=>move(current+1));input.addEventListener("change",()=>move(Number(input.value)-1));$("textbook-retry").addEventListener("click",paint);
    function setZoom(value){zoom=Math.max(70,Math.min(180,value));image.style.width=zoom+"%";$("textbook-zoom-value").textContent=zoom+"%";}
    $("textbook-zoom-in").addEventListener("click",()=>setZoom(zoom+15));$("textbook-zoom-out").addEventListener("click",()=>setZoom(zoom-15));
    reader.addEventListener("keydown",event=>{if(["INPUT","BUTTON","A"].includes(event.target.tagName))return;if(event.key==="ArrowRight"){event.preventDefault();move(current+1);}if(event.key==="ArrowLeft"){event.preventDefault();move(current-1);}});
    try{const data=await api("/books/"+reader.dataset.book+"/content");pages=data.pages;$("textbook-reader-title").textContent=data.book.title;$("textbook-total").textContent=" / "+pages.length;input.max=pages.length;$("textbook-reader-source").append(external(data.source,"Nguồn NXB Giáo dục Việt Nam"),document.createTextNode(" · "+data.usage));try{const saved=Number(localStorage.getItem(key));if(Number.isFinite(saved))current=Math.max(0,Math.min(pages.length-1,saved));}catch{}paint();}catch(err){status.textContent=err.message;}
  })();
})();
