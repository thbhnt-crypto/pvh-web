import http.cookiejar, json, re, sys, urllib.request, zipfile, io, uuid, subprocess

BASE = 'http://127.0.0.1:5173/api/v1'
OUT = __import__('os').path.dirname(__import__('os').path.abspath(__file__))

def session(user, pw='Demo@2026'):
    cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    op.open(BASE + '/auth/csrf').read()
    xsrf = next(c.value for c in cj if 'XSRF' in c.name.upper())
    req = urllib.request.Request(BASE + '/auth/login', data=json.dumps({'username': user, 'password': pw}).encode(), headers={'Content-Type': 'application/json', 'X-XSRF-TOKEN': xsrf}, method='POST')
    op.open(req).read()
    xsrf = next(c.value for c in cj if 'XSRF' in c.name.upper())
    return op, xsrf

def get(op, path):
    r = op.open(BASE + path); return r.status, r.headers.get('Content-Disposition', ''), r.read()

def sheets_and_cells(data):
    z = zipfile.ZipFile(io.BytesIO(data))
    names = re.findall(r'<sheet [^>]*name="([^"]+)"', z.read('xl/workbook.xml').decode('utf-8'))
    ss = z.read('xl/sharedStrings.xml').decode('utf-8') if 'xl/sharedStrings.xml' in z.namelist() else ''
    strings = re.findall(r'<t[^>]*>([^<]*)</t>', ss)
    return names, strings

def multipart(fields, filename, filedata):
    b = uuid.uuid4().hex; parts = []
    for k, v in fields.items():
        parts.append(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
    parts.append(f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="{filename}"\r\nContent-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n'.encode() + filedata + b'\r\n')
    parts.append(f'--{b}--\r\n'.encode())
    return b''.join(parts), f'multipart/form-data; boundary={b}'

def post_form(op, xsrf, path, fields, filename, data):
    body, ct = multipart(fields, filename, data)
    req = urllib.request.Request(BASE + path, data=body, headers={'Content-Type': ct, 'X-XSRF-TOKEN': xsrf}, method='POST')
    try:
        r = op.open(req); return r.status, json.loads(r.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode('utf-8') or '{}')

def psql(sql):
    env_pw = [l.split('=', 1)[1].strip() for l in open(r'D:\Đồ án chuyên ngành\pvh-web\.env', encoding='utf-8') if l.startswith('POSTGRES_PASSWORD=')][0]
    env_u = [l.split('=', 1)[1].strip() for l in open(r'D:\Đồ án chuyên ngành\pvh-web\.env', encoding='utf-8') if l.startswith('POSTGRES_USER=')][0]
    import os
    e = dict(os.environ, PGPASSWORD=env_pw, PGCLIENTENCODING='UTF8')
    return subprocess.run([r'C:\pvh-native\postgres17\pgsql\bin\psql.exe', '-h', '127.0.0.1', '-p', '55432', '-U', env_u, '-d', 'thptphanvanhon_demo', '-t', '-A', '-c', sql], capture_output=True, text=True, encoding='utf-8', env=e).stdout.strip()

log = []
# Chọn 1 sổ đang mở mà GV demo_school_staff_0001 được phân công (năm hiện tại, HK1)
row = psql("""select ta.class_id||'|'||ta.subject_id||'|'||ta.term_id from teaching_assignments ta join users u on u.id=ta.teacher_id
 join terms t on t.id=ta.term_id join academic_years y on y.id=t.academic_year_id join gradebooks g on g.class_id=ta.class_id and g.subject_id=ta.subject_id and g.term_id=ta.term_id
 join subjects s on s.id=ta.subject_id where u.username='demo_school_staff_0001' and y.is_current and t.term_number=1 and g.status='OPEN' and s.evaluation_mode='SCORE' limit 1""")
cls, subj, term = row.split('|')
h_sql = f"select md5(string_agg(sc.student_id||':'||a.id||':'||sc.attempt||':'||coalesce(sc.value::text,'-')||':'||sc.absence_type, ',' order by sc.student_id,a.id,sc.attempt)) from scores sc join assessments a on a.id=sc.assessment_id where a.class_id={cls} and a.subject_id='{subj}' and a.term_id={term}"
before = psql(h_sql)
op, xsrf = session('demo_school_staff_0001')
st, cd, data = get(op, f'/grading/gradebooks/{cls}/{subj}/export?termId={term}')
names, strings = sheets_and_cells(data)
log.append(f'Xuat so diem: {st} | file: {cd} | sheet: {names} | co tieu de truong: {any("PHAN" in s.upper() or "Phan Văn Hớn" in s for s in strings)} | co ĐTB: {any("ĐTB" in s or "TBm" in s for s in strings)}')
open(OUT + r'\so-diem-xuat.xlsx', 'wb').write(data)
st, pv = post_form(op, xsrf, f'/grading/gradebooks/{cls}/{subj}/import/preview', {'termId': term}, 'so-diem.xlsx', data)
pvd = pv.get('data', pv)
log.append(f'Xem truoc nhap lai cung file: {st} | valid={pvd.get("valid")} canImport={pvd.get("canImport")} | so dong={len(pvd.get("rows", []))} | loi file={pvd.get("fileErrors")}')
st, cf = post_form(op, xsrf, f'/grading/gradebooks/{cls}/{subj}/import/confirm', {'termId': term, 'version': pvd.get('version', ''), 'previewToken': pvd.get('previewToken', '')}, 'so-diem.xlsx', data)
log.append(f'Xac nhan nhap: {st} | {str(cf)[:160]}')
after = psql(h_sql)
log.append(f'Ma bam diem truoc/sau: {"KHONG DOI" if before == after else "DOI!"} ({before[:8]} / {after[:8]})')
st, cf2 = post_form(op, xsrf, f'/grading/gradebooks/{cls}/{subj}/import/confirm', {'termId': term, 'version': pvd.get('version', ''), 'previewToken': 'sai-token'}, 'so-diem.xlsx', data)
log.append(f'Xac nhan voi token sai: {st} {cf2.get("code") or cf2.get("title")}')
# HS cố xuất sổ điểm -> 403
op2, _ = session('demo_school_student_0338')
try:
    st, _, _ = get(op2, f'/grading/gradebooks/{cls}/{subj}/export?termId={term}')
except urllib.error.HTTPError as e:
    st = e.code
log.append(f'HS xuat so diem: {st}')
# Giáo vụ xuất TKB toàn trường
op3, _ = session('demo_school_staff_0046')
try:
    st, cd, data = get(op3, f'/timetable/export?termId={term}&mode=SCHOOL')
    names, strings = sheets_and_cells(data)
    log.append(f'Xuat TKB toan truong: {st} | {cd} | sheet: {names[:4]} | co "Chào cờ": {any("Chào cờ" in s for s in strings)}')
except urllib.error.HTTPError as e:
    log.append(f'Xuat TKB toan truong: {e.code} {e.read()[:200]}')
# Thủ thư xuất quá hạn
op4, _ = session('demo_school_staff_0049')
st, cd, data = get(op4, '/library/excel/overdue/export')
names, strings = sheets_and_cells(data)
log.append(f'Xuat qua han: {st} | {cd} | sheet: {names} | so chuoi: {len(strings)}')
open(OUT + r'\excel_roundtrip.txt', 'w', encoding='utf-8').write('\n'.join(log))
print('\n'.join(log).encode('ascii', 'backslashreplace').decode())
