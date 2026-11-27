import requests,re,secrets,json,concurrent.futures
from pathlib import Path
base='http://127.0.0.1:5174';headers={'Origin':base};old='Mat-khau-cu-thuvien-2026!';new='Mat-khau-moi-thuvien-2026!'
def post(session,path,data=None):
 return session.post(base+'/api/library'+path,json=data,headers=headers,timeout=20)
s=requests.Session();name='security_'+secrets.token_hex(4)
r=post(s,'/register',{'username':name,'password':old,'role':'admin'})
assert r.status_code==201,r.text
assert r.json()['user']['role']=='user'
code=r.json()['recoveryCode']
assert code.startswith('PVH-')
assert s.get(base+'/api/library/admin/summary').status_code==403
assert requests.get(base+'/api/library/admin/summary').status_code==401
other=requests.Session()
assert post(other,'/login',{'username':name,'password':old}).status_code==200
assert post(s,'/change-password',{'currentPassword':'bad','newPassword':new}).status_code==401
assert post(s,'/change-password',{'currentPassword':old,'newPassword':new}).status_code==200
assert other.get(base+'/api/library/session').json()['user'] is None
assert s.get(base+'/api/library/session').json()['user']['username']==name
p={'username':name,'recoveryCode':code,'newPassword':old}
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
 reset=list(pool.map(lambda _:post(requests.Session(),'/reset-password',p),range(2)))
assert sorted(x.status_code for x in reset)==[200,401],[x.text for x in reset]
assert s.get(base+'/api/library/session').json()['user'] is None
assert post(s,'/login',{'username':name,'password':old}).status_code==200
assert post(s,'/reset-password',p).status_code==401
fresh=post(s,'/recovery-code',{'currentPassword':old})
assert fresh.status_code==200
assert fresh.json()['recoveryCode']!=code
credentials=Path('data/qa-completion-admin-access.txt').read_text('utf8')
admin_name=re.search(r'Tên đăng nhập: (.*)',credentials)[1].strip()
admin_password=re.search(r'Mật khẩu khởi tạo: (.*)',credentials)[1].strip()
admin=requests.Session()
r=post(admin,'/login',{'username':admin_name,'password':admin_password})
assert r.status_code==200,r.text
assert r.json()['user']['role']=='admin'
summary=admin.get(base+'/api/library/admin/summary').json()
assert summary['books']==190
users=admin.get(base+'/api/library/admin/users',params={'key':name}).json()['users']
assert len(users)==1 and users[0]['username']==name
issued=post(admin,'/admin/users/'+users[0]['id']+'/recovery',{'currentPassword':admin_password})
assert issued.status_code==200,issued.text
assert post(requests.Session(),'/reset-password',{'username':name,'recoveryCode':issued.json()['recoveryCode'],'newPassword':new}).status_code==200
assert post(s,'/login',{'username':name,'password':new}).status_code==200
loan=post(s,'/loans',{'postId':17727}).json()['loan']
assert post(admin,'/admin/loans/'+loan['id']+'/return').status_code==200
assert s.get(base+'/api/library/loans').json()['loans'][0]['status']=='returned'
contact=dict(summary['contact'])
contact['address']='Địa chỉ kiểm thử quản trị'
assert post(admin,'/admin/contact',contact).status_code==200
assert contact['address'] in requests.get(base+'/').text
contact['address']=summary['contact']['address']
post(admin,'/admin/contact',contact)
assert post(s,'/admin/contact',contact).status_code==403
out={'registrationRecovery':True,'passwordChange':True,'oldSessionsRevoked':True,'singleUseConcurrentReset':True,'adminPermissions':True,'adminRecovery':True,'adminReturn':True,'editableContact':True}
Path('evidence/completion-2026-11-24/accounts-api.json').write_text(json.dumps(out,indent=2),encoding='utf8')
print(json.dumps(out))
