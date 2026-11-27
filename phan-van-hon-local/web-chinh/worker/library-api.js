const handleLibraryApi = (() => {
  const day = 86400_000;
  const cookieName = "pvh_library_session";
  const sessionAge = 30 * day;
  const borrowPeriod = 14 * day;
  const seedBooks = new Map(librarySeed.books.map((book)=>[book.postId,book]));
  const enc = new TextEncoder();
  let catalogCache;
  const readerCache = new Map();

  function fail(message,status) {
    return json({error:message},status);
  }

  function result(data,status=200,cookie="") {
    const res=json(data,status);
    if (cookie) res.headers.set("Set-Cookie",cookie);
    return res;
  }

  function hex(bytes) {
    return Array.from(new Uint8Array(bytes),(byte)=>byte.toString(16).padStart(2,"0")).join("");
  }

  function randomToken(bytes) {
    return hex(crypto.getRandomValues(new Uint8Array(bytes)));
  }

  async function sha(value) {
    return hex(await crypto.subtle.digest("SHA-256",enc.encode(value)));
  }

  async function passwordHash(password,salt) {
    const key=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveBits"]);
    return hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt:enc.encode(salt),iterations:100_000,hash:"SHA-256"},key,256));
  }

  function equalHash(left,right) {
    if (left.length!==right.length) return false;
    let mismatch=0;
    for (let i=0;i<left.length;i++) mismatch|=left.charCodeAt(i)^right.charCodeAt(i);
    return mismatch===0;
  }

  function statement(db,sql,...args) {
    return db.prepare(sql).bind(...args);
  }

  async function readBody(request) {
    if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json") ||
        Number(request.headers.get("Content-Length") || 0)>4096 || !request.body) return null;
    let count=0;
    let data="";
    const reader=request.body.getReader();
    const decoder=new TextDecoder();
    try {
      for (;;) {
        const {done,value}=await reader.read();
        if (done) break;
        count+=value.byteLength;
        if (count>4096) {
          await reader.cancel();
          return null;
        }
        data+=decoder.decode(value,{stream:true});
      }
      const payload=JSON.parse(data+decoder.decode());
      return payload && typeof payload==="object" && !Array.isArray(payload) ? payload : null;
    } catch { return null; }
    finally { reader.releaseLock(); }
  }

  function sessionCookie(token,age,url) {
    return cookieName+"="+token+"; Path=/api/library; Max-Age="+Math.floor(age/1000)+"; HttpOnly; SameSite=Lax"+
      (url.protocol==="https:" ? "; Secure" : "");
  }

  function cookieToken(request) {
    const cookies=request.headers.get("Cookie") || "";
    const token=cookies.split(";").map((part)=>part.trim()).find((part)=>part.startsWith(cookieName+"="))?.slice(cookieName.length+1);
    return /^[0-9a-f]{64}$/.test(token || "") ? token : null;
  }

  async function userFor(db,request,now) {
    const token=cookieToken(request);
    if (!token) return null;
    return statement(db,"SELECT u.id, u.username FROM library_sessions s JOIN library_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?",
      await sha(token),now).first();
  }

  async function checkAttempts(db,key,limit,now) {
    const window=10*60_000;
    const current=Math.floor(now/window)*window;
    const row=await statement(db,`INSERT INTO library_attempts(bucket,window_start,hits) VALUES(?,?,1)
      ON CONFLICT(bucket) DO UPDATE SET window_start=excluded.window_start,
      hits=CASE WHEN library_attempts.window_start=excluded.window_start THEN library_attempts.hits+1 ELSE 1 END
      WHERE library_attempts.window_start<>excluded.window_start OR library_attempts.hits<? RETURNING hits`, key,current,limit).first();
    return !!row;
  }

  async function authenticate(request,url,db,mode,now) {
    const body=await readBody(request);
    const username=typeof body?.username==="string" ? body.username.trim().toLowerCase() : "";
    const password=body?.password;
    if (!/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(username) || typeof password!=="string" || password.length<12 || password.length>128) {
      return fail("Tên tài khoản cần 3–32 chữ cái không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới. Mật khẩu cần 12–128 ký tự.",400);
    }
    const network=request.headers.get("CF-Connecting-IP") || "preview";
    const networkKey=await sha("library-network:"+network);
    if (!await checkAttempts(db,networkKey,75,now) || !await checkAttempts(db,"user:"+username,12,now)) {
      return fail("Bạn đã thử quá nhiều lần. Vui lòng thử lại sau ít phút.",429);
    }
    await statement(db,"DELETE FROM library_attempts WHERE window_start<?",now-2*day).run();
    let user;
    if (mode==="register") {
      const salt=randomToken(16);
      const digest=await passwordHash(password,salt);
      user=await statement(db,`INSERT INTO library_users(id,username,salt,password_hash,created_at)
        VALUES(?,?,?,?,?) ON CONFLICT(username) DO NOTHING RETURNING id,username`,crypto.randomUUID(),username,salt,digest,now).first();
      if (!user) return fail("Tên tài khoản đã được sử dụng.",409);
    } else {
      user=await statement(db,"SELECT id,username,salt,password_hash FROM library_users WHERE username=?",username).first();
      const digest=await passwordHash(password,user?.salt || "unregistered-library-account");
      if (!user || !equalHash(digest,user.password_hash)) return fail("Tên tài khoản hoặc mật khẩu không đúng.",401);
    }
    const previous=cookieToken(request);
    if (previous) await statement(db,"DELETE FROM library_sessions WHERE token_hash=?",await sha(previous)).run();
    await statement(db,"DELETE FROM library_sessions WHERE expires_at<=?",now).run();
    const token=randomToken(32);
    await statement(db,"INSERT INTO library_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)",await sha(token),user.id,now+sessionAge).run();
    return result({user:{username:user.username}},mode==="register" ? 201 : 200,sessionCookie(token,sessionAge,url));
  }

  async function catalog() {
    const now=Date.now();
    if (catalogCache?.until>now) return catalogCache.data;
    try {
      const fresh=await librarySource.catalog();
      if (!fresh.length) throw new Error("Danh mục nguồn rỗng");
      const books=fresh.map((book)=>({...book,credits:seedBooks.get(book.postId)?.credits || []}));
      const data={books,fetchedAt:new Date().toISOString(),cached:false};
      catalogCache={until:now+20*60_000,data};
    } catch {
      const last=catalogCache?.data;
      catalogCache={until:now+45_000,data:{books:last?.books || librarySeed.books,
        fetchedAt:last?.fetchedAt || librarySeed.fetchedAt,cached:true}};
    }
    return catalogCache.data;
  }

  async function bookFor(postId) {
    return catalogCache?.data.books.find((item)=>item.postId===postId) || seedBooks.get(postId) ||
      (await catalog()).books.find((item)=>item.postId===postId);
  }

  async function content(book) {
    const saved=librarySeed.readers[book.postId];
    const current=seedBooks.get(book.postId);
    if (saved && current?.h5pId===book.h5pId && current.updated===book.updated) return saved;
    const key=book.h5pId+":"+book.updated;
    const found=readerCache.get(key);
    if (found && found.until>Date.now()) return found.data;
    try {
      const data=await librarySource.content(book);
      if (readerCache.size>=24) readerCache.delete(readerCache.keys().next().value);
      readerCache.set(key,{until:Date.now()+20*60_000,data});
      return data;
    } catch {
      if (saved && current?.h5pId===book.h5pId) return {...saved,cached:true};
      throw new Error("Chưa tải được nội dung GDL");
    }
  }

  function loanView(row,now) {
    return {id:row.id,postId:row.post_id,title:row.title,cover:row.cover,borrowedAt:row.borrowed_at,dueAt:row.due_at,
      closedAt:row.closed_at || (row.due_at<=now?row.due_at:null),page:row.page_index,
      status:row.close_reason || (row.due_at<=now ? "expired" : "active")};
  }

  async function userHistory(db,id,now) {
    const {results}=await statement(db,`SELECT * FROM library_loans WHERE user_id=? ORDER BY
      CASE WHEN closed_at IS NULL AND due_at>? THEN 0 ELSE 1 END, borrowed_at DESC`,id,now).all();
    return result({loans:results.map((loan)=>loanView(loan,now))});
  }

  async function borrow(db,user,book,now) {
    await statement(db,`UPDATE library_loans SET closed_at=due_at,close_reason='expired'
      WHERE user_id=? AND post_id=? AND closed_at IS NULL AND due_at<=?`,user.id,book.postId,now).run();
    const loan=await statement(db,`INSERT INTO library_loans(id,user_id,post_id,title,cover,borrowed_at,due_at)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,post_id) WHERE closed_at IS NULL DO NOTHING RETURNING *`,
      crypto.randomUUID(),user.id,book.postId,book.title,book.cover,now,now+borrowPeriod).first();
    if (loan) return result({loan:loanView(loan,now)},201);
    const active=await statement(db,"SELECT * FROM library_loans WHERE user_id=? AND post_id=? AND closed_at IS NULL AND due_at>?",user.id,book.postId,now).first();
    return active ? result({loan:loanView(active,now)}) : fail("Phiếu vừa thay đổi. Bạn có thể thử mượn lại.",409);
  }

  async function changeLoan(db,user,id,action,request,now) {
    if (action==="return") {
      const changed=await statement(db,`UPDATE library_loans SET closed_at=?,close_reason='returned'
        WHERE id=? AND user_id=? AND closed_at IS NULL AND due_at>? RETURNING *`,now,id,user.id,now).first();
      if (changed) return result({loan:loanView(changed,now)});
      const prior=await statement(db,"SELECT * FROM library_loans WHERE id=? AND user_id=?",id,user.id).first();
      return prior ? result({loan:loanView(prior,now)}) : fail("Không tìm thấy phiếu mượn.",404);
    }
    const loan=await statement(db,"SELECT * FROM library_loans WHERE id=? AND user_id=?",id,user.id).first();
    if (!loan) return fail("Không tìm thấy phiếu mượn.",404);
    if (loan.closed_at || loan.due_at<=now) return fail("Phiếu mượn đã kết thúc.",409);
    const body=await readBody(request);
    if (!Number.isInteger(body?.page) || body.page<0 || body.page>=240) return fail("Số trang không hợp lệ.",400);
    const book=await bookFor(loan.post_id);
    if (!book) return fail("Sách chưa có trong nguồn hiện tại.",404);
    const position=await content(book).catch(()=>null);
    if (!position) return fail("Chưa kiểm tra được số trang.",503);
    if (body.page>=position.pages.length) return fail("Số trang không hợp lệ.",400);
    const changed=await statement(db,`UPDATE library_loans SET page_index=?
      WHERE id=? AND user_id=? AND closed_at IS NULL AND due_at>? RETURNING *`,body.page,id,user.id,Date.now()).first();
    return changed ? result({loan:loanView(changed,now)}) : fail("Phiếu mượn đã kết thúc.",409);
  }

  return async (request,url,db)=>{
    const path=url.pathname.replace(/^\/api\/library/,"");
    const method=request.method;
    const now=Date.now();
    if (method==="GET" && path==="/catalog") return result(await catalog());
    const bookRoute=path.match(/^\/books\/(\d{1,10})(?:\/(content))?$/);
    if (method==="GET" && bookRoute) {
      const book=await bookFor(Number(bookRoute[1]));
      if (!book) return fail("Không tìm thấy sách.",404);
      if (!bookRoute[2]) {
        const detail=await content(book).catch(()=>null);
        return result({book:{...book,credits:detail?.credits || book.credits,publisher:detail?.publisher || book.publisher},
          pages:detail?.pages.length || 0});
      }
      const detail=await content(book).catch(()=>null);
      return detail ? result({book, ...detail}) : fail("Chưa tải được nội dung. Bạn có thể mở bản nguồn.",503);
    }
    if (!db) return fail("Hệ thống tài khoản thư viện chưa sẵn sàng.",503);
    if (!["GET","POST","PATCH"].includes(method)) return fail("Thao tác không hợp lệ.",405);
    if (method!=="GET" && request.headers.get("Origin")!==url.origin) return fail("Yêu cầu cần gửi từ trang thư viện.",403);
    if (method==="POST" && (path==="/register" || path==="/login")) return authenticate(request,url,db,path.slice(1),now);
    if (method==="POST" && path==="/logout") {
      const token=cookieToken(request);
      if (token) await statement(db,"DELETE FROM library_sessions WHERE token_hash=?",await sha(token)).run();
      return result({user:null},200,sessionCookie("",0,url));
    }
    const user=await userFor(db,request,now);
    if (method==="GET" && path==="/session") return result({user:user ? {username:user.username} : null});
    if (!user) return fail("Đăng nhập vào thư viện để tiếp tục.",401);
    if (method==="GET" && path==="/loans") return userHistory(db,user.id,now);
    if (method==="POST" && path==="/loans") {
      const body=await readBody(request);
      const book=Number.isSafeInteger(body?.postId) && await bookFor(body.postId);
      if (!book) return fail("Không tìm thấy sách.",404);
      if (!await content(book).catch(()=>null)) return fail("Chưa tải được nội dung cuốn sách.",503);
      return borrow(db,user,book,now);
    }
    const loanRoute=path.match(/^\/loans\/([0-9a-f-]{36})\/(progress|return)$/);
    if (loanRoute && ((method==="PATCH" && loanRoute[2]==="progress") || (method==="POST" && loanRoute[2]==="return"))) {
      return changeLoan(db,user,loanRoute[1],loanRoute[2],request,now);
    }
    return fail("Không tìm thấy chức năng thư viện.",404);
  };
})();
