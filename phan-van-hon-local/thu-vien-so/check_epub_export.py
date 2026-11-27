import json,io,zipfile
from pathlib import Path
import library_backend as b
import library_epub as e
results=[]
for post_id in [17727,17739,43445,43443]:
 book=b.find_book(post_id)
 data,mode=e.export(book)
 z=zipfile.ZipFile(io.BytesIO(data))
 assert z.testzip() is None
 assert z.read('mimetype')==b'application/epub+zip'
 results.append({'postId':post_id,'mode':mode,'bytes':len(data),'files':len(z.namelist()),'license':book['licenseName']})
print(json.dumps(results,ensure_ascii=False))
Path('evidence/full-api-epub-checks.json').write_text(json.dumps(results,ensure_ascii=False),encoding='utf8')
