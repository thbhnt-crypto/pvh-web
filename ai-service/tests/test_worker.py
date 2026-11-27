from unittest.mock import patch
import pytest
from fastapi import HTTPException
from app.ai_api import Ingest, ingest
from app.worker import run_one


def test_idle_worker_does_not_load_encoder():
    with patch('app.worker.claim', return_value=None), patch('app.knowledge.encoder') as encoder:
        assert run_one() is False
        encoder.assert_not_called()


def test_enqueue_database_failure_returns_503():
    with patch('app.ai_api.enqueue', side_effect=RuntimeError('offline')):
        with pytest.raises(HTTPException) as error:
            ingest(Ingest(sourceId=1, revision=1, data='YQ==', mime='text/plain'), {'scope': 'ingest'})
        assert error.value.status_code == 503
