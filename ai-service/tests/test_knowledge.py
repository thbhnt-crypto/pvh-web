import hashlib
import time
import uuid
import jwt
import pytest
from app.security import verify_token
from app.knowledge import extract, chunks, bm25, rrf, vector_literal

SECRET = 'test-service-secret-with-at-least-32-bytes'
def token(body=b'{}', **overrides):
    now = int(time.time())
    claims = dict(iss='thpt-pvh-backend', aud='thpt-pvh-ai', sub='10', iat=now, exp=now+60, jti=str(uuid.uuid4()),
        method='POST', path='/internal/ai/generate', body_sha256=hashlib.sha256(body).hexdigest(), scope='generate')
    claims.update(overrides)
    return jwt.encode(claims, SECRET, algorithm='HS256')

def test_exact_binding_required_subject_scope_and_replay(monkeypatch):
    monkeypatch.setenv('SERVICE_JWT_SECRET', SECRET)
    seen = set()
    def consume(nonce):
        if nonce in seen: return False
        seen.add(nonce); return True
    signed = token()
    assert verify_token(signed,'POST','/internal/ai/generate',b'{}',consume)['sub'] == '10'
    with pytest.raises(ValueError): verify_token(signed,'POST','/internal/ai/generate',b'{}',consume)
    with pytest.raises(ValueError): verify_token(token(),'POST','/internal/ai/generate',b'{ }',consume)
    with pytest.raises(ValueError): verify_token(token(),'GET','/internal/ai/generate',b'{}',consume)
    with pytest.raises(ValueError): verify_token(token(exp=int(time.time())+61),'POST','/internal/ai/generate',b'{}',consume)
    for key in ['sub','scope']:
        claims = jwt.decode(token(), SECRET, algorithms=['HS256'], options={'verify_aud':False}); del claims[key]
        with pytest.raises(jwt.MissingRequiredClaimError): verify_token(jwt.encode(claims,SECRET,algorithm='HS256'),'POST','/internal/ai/generate',b'{}',consume)

def test_html_strips_scripts_and_empty_scanned_content_is_not_faked():
    assert 'malicious()' not in extract(b'<h1>Quy dinh</h1><script>malicious()</script>', 'text/html')
    with pytest.raises(ValueError): extract(b'<script>hidden</script>', 'text/html')
    with pytest.raises(ValueError): extract(b'PNG', 'image/png')
    assert extract(b'Keep <example> literally in plain text', 'text/plain') == 'Keep <example> literally in plain text'

def test_token_chunks_overlap_without_truncating_tail():
    class Tokenizer:
        def encode(self, text, **kwargs): return list(range(501))
        def decode(self, tokens, **kwargs): return ','.join(map(str,tokens))
    result = chunks('text', Tokenizer())
    assert [count for _, count in result] == [192,192,181]
    assert result[-1][0].endswith('500')
    assert result[1][0].startswith('160,')

def test_hybrid_fusion_and_bm25():
    scores = bm25('hoc phi', ['hoc phi hoc phi', 'tuyen sinh', 'hoc phi va quy dinh khac'])
    assert scores[0] > scores[2] > scores[1]
    assert rrf(['A','B'],['B','C'])[0] == 'B'
    with pytest.raises(ValueError): vector_literal([0]*383)
    with pytest.raises(ValueError): vector_literal([float('nan')]*384)
