import requests,json
from pathlib import Path
from unittest.mock import patch
import library_backend as b
import library_media as m
base='http://127.0.0.1:5174'
book=requests.get(base+'/api/library/books/43445/content',timeout=15).json()
audio=next(block['src'] for page in book['pages'] for block in page['blocks'] if block['type']=='audio')
r=requests.get(base+audio,headers={'Range':'bytes=0-31'},timeout=30)
assert r.status_code==206 and len(r.content)==32,(r.status_code,len(r.content))
assert r.headers['Content-Type'].startswith('audio/')
assert r.headers['Content-Range'].startswith('bytes 0-31/')
assert requests.get(base+audio,headers={'Range':'bytes=999999999-'},timeout=10).status_code==416
assert requests.get(base+'/api/library/books/43445/media/999/0',timeout=10).status_code==404
assert requests.get(base+'/api/library/books/43445/media/0/1',timeout=10).status_code==404
cover=b.find_book(17727)
m.read(cover['cover'],b.version(cover))
with patch.object(m,'fetch',side_effect=RuntimeError('source unavailable')):
 data,kind=m.read(cover['cover'],b.version(cover))
 assert kind.startswith('image/') and data
out={'audioRange':True,'outOfRange':True,'invalidMedia':True,'cachedCoverDuringOutage':True}
Path('evidence/final-comparison-2026-11-24/media-checks.json').write_text(json.dumps(out),encoding='utf8')
print(json.dumps(out))
