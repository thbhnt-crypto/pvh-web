import json,requests,sqlite3,secrets,concurrent.futures,time
from pathlib import Path
BASE='http://127.0.0.1:5174'
headers={'Origin':BASE};password='QA-library-full-2026!'
def register():
 s=requests.Session();name='qa'+secrets.token_hex(6)
 r=s.post(BASE+'/api/library/register',json={'username':name,'password':password},headers=headers,timeout=15)
 assert r.status_code==201,r.text
 return s,name
a,name=register();b,_=register()
unauth=requests.get(BASE+'/api/library/loans',timeout=8)
assert unauth.status_code==401
assert a.post(BASE+'/api/library/loans',json={'postId':17727},headers={'Origin':'https://outside.test'},timeout=8).status_code==403
def borrow(_):return a.post(BASE+'/api/library/loans',json={'postId':43445},headers=headers,timeout=15)
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool: replies=list(pool.map(borrow,range(2)))
assert sorted(r.status_code for r in replies)==[200,201],[(r.status_code,r.text) for r in replies]
loan=replies[0].json()['loan'];assert loan['id']==replies[1].json()['loan']['id']
path='/api/library/loans/'+loan['id']
assert b.get(BASE+'/api/library/loans',timeout=8).json()['loans']==[]
assert b.post(BASE+path+'/progress',json={'page':2},headers=headers,timeout=8).status_code==404
assert b.post(BASE+path+'/return',headers=headers,timeout=8).status_code==404
assert a.post(BASE+path+'/progress',json={'page':-1},headers=headers,timeout=8).status_code==400
assert a.post(BASE+path+'/progress',json={'page':999},headers=headers,timeout=8).status_code==400
assert a.post(BASE+path+'/progress',json={'page':3},headers=headers,timeout=8).json()['loan']['page']==3
c=requests.Session()
assert c.post(BASE+'/api/library/login',json={'username':name,'password':'Wrong-library-990!'},headers=headers,timeout=10).status_code==401
assert c.post(BASE+'/api/library/login',json={'username':name,'password':password},headers=headers,timeout=10).status_code==200
assert c.get(BASE+'/api/library/loans',timeout=8).json()['loans'][0]['page']==3
assert a.post(BASE+path+'/return',headers=headers,timeout=8).json()['loan']['status']=='returned'
assert a.post(BASE+path+'/return',headers=headers,timeout=8).json()['loan']['status']=='returned'
assert a.post(BASE+path+'/progress',json={'page':2},headers=headers,timeout=8).status_code==409
nextloan=borrow(0).json()['loan']
assert nextloan['id']!=loan['id']
db=sqlite3.connect('data/qa-final-audit.sqlite')
db.execute('UPDATE loans SET due_at=? WHERE id=?',(int(time.time())-10,nextloan['id']));db.commit();db.close()
assert any(row['id']==nextloan['id'] and row['status']=='expired' for row in a.get(BASE+'/api/library/loans',timeout=8).json()['loans'])
assert a.post(BASE+'/api/library/loans/'+nextloan['id']+'/progress',json={'page':2},headers=headers,timeout=8).status_code==409
reborn=borrow(0).json()['loan']
assert reborn['id']!=nextloan['id']
a.post(BASE+'/api/library/loans/'+reborn['id']+'/return',headers=headers,timeout=8)
a.post(BASE+'/api/library/logout',headers=headers,timeout=8)
assert a.get(BASE+'/api/library/session',timeout=8).json()['user'] is None
assert c.get(BASE+'/api/library/session',timeout=8).json()['user']
out={'concurrentLoan':True,'accountOwnership':True,'loginValidation':True,'progressDurability':True,'returnIdempotent':True,'expiredLoan':True,'logout':True}
Path('evidence/final-comparison-2026-11-24/account-checks.json').write_text(json.dumps(out),encoding='utf8')
print(json.dumps(out))
