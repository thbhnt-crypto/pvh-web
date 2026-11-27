"""Durable ingestion queue. Run separately with: python -m app.worker."""
import logging
import gc
import threading
import time
import uuid
from contextlib import contextmanager

from app.knowledge import connect_db

logger = logging.getLogger(__name__)
LEASE_SECONDS = 60
JOB_TIMEOUT_SECONDS = 300
MAX_ATTEMPTS = 3


class LeaseLost(Exception):
    pass


def enqueue(source_id, revision, data, mime):
    with connect_db() as conn:
        row = conn.execute("""
            insert into ai_ingestion_jobs(id,source_id,revision,data,mime)
            values (%s,%s,%s,%s,%s)
            on conflict(source_id,revision) do update set
              data=case when ai_ingestion_jobs.status in ('FAILED','STALE','CANCELLED') then excluded.data else ai_ingestion_jobs.data end,
              attempts=case when ai_ingestion_jobs.status in ('FAILED','STALE','CANCELLED') then 0 else ai_ingestion_jobs.attempts end,
              available_at=case when ai_ingestion_jobs.status in ('FAILED','STALE','CANCELLED') then clock_timestamp() else ai_ingestion_jobs.available_at end,
              status=case when ai_ingestion_jobs.status in ('FAILED','STALE','CANCELLED') then 'QUEUED' else ai_ingestion_jobs.status end
            returning id,status
        """, (uuid.uuid4(), source_id, revision, data, mime)).fetchone()
    return {'jobId': str(row[0]), 'status': 'READY' if row[1] == 'DONE' else 'QUEUED'}


def claim():
    from psycopg.rows import dict_row
    with connect_db() as conn, conn.cursor(row_factory=dict_row) as cursor:
        return cursor.execute("""
            with candidate as (
              select id from ai_ingestion_jobs
              where (status='QUEUED' and available_at<=clock_timestamp())
                 or (status='RUNNING' and lease_until<=clock_timestamp())
              order by available_at,id for update skip locked limit 1
            )
            update ai_ingestion_jobs j set status='RUNNING',attempts=attempts+1,
              lease_token=%s,lease_until=clock_timestamp()+%s*interval '1 second',updated_at=clock_timestamp()
            from candidate c where j.id=c.id returning j.*
        """, (uuid.uuid4(), LEASE_SECONDS)).fetchone()


def require_lease(conn, job):
    row = conn.execute("""select id from ai_ingestion_jobs where id=%s
        and status='RUNNING' and lease_token=%s and lease_until>clock_timestamp() for update""",
        (job['id'], job['lease_token'])).fetchone()
    if row is None:
        raise LeaseLost('Ingestion lease expired or was replaced')


def complete(conn, job, status):
    conn.execute("""update ai_ingestion_jobs set status=%s,data=null,lease_token=null,
        lease_until=null,last_error=null,updated_at=clock_timestamp() where id=%s""", (status, job['id']))


def fail(job, error):
    # Every operation taking both locks uses source -> job, matching ingestion/revocation.
    with connect_db() as conn:
        source = conn.execute('select enabled,revision from knowledge_sources where id=%s for update',
                              (job['source_id'],)).fetchone()
        require_lease(conn, job)
        if source != (True, job['revision']):
            complete(conn, job, 'STALE')
            return
        terminal = job['attempts'] >= MAX_ATTEMPTS
        status = 'FAILED' if terminal else 'QUEUED'
        conn.execute("""update ai_ingestion_jobs set status=%s,last_error=%s,
            data=case when %s then null else data end,lease_token=null,lease_until=null,
            available_at=clock_timestamp()+%s*interval '1 second',updated_at=clock_timestamp() where id=%s""",
            (status, type(error).__name__[:128], terminal, 5 * 2 ** (job['attempts'] - 1), job['id']))
        conn.execute('update knowledge_sources set ingest_status=%s,ingest_error=%s where id=%s',
                     (status, type(error).__name__[:128], job['source_id']))


@contextmanager
def heartbeat(job):
    stopped = threading.Event()
    deadline = time.monotonic() + JOB_TIMEOUT_SECONDS

    def renew():
        while not stopped.wait(LEASE_SECONDS / 4):
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                return
            try:
                with connect_db() as conn:
                    row = conn.execute("""update ai_ingestion_jobs
                        set lease_until=clock_timestamp()+%s*interval '1 second',updated_at=clock_timestamp()
                        where id=%s and status='RUNNING' and lease_token=%s
                          and lease_until>clock_timestamp() returning id""",
                        (min(LEASE_SECONDS, remaining), job['id'], job['lease_token'])).fetchone()
                    if row is None:
                        return
            except Exception:
                logger.warning('Could not renew ingestion lease', exc_info=True)

    thread = threading.Thread(target=renew, daemon=True)
    thread.start()
    try:
        yield
    finally:
        stopped.set()
        thread.join(timeout=10)


def run_one():
    from app.knowledge import ingest
    job = claim()
    if job is None:
        return False
    try:
        with heartbeat(job):
            if job['attempts'] > MAX_ATTEMPTS:
                raise RuntimeError('Retry budget exhausted after worker loss')
            ingest(job['source_id'], job['revision'], job['data'], job['mime'], job=job)
    except LeaseLost:
        logger.info('Discarded stale ingestion worker result for job %s', job['id'])
    except Exception as error:
        try:
            fail(job, error)
        except LeaseLost:
            logger.info('Lease replaced before recording job failure %s', job['id'])
    return True


def start_worker():
    logging.basicConfig(level=logging.INFO)
    while True:
        try:
            if not run_one():
                from app.knowledge import encoder
                if encoder.cache_info().currsize:
                    encoder.cache_clear()
                    gc.collect()
                time.sleep(1)
        except Exception:
            logger.exception('Queue unavailable; retrying')
            time.sleep(5)


if __name__ == '__main__':
    start_worker()
