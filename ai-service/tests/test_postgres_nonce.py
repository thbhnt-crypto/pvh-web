import asyncio
import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

import pytest
from fastapi import HTTPException
from starlette.requests import Request
from app.security import consume_nonce, internal_context
from app.knowledge import connect_db


def test_database_failure_rejects_internal_authorization():
    async def receive():
        return {'type': 'http.request', 'body': b'{}'}
    request = Request({'type': 'http', 'method': 'POST', 'path': '/internal/ai/retrieve',
                       'headers': [(b'authorization', b'Bearer test')]}, receive)
    with patch('app.security.verify_token', side_effect=lambda *args: args[-1](str(uuid.uuid4()))), \
         patch('app.security.connect_db', side_effect=RuntimeError('database unavailable')):
        with pytest.raises(HTTPException) as error:
            asyncio.run(internal_context(request))
    assert error.value.status_code == 503


@pytest.mark.skipif(os.getenv('LIVE_POSTGRES_TEST') != 'true', reason='Requires dedicated native PostgreSQL test database')
def test_concurrent_nonce_consumption_and_expiry_cleanup():
    # Refuse application/demo DBs before any mutation.
    with connect_db() as conn:
        database = conn.execute('select current_database()').fetchone()[0]
        assert database.endswith('_test') and 'demo' not in database and 'prod' not in database
    nonce = str(uuid.uuid4())
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(lambda _: consume_nonce(nonce), range(24)))
    assert results.count(True) == 1
    assert results.count(False) == 23
    expired = str(uuid.uuid4())
    with connect_db() as conn:
        conn.execute("insert into ai_request_nonces(jti,expires_at) values (%s,clock_timestamp()-interval '1 second')", (expired,))
    assert consume_nonce(str(uuid.uuid4()))
    with connect_db() as conn:
        assert conn.execute('select count(*) from ai_request_nonces where jti=%s', (expired,)).fetchone()[0] == 0
        assert conn.execute('select count(*) from ai_request_nonces where jti=%s', (nonce,)).fetchone()[0] == 1
        conn.execute('delete from ai_request_nonces where jti=%s', (nonce,))
