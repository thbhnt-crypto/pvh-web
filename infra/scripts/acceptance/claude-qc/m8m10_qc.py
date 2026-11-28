import json, urllib.request, urllib.error
exec(open('excel_roundtrip.py', encoding='utf-8').read().split('log = []')[0])
Q = psql
out = []
def chk(label, sql, expect=None):
    v = Q(sql)
    ok = '' if expect is None else (' OK' if v == expect else f' !! (mong doi {expect})')
    out.append(f'[DB] {label}: {v}{ok}')

def call(op, xsrf, method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method,
                                 headers={'Content-Type': 'application/json', 'X-XSRF-TOKEN': xsrf})
    try:
        r = op.open(req); raw = r.read().decode('utf-8'); code = r.status
    except urllib.error.HTTPError as e:
        code = e.code; raw = e.read().decode('utf-8', 'replace')
    try:
        d = json.loads(raw)
    except Exception:
        d = raw
    return code, (d.get('data', d) if isinstance(d, dict) else d)

def api(label, op, xsrf, method, path, body=None, show=None):
    code, d = call(op, xsrf, method, path, body)
    s = show(d) if (show and code < 300) else (d.get('code') if isinstance(d, dict) else str(d)[:120])
    out.append(f'[API] {label}: HTTP {code} | {s}')
    return code, d

# ---------- M8: so dau bai ----------
chk('Tiet so dau bai theo trang thai', "select string_agg(status||'='||n,',') from (select status,count(*) n from lesson_logs group by 1 order by 1) s")
chk('Tiet theo hinh thuc', "select string_agg(delivery_type||'='||n,',') from (select delivery_type,count(*) n from lesson_logs group by 1 order by 1) s")
chk('Trung (timetable_entry,ngay)', "select count(*) from (select timetable_entry_id,lesson_date from lesson_logs where timetable_entry_id is not null group by 1,2 having count(*)>1) s", '0')
chk('Tiet ghi ngay Chu nhat', "select count(*) from lesson_logs where extract(isodow from lesson_date)=7", '0')
chk('Tiet ngoai khoang 05/09-28/11', "select count(*) from lesson_logs where lesson_date<'2026-09-05' or lesson_date>'2026-11-28'", '0')
chk('Tiet SIGNED nhung chua co ten bai', "select count(*) from lesson_logs where status='SIGNED' and coalesce(lesson_title,'')=''", '0')
chk('Tiet day thay: GV thuc day trung GV TKB', "select count(*) from lesson_logs where delivery_type='SUBSTITUTE' and actual_teacher_id=scheduled_teacher_id", '0')
chk('GV thuc day bi trung 2 tiet cung luc', "select count(*) from (select actual_teacher_id,lesson_date,session,period_no from lesson_logs where actual_teacher_id is not null group by 1,2,3,4 having count(*)>1) s", '0')
# ---------- M8: ky thi ----------
chk('Ky thi', "select string_agg(code||':'||exam_type||':'||status,', ' order by id) from exam_sessions")
chk('Phong thi vuot 24 thi sinh', "select count(*) from (select exam_room_id from exam_candidates group by 1 having count(*)>24) s", '0')
chk('Phong vat ly bi trung cung gio', "select count(*) from exam_rooms a join exam_schedules sa on sa.id=a.schedule_id join exam_rooms b on b.room_id=a.room_id and b.id>a.id join exam_schedules sb on sb.id=b.schedule_id where sa.exam_date=sb.exam_date and sa.start_time<sb.end_time and sb.start_time<sa.end_time", '0')
chk('Giam thi coi dung mon minh day (moi khoi)', """select count(*) from exam_room_proctors p join exam_rooms r on r.id=p.exam_room_id join exam_schedules s on s.id=r.schedule_id
  join exam_sessions e on e.id=s.session_id where exists (select 1 from teaching_assignments ta where ta.teacher_id=p.teacher_id and ta.subject_id=s.subject_id and ta.term_id=e.term_id)""", '0')
chk('Giam thi coi 2 phong cung gio', """select count(*) from (select p.teacher_id,s.exam_date,s.start_time from exam_room_proctors p join exam_rooms r on r.id=p.exam_room_id join exam_schedules s on s.id=r.schedule_id group by 1,2,3 having count(*)>1) x""", '0')
chk('Chenh so ca coi thi (max-min) theo ky', "select string_agg(session_id||':'||(mx-mn),',') from (select session_id,max(n) mx,min(n) mn from (select r.session_id,p.teacher_id,count(*) n from exam_room_proctors p join exam_rooms r on r.id=p.exam_room_id group by 1,2) x group by 1) y")
chk('Diem thi GK lech so diem (cot GK attempt 1)', """select count(*) from exam_candidates c join exam_schedules s on s.id=c.schedule_id join exam_sessions e on e.id=s.session_id
  join assessments a on a.class_id=c.class_id and a.subject_id=s.subject_id and a.term_id=e.term_id and a.assessment_type='MIDTERM'
  join scores sc on sc.assessment_id=a.id and sc.student_id=c.student_id and sc.attempt=1
  where e.exam_type='MIDTERM' and c.score_value is not null and sc.value is not null and sc.value<>c.score_value""", '0')
chk('Ky CK da co diem (phai chua)', "select count(*) from exam_candidates c join exam_sessions e on e.id=c.session_id where e.exam_type='FINAL' and (c.score_value is not null or c.comment_value is not null)", '0')
chk('Diem danh buoi HS 0350 nam nay', "select count(*) from attendance_records ar join attendance_sessions s on s.id=ar.session_id join terms t on t.id=s.term_id join academic_years y on y.id=t.academic_year_id where y.is_current and ar.student_id=(select id from users where username in ('DS-HS-0350','demo_school_student_0350') limit 1)")
# ---------- M10 ----------
chk('Dot tuyen sinh', "select string_agg(intake_year||':'||status||':demo='||demo,', ' order by intake_year) from admission_campaigns")
chk('Ho so 2026 theo trang thai', "select string_agg(status||'='||n,',') from (select a.status,count(*) n from admission_applications a join admission_campaigns c on c.id=a.campaign_id where c.intake_year=2026 group by 1 order by 1) s")
chk('HS nhap hoc 2026 khong co ghi danh lop 10 nam hien tai', """select count(*) from admission_applications a join admission_campaigns c on c.id=a.campaign_id where c.intake_year=2026 and a.status='DA_NHAP_HOC'
  and not exists (select 1 from enrollments e join classes cl on cl.id=e.class_id join academic_years y on y.id=e.academic_year_id where e.student_id=a.student_id and y.is_current and cl.grade_level=10)""", '0')
chk('HS lop 10 hien tai khong co ho so 2026', """select count(*) from enrollments e join classes cl on cl.id=e.class_id join academic_years y on y.id=e.academic_year_id
  where y.is_current and cl.grade_level=10 and cl.name not like 'DEMO%' and not exists (select 1 from admission_applications a where a.student_id=e.student_id)""", '0')
chk('Ma tra cuu luu dang ro (khong bam)', "select count(*) from information_schema.columns where table_name='admission_applications' and column_name in ('lookup_code','code_plain')", '0')
chk('Nam hien tai van la 2026-2027', "select name from academic_years where is_current")

# ---------- API ----------
gv, gx = session('demo_school_staff_0046')  # giao vu
api('GiaoVu dot tuyen sinh', gv, gx, 'GET', '/admission/campaigns', show=lambda d: [(c.get('intakeYear'), c.get('status'), c.get('statusLabel')) for c in (d if isinstance(d, list) else d.get('items', []))])
code, camps = call(gv, gx, 'GET', '/admission/campaigns')
camps = camps if isinstance(camps, list) else camps.get('items', [])
c27 = next((c for c in camps if c.get('intakeYear') == 2027), None)
if c27:
    api('Xep lop nhap dot 2027 (preview)', gv, gx, 'POST', f"/admission/campaigns/{c27['id']}/placement/preview", {},
        show=lambda d: {'lop': len(d.get('classes', [])), 'si_so': sorted({x.get('size') for x in d.get('classes', [])}), 'to_hop_moi_lop': all(isinstance(x.get('combinationCode'), str) for x in d.get('classes', [])), 'chua_xep': len(d.get('unassigned', []))})
cur = Q("select id from academic_years where is_current")
api('Ket chuyen preview nam hien tai (phai co blockers)', gv, gx, 'POST', '/rollover/preview',
    {'sourceYearId': int(cur), 'targetYearName': '2027-2028', 'startDate': '2027-09-05', 'endDate': '2028-05-31',
     'terms': [{'name': 'Học kỳ I', 'startDate': '2027-09-05', 'endDate': '2028-01-15'}, {'name': 'Học kỳ II', 'startDate': '2028-01-16', 'endDate': '2028-05-31'}]},
    show=lambda d: {'canConfirm': d.get('canConfirm'), 'blockers': [b.get('message') for b in d.get('blockers', [])][:3], 'counts': d.get('counts')})
chk('Nam hien tai sau preview (khong doi)', "select name from academic_years where is_current")
hs, hx = session('demo_school_student_0350')
api('HS xem dot tuyen sinh (phai 403)', hs, hx, 'GET', '/admission/campaigns')
api('HS goi rollover preview (phai 403)', hs, hx, 'POST', '/rollover/preview', {'sourceYearId': int(cur)})
cj = http.cookiejar.CookieJar(); g = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj)); g.open(BASE + '/auth/csrf').read()
gxs = next(c.value for c in cj if 'XSRF' in c.name.upper())
codes = [call(g, gxs, 'POST', '/public/admission/lookup', {'lookupCode': f'SAI{i:07d}'})[0] for i in range(12)]
out.append(f'[API] Khach tra ma sai 12 lan: {codes}')
gvb, gvbx = session('demo_school_staff_0005')
api('GV so dau bai tuan 12 cua toi', gvb, gvbx, 'GET', '/lesson-logs/my-lessons?termId=1&weekNumber=12',
    show=lambda d: {'so_tiet': len(d if isinstance(d, list) else d.get('items', [])), 'nhan': list({(x.get('deliveryTypeLabel'), x.get('statusLabel')) for x in (d if isinstance(d, list) else [])})[:3]})
api('GV xem thong ke so dau bai (phai 403)', gvb, gvbx, 'GET', '/lesson-logs/stats?termId=1')
api('Giao vu thong ke so dau bai', gv, gx, 'GET', '/lesson-logs/stats?termId=1', show=lambda d: {k: d.get(k) for k in list(d.keys())[:6]} if isinstance(d, dict) else str(d)[:150])
open('m8m10_qc.txt', 'w', encoding='utf-8').write('\n'.join(out))
print(len(out), 'muc')
