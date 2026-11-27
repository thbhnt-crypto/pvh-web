"""Bounded live acceptance on the disposable package DB; never targets the main DB."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from io import StringIO
from pathlib import Path
from urllib.parse import unquote
import csv
import json
import os
import time

import httpx
import psycopg

BASE = 'http://127.0.0.1:5174/api/v1'
TOKEN = str(time.time_ns())[-12:]

def call(client, method, path, body=None, *, params=None, files=None, status=200):
    headers = {'X-XSRF-TOKEN': unquote(client.cookies['XSRF-TOKEN'])} if method != 'GET' else {}
    response = client.request(method, path, json=body, params=params, files=files, headers=headers)
    assert response.status_code == status, (method, path, response.status_code, response.text[:300])
    return response.json().get('data')

def concurrent(clients, action):
    with ThreadPoolExecutor(max_workers=len(clients)) as pool:
        return list(pool.map(action, enumerate(clients)))

with ExitStack() as stack:
    db = stack.enter_context(psycopg.connect(host=os.environ['POSTGRES_HOST'], port=os.environ['POSTGRES_PORT'],
        dbname=os.environ['POSTGRES_DB'], user=os.environ['POSTGRES_USER'],
        password=os.getenv('POSTGRES_PASSWORD', ''), autocommit=True))
    assert db.info.dbname == 'pvh_package_demo_20261111', 'Refuse to mutate any other DB'
    def login(username, password):
        client = stack.enter_context(httpx.Client(base_url=BASE, timeout=300))
        client.get('/auth/csrf').raise_for_status()
        call(client, 'POST', '/auth/login', {'username': username, 'password': password})
        client.get('/auth/csrf').raise_for_status()
        return client
    host = login('principal', 'Principal@123')
    office = login('giao_vu', 'Staff@123')
    other = login('student_other', 'Student@123')
    names = ['student'] + [f'demo_student_{i:02}' for i in range(2, 41)]
    with ThreadPoolExecutor(max_workers=8) as pool:
        pupils = list(pool.map(lambda name: login(name, 'Student@123'), names))
    year = next(y['id'] for y in call(host, 'GET', '/academic-years') if y['isCurrent'])
    class_id = db.execute("select id from classes where academic_year_id=%s and name='DEMO-12A1'", (year,)).fetchone()[0]
    term = next(t['id'] for t in call(host, 'GET', f'/academic-years/{year}/terms') if t['isCurrent'])
    assert db.execute("select count(*) from enrollments where class_id=%s and status='STUDYING'", (class_id,)).fetchone()[0] == 40
    qids = []
    for i in range(5):
        q = call(host, 'POST', '/teacher/questions', {'classId': class_id, 'termId': term, 'subjectId': 'TOAN',
            'question': f'DEMO Quiz40 {TOKEN}, câu {i+1}', 'options': ['A', 'B', 'C', 'D'],
            'correctIndex': i % 4, 'explanation': f'DEMO — lời giải {i+1}', 'version': 0})
        qids.append(q['id'])
    room_input = {'classId': class_id, 'termId': term, 'subjectId': 'TOAN', 'questionIds': qids, 'secondsPerQuestion': 300}
    room = call(host, 'POST', '/teacher/games', room_input)
    room_id = room['id']
    call(pupils[0], 'GET', f'/games/{room_id}', status=403)
    call(other, 'POST', '/student/games/join', {'pin': room['pin']}, status=403)
    joined = concurrent(pupils, lambda item: call(item[1], 'POST', '/student/games/join', {'pin': room['pin']}))
    assert all(not r['host'] and not r['leaders'] and not r['results'] for r in joined)
    room = call(host, 'GET', f'/games/{room_id}')
    assert room['participantCount'] == 40
    assert call(pupils[0], 'POST', '/student/games/join', {'pin': room['pin']})['participantCount'] == 40
    assert db.execute('select count(*), count(distinct student_id) from game_participants where room_id=%s', (room_id,)).fetchone() == (40, 40)
    print('PASS Quiz40: 40 real accounts joined concurrently with no retries/lost participants; wrong class and pre-join read blocked; rejoin idempotent.', flush=True)
    expected = [0] * 40
    for index in range(5):
        room = call(host, 'PUT', f'/teacher/games/{room_id}/next', {'version': room['version'], 'notes': 'DEMO kiểm tra Quiz40'})
        assert room['status'] == 'QUESTION' and room['currentIndex'] == index
        assert set(room['question']) == {'position', 'question', 'options'} and not room['results']
        if index == 0:
            call(other, 'POST', f'/student/games/{room_id}/answer', {'questionIndex': 0, 'answerIndex': 0}, status=403)
            call(pupils[0], 'POST', f'/student/games/{room_id}/answer', {'questionIndex': 0, 'answerIndex': 5}, status=400)
        else:
            call(pupils[0], 'POST', f'/student/games/{room_id}/answer', {'questionIndex': index-1, 'answerIndex': 0}, status=400)
        def answer(item):
            number, client = item
            correct = (number + index) % 4 != 0
            expected[number] += int(correct)
            response = call(client, 'POST', f'/student/games/{room_id}/answer',
                {'questionIndex': index, 'answerIndex': index % 4 if correct else (index+1) % 4})
            assert response['answered'] and not response['results'] and not response['leaders']
        concurrent(pupils, answer)
        call(pupils[0], 'POST', f'/student/games/{room_id}/answer', {'questionIndex': index, 'answerIndex': 0}, status=409)
        assert db.execute('select count(*) from game_responses where room_id=%s and question_index=%s', (room_id, index)).fetchone()[0] == 40
        room = call(host, 'GET', f'/games/{room_id}')
    room = call(host, 'PUT', f'/teacher/games/{room_id}/next', {'version': room['version'], 'notes': 'DEMO kết thúc Quiz40'})
    assert room['status'] == 'FINISHED' and len(room['results']) == 5 and len(room['leaders']) == 40
    pupil_ids = [call(client, 'GET', '/auth/me')['id'] for client in pupils]
    by_id = {r['studentId']: r for r in room['leaders']}
    for student_id, score in zip(pupil_ids, expected):
        assert by_id[student_id]['correct'] == score and by_id[student_id]['answered'] == 5
    assert db.execute('select count(*), count(*) filter(where is_correct) from game_responses where room_id=%s', (room_id,)).fetchone() == (200, 150)
    assert len(call(pupils[0], 'GET', f'/games/{room_id}')['results']) == 5
    print('PASS Quiz40: five questions x40 concurrent answers =200 unique rows,150 correct; duplicate/stale/invalid/outsider answers blocked; results hidden until finish, all40 scores match SQL.', flush=True)
    expiry = call(host, 'POST', '/teacher/games', {**room_input, 'questionIds': qids[:1], 'secondsPerQuestion': 10})
    call(pupils[0], 'POST', '/student/games/join', {'pin': expiry['pin']})
    expiry = call(host, 'GET', f"/games/{expiry['id']}")
    expiry = call(host, 'PUT', f"/teacher/games/{expiry['id']}/next", {'version': expiry['version'], 'notes': 'DEMO kiểm tra hạn trả lời'})
    time.sleep(10.2)
    call(pupils[0], 'POST', f"/student/games/{expiry['id']}/answer", {'questionIndex': 0, 'answerIndex': 0}, status=400)
    assert db.execute('select count(*) from game_responses where room_id=%s', (expiry['id'],)).fetchone()[0] == 0
    call(host, 'PUT', f"/teacher/games/{expiry['id']}/cancel", {'version': expiry['version'], 'notes': 'DEMO hoàn tất kiểm tra'})
    print('PASS Quiz: real10-second deadline elapsed; late answer rejected without writing a response. This is bounded functional concurrency, not a load/latency benchmark.', flush=True)

    csv_class = call(office, 'POST', '/classes', {'academicYearId': year, 'name': f'DEMO-CSV-{TOKEN}', 'gradeLevel': 12}, status=201)
    class_csv = csv_class['id']
    headers = ['studentCode', 'fullName', 'dateOfBirth', 'gender', 'email', 'identityNumber', 'address']
    rows = [[f'C{TOKEN}_{i:03}', f'DEMO — Nguyễn Văn {i:03}', '2009-01-01', 'NAM' if i % 2 else 'NU',
        f'c{TOKEN}_{i:03}@example.test', f'8{TOKEN[-8:]}{i:03}', f'DEMO địa chỉ {i}'] for i in range(1, 501)]
    rows[0][1] = 'DEMO — Nguyễn "Văn", Một'
    rows[0][-1] = 'DEMO — dòng 1, có dấu phẩy\r\ndòng 2'
    rows[1][1] = '=DEMO_FORMULA()'
    def encode_csv(values):
        buffer = StringIO(newline='')
        writer = csv.writer(buffer, lineterminator='\r\n')
        writer.writerow(headers); writer.writerows(values)
        return ('\ufeff' + buffer.getvalue()).encode('utf-8')
    def import_csv(values, mode):
        return call(office, 'POST', '/students/import-csv', files={'file': ('DEMO500.csv', encode_csv(values), 'text/csv')},
            params={'academicYearId': year, 'classId': class_csv, 'mode': mode})
    def counts():
        return db.execute('select (select count(*) from users),(select count(*) from students),(select count(*) from enrollments)').fetchone()
    before = counts()
    invalid = [row.copy() for row in rows]
    invalid[-3][2] = '2009-02-30'
    invalid[-2][0], invalid[-2][4], invalid[-2][5] = rows[0][0], rows[0][4], rows[0][5]
    invalid[-1][4] = db.execute("select email from users where username='student'").fetchone()[0]
    rejected = import_csv(invalid, 'apply')
    assert not rejected['valid'] and rejected['importedCount'] == 0 and counts() == before
    errors = {(error['row'], error['field']) for error in rejected['errors']}
    assert {(499, 'dateOfBirth'), (500, 'studentCode'), (500, 'email'), (500, 'identityNumber'), (501, 'email')} <= errors
    valid = import_csv(rows, 'validate')
    assert valid['valid'] and valid['totalRows'] == valid['acceptedRows'] == 500 and valid['importedCount'] == 0 and counts() == before
    print('PASS CSV500: invalid final rows report date/code/email/CCCD errors with zero partial writes; valid UTF-8/BOM/quoted comma/newline500 rows validate without writes. Applying500 now.', flush=True)
    applied = import_csv(rows, 'apply')
    assert applied['valid'] and applied['importedCount'] == 500 and counts() == tuple(value+500 for value in before)
    raw = db.execute('select s.student_code,u.full_name,s.date_of_birth,s.gender,s.identity_number,c.name,u.email,s.address from students s join users u on u.id=s.id join enrollments e on e.student_id=s.id join classes c on c.id=e.class_id where e.class_id=%s order by s.student_code', (class_csv,)).fetchall()
    assert len(raw) == 500
    assert raw[0][1] == rows[0][1] and raw[0][7] == rows[0][6]
    class_rows = call(office, 'GET', '/classes', params={'academicYearId': year, 'q': csv_class['name']})
    assert next(c for c in class_rows if c['id'] == class_csv)['studentCount'] == 500
    again = import_csv(rows, 'apply')
    assert not again['valid'] and again['importedCount'] == 0 and counts() == tuple(value+500 for value in before)
    response = office.get('/students/export-csv', params={'academicYearId': year, 'classId': class_csv})
    assert response.status_code == 200 and response.content.startswith(b'\xef\xbb\xbf')
    exported = list(csv.reader(StringIO(response.content.decode('utf-8-sig'), newline='')))
    def safe(value):
        value = '' if value is None else str(value)
        stripped = value.lstrip()
        return "'"+value if (stripped and stripped[0] in '=+-@') or value.startswith(('\t', '\r')) else value
    assert exported[0] == ['studentCode', 'fullName', 'dateOfBirth', 'gender', 'identityNumber', 'className']
    assert exported[1:] == [[safe(v) for v in row[:6]] for row in raw]
    assert exported[2][1] == "'=DEMO_FORMULA()"
    Path('.runtime').mkdir(exist_ok=True)
    Path('.runtime/csv500-quiz40-fixtures.json').write_text(json.dumps({'kind': 'ISOLATED_FUNCTIONAL_ACCEPTANCE', 'database': db.info.dbname,
        'quizRoomId': room_id, 'participants': 40, 'questions': 5, 'answers': 200, 'correct': 150,
        'csvClassId': class_csv, 'imported': 500, 'countBefore': before, 'countAfter': counts(),
        'isLoadBenchmark': False}, ensure_ascii=False, indent=2), encoding='utf-8')
    print('PASS CSV500: apply wrote exactly500 users/students/enrollments; class count500; reimport writes0; full export500 matches SQL, UTF-8/quotes preserved and spreadsheet formula escaped. Main DB unchanged.', flush=True)
