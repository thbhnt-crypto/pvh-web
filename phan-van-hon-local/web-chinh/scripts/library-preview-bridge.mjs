/* Same-origin integration for the local portal and Python library. */
import { Readable } from "node:stream";

export const libraryMount = "/thu-vien-so";
const internal = path => path.startsWith(libraryMount + "/") || path === libraryMount ? path : libraryMount + path;
const portalRoutes = new Set(["/lienhe"]);

function libraryRedirect(url) {
  if (url.pathname === libraryMount) return libraryMount + "/" + url.search;

  const path = url.pathname.slice(libraryMount.length).replace(/\/$/, "");
  if (portalRoutes.has(path)) return path + url.search;
  if (path === "/tai-khoan") return internal("/app") + url.search;
  const reader = path.match(/^\/doc\/(\d{1,10})$/);
  if (reader) return internal("/doc-sach/" + reader[1]) + url.search;
  if (path !== "/dang-nhap") return null;

  const params = new URLSearchParams(url.search);
  const previousNext = params.get("tiep");
  params.delete("tiep");
  if (previousNext === internal("/tai-khoan") || previousNext === libraryMount) {
    params.set("next", "/app");
  } else if (previousNext?.startsWith(libraryMount + "/")) {
    const previousPath = previousNext.slice(libraryMount.length);
    if (/^\/sach\/\d{1,10}$/.test(previousPath)) params.set("next", previousPath);
    const previousReader = previousPath.match(/^\/doc\/(\d{1,10})$/);
    if (previousReader) params.set("next", "/doc-sach/" + previousReader[1]);
  }
  return internal("/app/login") + (params.size ? "?" + params : "");
}

function scripts(source) {
  return source
    .replace(/(["'`])(\/(?:api|school|assets)\/[^"'`\s]*)\1/g, (all,quote,path) => quote + internal(path) + quote)
    .replace(/\blocation\.assign\s*\(/g, "window.__libraryNavigate(")
    .replace(/(\b[\w$.]+\.href\s*=(?!=)\s*)([^;\n]+)/g, (all,left,value) => left + "window.__libraryPath(" + value + ")")
    .replace(/history\.replaceState\(([^,]+),([^,]+),([^;]+)\);/g, (all,first,second,path) => "history.replaceState(" + first + "," + second + ",window.__libraryPath(" + path.trim() + "));" );
}

function styles(source) {
  return source.replace(/url\((['"]?)(\/(?!\/)[^'"\s)]+)\1\)/g, (all,quote,path) => "url(" + quote + internal(path) + quote + ")");
}

const navigation = `<script>
window.__libraryPath=function(value){
 if(typeof value!=="string")return value;
 if(value==="/lienhe"||value.startsWith("/lienhe?"))return value;
 if(value.startsWith("/")&&!value.startsWith("//"))return value==="${libraryMount}"||value.startsWith("${libraryMount}/")?value:"${libraryMount}"+value;
 try{const u=new URL(value,location.origin);if(/^https?:$/.test(u.protocol)&&u.origin===location.origin&&!u.pathname.startsWith("${libraryMount}/")&&u.pathname!=="${libraryMount}"){u.pathname="${libraryMount}"+u.pathname;return u.href;}}catch{}
 return value;
};
window.__libraryNavigate=function(value){location.assign(window.__libraryPath(value));};
document.addEventListener("DOMContentLoaded",function(){
 const host=document.querySelector(".header-top .socials");
 if(host){const back=document.createElement("a");back.href="/";back.className="library-portal-return";back.textContent="Cổng trường";host.prepend(back);}
});
</script><style>.library-portal-return{align-self:center;font-size:14px;font-weight:600;color:#1768a5;text-decoration:none;padding:9px 12px;border-radius:7px;background:#edf6fd;white-space:nowrap}</style>`;

function html(source) {
  const inline = [];
  let content = source.replace(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi, (all,attrs,body) => {
    const index = inline.push("<script" + attrs + ">" + scripts(body) + "</script>") - 1;
    return "<!--LIBRARY_INLINE_" + index + "-->";
  });
  content = styles(content).replace(/\b(href|src|action)=(['"])(\/(?!\/)[^'"]*)\2/g, (all,attribute,quote,path) => attribute + "=" + quote + internal(path) + quote);
  content = content.replace(/\bhref=(['"])\/thu-vien-so\/lienhe\1/g, 'href="/lienhe"');
  content = content.replace(/<!--LIBRARY_INLINE_(\d+)-->/g, (all,index) => inline[Number(index)]);
  return content.replace("</head>", navigation + "</head>");
}

function jsonPaths(value) {
  if (Array.isArray(value)) return value.map(jsonPaths);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key,item]) => [key,jsonPaths(item)]));
  return typeof value === "string" && /^\/(?:api|school|assets)\//.test(value) ? internal(value) : value;
}

export async function serveLibrary(incoming, outgoing, body, previewOrigin, libraryOrigin) {
  const requestUrl = new URL(incoming.url,previewOrigin);
  if (!libraryOrigin || !(requestUrl.pathname === libraryMount || requestUrl.pathname.startsWith(libraryMount + "/"))) return false;
  if (!["GET","HEAD","POST"].includes(incoming.method)) { outgoing.writeHead(405).end("Thao tác không hợp lệ"); return true; }
  // PORTAL_ORIGIN: địa chỉ người dùng mở (pvh-web đặt http://127.0.0.1:5173 qua PUBLIC_ORIGIN) — vẫn là cùng một trang.
  const allowedOrigins = new Set([requestUrl.origin, process.env.PORTAL_ORIGIN].filter(Boolean).map(o => { try { return new URL(o).origin; } catch { return ""; } }));
  if (incoming.method === "POST" && !allowedOrigins.has(incoming.headers.origin)) { outgoing.writeHead(403).end("Yêu cầu cần gửi từ trang thư viện"); return true; }
  if (incoming.method === "GET" || incoming.method === "HEAD") {
    const redirect = libraryRedirect(requestUrl);
    if (redirect) {
      outgoing.writeHead(302, { Location: redirect, "Cache-Control": "no-store" }).end();
      return true;
    }
  }
  const target = new URL(libraryOrigin);
  if (!["127.0.0.1","localhost"].includes(target.hostname) || !["http:","https:"].includes(target.protocol)) throw Error("Local library origin required");
  target.pathname = requestUrl.pathname.slice(libraryMount.length) || "/";
  target.search = requestUrl.search;
  const headers = new Headers(incoming.headers);
  headers.delete("host");headers.delete("content-length");headers.delete("accept-encoding");
  if (incoming.method === "POST") headers.set("Origin",new URL(libraryOrigin).origin);
  const abort = new AbortController();
  outgoing.on("close",()=>{if(!outgoing.writableEnded)abort.abort();});
  let upstream;
  try {
    const timeout = /\/(?:pdf|epub)$/.test(target.pathname) ? 600000 : 60000;
    upstream = await fetch(target,{method:incoming.method,headers,body:incoming.method==="POST"?body:undefined,redirect:"manual",signal:AbortSignal.any([abort.signal,AbortSignal.timeout(timeout)])});
    const responseHeaders = Object.fromEntries(upstream.headers);
    delete responseHeaders["content-length"];delete responseHeaders["content-encoding"];delete responseHeaders["transfer-encoding"];
    if(responseHeaders.location?.startsWith("/")&&!responseHeaders.location.startsWith("//")) responseHeaders.location=internal(responseHeaders.location);
    const cookies=upstream.headers.getSetCookie?.()||[];
    if(cookies.length)responseHeaders["set-cookie"]=cookies.map(cookie=>cookie.replace(/Path=\/api\/library\b/i,"Path="+libraryMount+"/api/library"));
    const type=upstream.headers.get("content-type")||"";
    if(incoming.method==="HEAD"){if(upstream.headers.has("content-length"))responseHeaders["content-length"]=upstream.headers.get("content-length");outgoing.writeHead(upstream.status,responseHeaders).end();return true;}
    if(type.includes("text/html")||type.includes("text/css")||type.includes("javascript")||type.includes("application/json")){
      if(Number(upstream.headers.get("content-length")||0)>8_000_000)throw Error("Preview text exceeds limit");
      let text=await upstream.text();
      if(type.includes("text/html"))text=html(text);
      else if(type.includes("application/json"))text=JSON.stringify(jsonPaths(JSON.parse(text)));
      else if(type.includes("text/css"))text=styles(text);
      else if(/\/(?:open-library|school-theme|admin-library|textbooks|library-guides|local)\.js$/.test(target.pathname))text=scripts(text);
      responseHeaders["content-length"]=Buffer.byteLength(text);outgoing.writeHead(upstream.status,responseHeaders).end(text);
    }else{
      if(upstream.headers.has("content-length"))responseHeaders["content-length"]=upstream.headers.get("content-length");
      outgoing.writeHead(upstream.status,responseHeaders);
      if(upstream.body)await new Promise((resolve,reject)=>{const stream=Readable.fromWeb(upstream.body);stream.on("error",reject);outgoing.on("finish",resolve);outgoing.on("close",resolve);stream.pipe(outgoing);});else outgoing.end();
    }
  }catch(error){
    if(!outgoing.headersSent)outgoing.writeHead(502,{"content-type":"text/html; charset=utf-8"}).end('<p>Thư viện đang khởi động hoặc gián đoạn. Hãy tải lại trang.</p><a href="/">Về cổng trường</a>');
    else if(!outgoing.destroyed)outgoing.destroy();
  }
  return true;
}
