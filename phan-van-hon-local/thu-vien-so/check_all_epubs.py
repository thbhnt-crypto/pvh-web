"""Verify every available EPUB export without retaining an unbounded archive."""
import concurrent.futures
import io
import json
from pathlib import Path
import time
import zipfile
import library_backend as books
import library_epub as epub

folder=Path('evidence/completion-2026-11-24')
folder.mkdir(parents=True,exist_ok=True)
epub.CACHE=books.ROOT/'data'/'epub-verification-cache'
epub.CACHE.mkdir(exist_ok=True)
def verify(book):
    for attempt in range(2):
        try:
            content,mode=epub.export(book)
            with zipfile.ZipFile(io.BytesIO(content)) as archive:
                assert archive.testzip() is None
                assert archive.read('mimetype')==b'application/epub+zip'
                epub.validate(content)
            return {'postId':book['postId'],'valid':True,'mode':mode,'bytes':len(content)}
        except Exception as error:
            if attempt:
                return {'postId':book['postId'],'valid':False,'error':type(error).__name__+': '+str(error)}
            time.sleep(1)
results=[]
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
    for result in pool.map(verify,books.books()):
        results.append(result)
        if len(results)%20==0:print(json.dumps({'checked':len(results),'failed':sum(not row['valid'] for row in results)}),flush=True)
        (folder/'epub-all.json').write_text(json.dumps({'checked':len(results),'results':results},ensure_ascii=False,indent=2),encoding='utf8')
summary={'checked':len(results),'valid':sum(row['valid'] for row in results),'failed':[row for row in results if not row['valid']]}
print(json.dumps(summary,ensure_ascii=False),flush=True)
if summary['failed']:raise SystemExit(1)
