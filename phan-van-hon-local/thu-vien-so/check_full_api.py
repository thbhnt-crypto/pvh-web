"""Regression checks for the complete source contract and reader cache versions."""
import copy,json,requests,concurrent.futures,io,zipfile,shutil
from pathlib import Path
from unittest.mock import patch
import library_backend as b

base='http://127.0.0.1:5174'
data=requests.get(base+'/api/library/catalog',timeout=10).json()
assert len(data['books'])==190
assert all(book['licenseUrl'].startswith('https://creativecommons.org/') for book in data['books'])
failed=[]
for book in data['books']:
 r=requests.get(base+'/api/library/books/'+str(book['postId'])+'/content',timeout=20)
 if r.status_code!=200 or not r.json().get('pages'):
  failed.append(book['postId'])
assert not failed,failed
search=requests.get(base+'/api/library/search',params={'query':'rùa'},timeout=25).json()
assert search['meta']['count']>=6 and search['cached'] is False
assert search['books']
assert requests.get(base+'/api/library/search',params={'query':'rùa','_skip':'-1'},timeout=10).status_code==400
curious=next(book for book in data['books'] if book['postId']==43445)
pages=requests.get(base+'/api/library/books/43445/content',timeout=10).json()['pages']
assert any(block['type']=='audio' for page in pages for block in page['blocks'])
assert b.find_book(43443)['licenseSource']=='content'
assert b.find_book(17739)['licenseName']=='CC BY-NC-SA 4.0'

test_book=copy.deepcopy(b.find_book(17727))
key=str(test_book['postId'])
original=b.CATALOG['readers'][key]
original_credits=copy.deepcopy(b.find_book(17727)['credits'])
previous_version=b.CATALOG['readerVersions'][key]
test_book['updated']='qa-new-version'
raw=json.load(open('data/h5p-8030.json',encoding='utf8'))
raw['id']=test_book['h5pId']
with patch.object(b,'save_source'),patch.object(b,'fetch_json',return_value=raw) as fetch:
 refreshed=b.reader(test_book)
 assert b.CATALOG['readerVersions'][key]==b.version(test_book)
 assert len(refreshed['pages'])==6
 b.reader(test_book)
 assert fetch.call_count==1
test_book['updated']='qa-offline-version'
with patch.object(b,'fetch_json',side_effect=b.LibraryError('offline',503)):
 fallback=b.reader(test_book)
 assert fallback['cached']
assert b.CATALOG['readerVersions'][key].endswith('qa-new-version')
b.CATALOG['readers'][key]=original
b.CATALOG['readerVersions'][key]=previous_version
b.READER_ATTEMPTS.pop(key,None)
b.find_book(17727)['credits']=original_credits

with patch.object(b,'fetch_json',side_effect=b.LibraryError('offline',503)):
 selected,live=b.search_books('Sejal Mehta','author')
 assert not live and any(book['postId']==17727 for book in selected)
with patch.object(b,'fetch_json',side_effect=b.LibraryError('offline',503)):
 b.refresh()
 assert len(b.books())==190 and b.CATALOG['sourceCached']
print(json.dumps({'catalog':190,'readerEndpoints':190,'searchApiLive':True,'curiousReaderAudio':True,
 'licenseConfirmed':True,'versionRefresh':True,'sourceOutageFallback':True}))
