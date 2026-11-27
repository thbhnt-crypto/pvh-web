"""Real PostgreSQL queue/transactions; synthetic encoder tests fencing, not model quality."""
import base64
import json
import os
import subprocess
import sys
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from app.knowledge import connect_db, ingest
from app import worker
from app.main import app
from app.security import internal_context

pytestmark = pytest.mark.skipif(os.getenv('LIVE_POSTGRES_TEST') != 'true', reason='Requires dedicated native PostgreSQL test DB')
DATA = base64.b64encode(b'School policy test document').decode()


@pytest.fixture
def source():
    with connect_db() as conn:
        database = conn.execute('select current_database()').fetchone()[0]
        assert database.endswith('_test') and 'demo' not in database and 'prod' not in database
        assert conn.execute("select count(*) from ai_ingestion_jobs where status in ('QUEUED','RUNNING')").fetchone()[0] == 0, 'Do not consume unrelated pending jobs'
        name = 'queue-test-' + uuid.uuid4().hex
        user = conn.execute("insert into users(username,email,password_hash,full_name) values(%s,%s,'unused','Queue test') returning id", (name, name+'@example.test')).fetchone()[0]
        source_id = conn.execute("""insert into knowledge_sources(source_type,source_id,revision,title,classification,approved_by)
            values('CONTENT',%s,1,'Synthetic queue test','SCHOOL_KNOWLEDGE',%s) returning id""", (user, user)).fetchone()[0]
    try:
        yield source_id
    finally:
        with connect_db() as conn:
            conn.execute('delete from ai_ingestion_jobs where source_id=%s', (source_id,))
            conn.execute('delete from knowledge_chunks where source_id=%s', (source_id,))
            conn.execute('delete from knowledge_sources where id=%s', (source_id,))
            conn.execute('delete from users where id=%s', (user,))


@pytest.fixture
def synthetic_encoder():
    class Tokenizer:
        def encode(self, text, **kwargs): return [1, 2, 3]
        def decode(self, tokens, **kwargs): return 'Synthetic school policy'
    class Encoder:
        tokenizer = Tokenizer()
        max_seq_length = 256
        def encode(self, pieces, **kwargs): return [[1.0] + [0.0]*383 for _ in pieces]
    with patch('app.knowledge.encoder', return_value=Encoder()):
        yield


def enqueue(source):
    return worker.enqueue(source, 1, DATA, 'text/plain')


def expire(job):
    with connect_db() as conn:
        conn.execute("update ai_ingestion_jobs set lease_until=clock_timestamp()-interval '1 second' where id=%s", (job['id'],))


def states(source):
    with connect_db() as conn:
        return conn.execute('select ingest_status from knowledge_sources where id=%s', (source,)).fetchone()[0], conn.execute('select status,attempts,data from ai_ingestion_jobs where source_id=%s', (source,)).fetchone()


def test_concurrent_enqueue_and_claim_are_idempotent(source):
    with ThreadPoolExecutor(max_workers=8) as pool:
        jobs = list(pool.map(lambda _: enqueue(source), range(24)))
    assert len({j['jobId'] for j in jobs}) == 1
    with ThreadPoolExecutor(max_workers=8) as pool:
        claims = list(pool.map(lambda _: worker.claim(), range(24)))
    assert sum(j is not None for j in claims) == 1
    assert next(j for j in claims if j)['attempts'] == 1


def test_enqueue_does_not_wait_for_backend_source_lock(source):
    with connect_db() as conn:
        conn.execute('select id from knowledge_sources where id=%s for update', (source,))
        result = subprocess.run([sys.executable, '-c', f'from app.worker import enqueue; print(enqueue({source},1,{DATA!r},"text/plain"))'], capture_output=True, text=True, timeout=8)
        assert result.returncode == 0, result.stderr
        assert 'QUEUED' in result.stdout


def test_process_exit_and_restart_reclaims_job_and_fences_old_worker(source, synthetic_encoder):
    enqueue(source)
    # Claim in a separate process, then exit without acknowledging the job.
    result = subprocess.run([sys.executable, '-c', 'import json; from app.worker import claim; print(json.dumps(claim(),default=str))'], capture_output=True, text=True, timeout=8)
    assert result.returncode == 0, result.stderr
    old = json.loads(result.stdout)
    expire(old)
    new = worker.claim()
    assert str(new['id']) == old['id'] and str(new['lease_token']) != old['lease_token']
    ingest(source, 1, DATA, 'text/plain', job=new)
    with pytest.raises(worker.LeaseLost):
        ingest(source, 1, DATA, 'text/plain', job=old)
    with pytest.raises(worker.LeaseLost):
        worker.fail(old, RuntimeError())
    assert states(source) == ('READY', ('DONE', 2, None))
    assert enqueue(source)['status'] == 'READY'
    with connect_db() as conn:
        assert conn.execute('select count(*) from knowledge_chunks where source_id=%s', (source,)).fetchone()[0] == 1


def test_retry_backoff_and_terminal_failure(source):
    enqueue(source)
    for attempt in range(1, 4):
        with patch('app.knowledge.encoder', side_effect=RuntimeError('offline')):
            assert worker.run_one()
        status, job = states(source)
        assert job[1] == attempt
        if attempt < 3:
            assert status == 'QUEUED' and job[0] == 'QUEUED' and job[2] == DATA
            assert worker.claim() is None
            with connect_db() as conn:
                delay = conn.execute('select extract(epoch from available_at-clock_timestamp()) from ai_ingestion_jobs where source_id=%s', (source,)).fetchone()[0]
                assert 0 < delay <= 5 * 2 ** (attempt - 1)
                conn.execute("update ai_ingestion_jobs set available_at=clock_timestamp()-interval '1 second' where source_id=%s", (source,))
        else:
            assert status == 'FAILED' and job[0] == 'FAILED' and job[2] is None
    assert enqueue(source)['status'] == 'QUEUED'
    assert states(source)[1][1] == 0


def test_crashed_final_attempt_is_failed_without_fourth_execution(source):
    enqueue(source)
    with connect_db() as conn:
        conn.execute("update ai_ingestion_jobs set attempts=3,status='RUNNING',lease_until=clock_timestamp()-interval '1 second' where source_id=%s", (source,))
    with patch('app.knowledge.ingest') as ingestion:
        assert worker.run_one()
        ingestion.assert_not_called()
    assert states(source) == ('FAILED', ('FAILED', 4, None))


@pytest.mark.parametrize('change', ['disabled', 'revision'])
def test_revoked_or_changed_source_cannot_commit(source, synthetic_encoder, change):
    enqueue(source)
    job = worker.claim()
    with connect_db() as conn:
        if change == 'disabled':
            conn.execute('update knowledge_sources set enabled=false where id=%s', (source,))
        else:
            conn.execute('update knowledge_sources set revision=2 where id=%s', (source,))
    assert ingest(source, 1, DATA, 'text/plain', job=job)['status'] == 'STALE'
    assert states(source)[1] == ('STALE', 1, None)
    with connect_db() as conn:
        assert conn.execute('select count(*) from knowledge_chunks where source_id=%s', (source,)).fetchone()[0] == 0


def test_chunk_replacement_and_completion_are_atomic(source, synthetic_encoder):
    enqueue(source)
    job = worker.claim()
    ingest(source, 1, DATA, 'text/plain', job=job)
    with connect_db() as conn:
        previous = conn.execute('select id from knowledge_chunks where source_id=%s', (source,)).fetchall()
        conn.execute("update ai_ingestion_jobs set status='FAILED' where source_id=%s", (source,))
    enqueue(source)
    job = worker.claim()
    with patch('app.knowledge.vector_literal', side_effect=ValueError('bad vector')):
        with pytest.raises(ValueError):
            ingest(source, 1, DATA, 'text/plain', job=job)
    with connect_db() as conn:
        assert conn.execute('select id from knowledge_chunks where source_id=%s', (source,)).fetchall() == previous
    assert states(source)[1][0] == 'RUNNING'


def test_heartbeat_extends_lease_and_stops_at_deadline(source, monkeypatch):
    monkeypatch.setattr(worker, 'LEASE_SECONDS', 1)
    monkeypatch.setattr(worker, 'JOB_TIMEOUT_SECONDS', 2)
    enqueue(source)
    job = worker.claim()
    with worker.heartbeat(job):
        time.sleep(1.2)
        assert worker.claim() is None
        time.sleep(1.1)
        replacement = worker.claim()
        assert replacement is not None and replacement['lease_token'] != job['lease_token']


def test_api_contract_and_live_database_readiness(source):
    # In-process HTTP transport; only auth is overridden, queue and DB are real.
    app.dependency_overrides[internal_context] = lambda: {'scope': 'ingest'}
    try:
        with TestClient(app) as client:
            response = client.post('/internal/ai/ingest', json={'sourceId': source, 'revision': 1, 'data': DATA, 'mime': 'text/plain'})
            assert response.status_code == 202
            assert response.json()['status'] == 'QUEUED'
            uuid.UUID(response.json()['jobId'])
            assert client.get('/health/ready').status_code == 200
    finally:
        app.dependency_overrides.clear()
