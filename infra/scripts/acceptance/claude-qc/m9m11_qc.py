import json, urllib.request, urllib.error
exec(open('m8m10_qc.py', encoding='utf-8').read().split('# ---------- M8: so dau bai ----------')[0])

# ---------- M9: khoan thu ----------
chk('Danh muc khoan thu nam hien tai', "select string_agg(fee_group||':'||amount_vnd,', ' order by fee_group) from fee_categories c join academic_years y on y.id=c.academic_year_id where y.is_current")
chk('Hoc phi nam hien tai > 0 (phai 0)', "select count(*) from fee_categories c join academic_years y on y.id=c.academic_year_id where y.is_current and fee_group='TUITION' and amount_vnd>0", '0')
chk('Phieu thu theo trang thai', "select string_agg(status||'='||n,',') from (select status,count(*) n from fee_invoices group by 1 order by 1) s")
chk('Phieu nop vuot so phai nop', "select count(*) from fee_invoices where paid_amount_vnd>payable_amount_vnd", '0')
chk('Phieu PAID nhung chua du', "select count(*) from fee_invoices where status='PAID' and paid_amount_vnd<>payable_amount_vnd", '0')
chk('Tong dong chi tiet != tong phieu', "select count(*) from fee_invoices i where payable_amount_vnd <> (select coalesce(sum(payable_amount_vnd),0) from fee_invoice_items it where it.invoice_id=i.id)", '0')
# ---------- M9: y te, thong bao, CSVC ----------
chk('Ho so suc khoe', "select count(*) from student_health_profiles")
chk('Luot den phong y te', "select count(*) from medical_room_visits")
chk('Tin kenh ngoai chua so tien/diem/trieu chung', """select count(*) from multichannel_deliveries where channel<>'IN_APP' and (body ~ '[0-9]{2,3}[.][0-9]{3} ?(đ|VND|vnđ)' or body ~* '(sốt|ho|đau|nôn|chóng mặt)' or body ~ 'điểm [0-9]')""", '0')
chk('Tin theo kenh', "select string_agg(channel||'='||n,',') from (select channel,count(*) n from multichannel_deliveries group by 1 order by 1) s")
chk('Dat phong trung TKB cong bo', """select count(*) from facility_bookings b join timetable_entries te on te.room_id=b.room_id
  join timetable_versions v on v.id=te.version_id and v.status='PUBLISHED' join terms t on t.id=v.term_id
  where b.status='CONFIRMED' and b.booking_date between t.start_date and t.end_date and extract(isodow from b.booking_date)=te.day_of_week+0
  and b.session=te.session and te.period_no between b.start_period and b.end_period""")
chk('Thiet bi / phieu hong', "select (select count(*) from facility_assets)||' thiet bi, '||(select count(*) from facility_maintenance_tickets)||' phieu hong, '||(select count(*) from facility_bookings)||' luot dat'")
chk('Diem danh nam nay so ngay', "select count(distinct session_date) from attendance_sessions where session_date>='2026-09-01'")
# ---------- M11 ----------
chk('Ho so kiem tra lai theo nam', "select string_agg(n::text,',') from (select count(*) n from retest_cases group by academic_year_id order by academic_year_id) s")
chk('Ho so thi TN theo trang thai', "select string_agg(e||':'||st||'='||n,', ') from (select ge.id e,gc.status st,count(*) n from graduation_candidates gc join graduation_exams ge on ge.id=gc.exam_id group by 1,2 order by 1,2) s")
chk('Quyet dinh TN M11 lech bang rollover', "select count(*) from graduation_candidates gc join graduation_exams ge on ge.id=gc.exam_id where gc.decision_reference is not null and not exists (select 1 from year_rollover_graduations g where g.student_id=gc.student_id)")

# ---------- API ----------
gvcn_user = Q("select u.username from classes c join academic_years y on y.id=c.academic_year_id join users u on u.id=c.homeroom_teacher_id where y.is_current and c.name='12A1'")
cls12 = Q("select c.id from classes c join academic_years y on y.id=c.academic_year_id where y.is_current and c.name='12A1'")
sid = Q("select id from users where username in ('DS-HS-0350','demo_school_student_0350') limit 1")
if gvcn_user:
    gc, gcx = session(gvcn_user)
    api(f'GVCN {gvcn_user} xem chi tiet suc khoe HS (phai 403)', gc, gcx, 'GET', f'/health/students/{sid}')
    api('GVCN xem canh bao lop', gc, gcx, 'GET', f'/health/classes/{cls12}/alerts', show=lambda d: {'keys': sorted(list((d[0] if isinstance(d, list) and d else (d.get('items') or [{}])[0] if isinstance(d, dict) else {}).keys()))})
yt, ytx = session('demo_school_staff_0051')
before = Q("select count(*) from audit_logs where action='HEALTH_RECORD_READ'")
api('Y te xem chi tiet HS', yt, ytx, 'GET', f'/health/students/{sid}', show=lambda d: 'co du lieu' if d else 'rong')
after = Q("select count(*) from audit_logs where action='HEALTH_RECORD_READ'")
out.append(f'[DB] Audit HEALTH_RECORD_READ tang: {before} -> {after}')
out.append('[DB] Audit payload mau: ' + Q("select left(coalesce(payload::text,''),200) from audit_logs where action='HEALTH_RECORD_READ' order by id desc limit 1"))
ph, phx = session('demo_school_guardian_0337')
api('PH tat IN_APP (phai van bat)', ph, phx, 'PUT', '/notifications/preferences', {'inAppEnabled': False, 'emailEnabled': False, 'smsEnabled': False, 'zaloEnabled': False}, show=lambda d: {'inAppEnabled': d.get('inAppEnabled')})
api('PH xem khoan thu cua con', ph, phx, 'GET', '/fees/me', show=lambda d: str(d)[:220])
hs, hsx = session('demo_school_student_0350')
api('HS xem danh sach phieu thu toan truong (phai 403)', hs, hsx, 'GET', '/fees/invoices')
kt, ktx = session('demo_school_staff_0050')
api('Ke toan thong ke khoan thu', kt, ktx, 'GET', f'/fees/stats', show=lambda d: {k: d.get(k) for k in list(d.keys())[:6]} if isinstance(d, dict) else str(d)[:150])
gvu, gvux = session('demo_school_staff_0046')
y25 = Q("select id from academic_years where name like '%2025%2026%'")
api('Giao vu ho so kiem tra lai 2025-2026', gvu, gvux, 'GET', f'/retest/years/{y25}/cases', show=lambda d: f"{len(d if isinstance(d, list) else d.get('items', []))} ho so")
api('HS goi danh sach kiem tra lai (phai 403)', hs, hsx, 'GET', f'/retest/years/{y25}/cases')
api('HS xem dang ky thi TN cua minh', hs, hsx, 'GET', '/graduation/my-registrations', show=lambda d: str(d)[:250])
open('m9m11_qc.txt', 'w', encoding='utf-8').write('\n'.join(out))
print(len(out), 'muc')
