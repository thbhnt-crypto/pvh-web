"""Internal protocol: HS256 + exact body binding + single-use PostgreSQL nonce."""
import hashlib
import logging
import os
import time
import uuid
import jwt
from fastapi import HTTPException, Request
from app.knowledge import connect_db
logger = logging.getLogger(__name__)

def consume_nonce(nonce):
    with connect_db() as conn:
        conn.execute('delete from ai_request_nonces where expires_at < clock_timestamp()')
        row = conn.execute('insert into ai_request_nonces(jti) values (%s) on conflict do nothing returning jti', (nonce,)).fetchone()
        return row is not None

def verify_token(token: str, method: str, path: str, body: bytes, consume_nonce):
    secret = os.getenv('SERVICE_JWT_SECRET', '')
    if len(secret.encode()) < 32:
        raise ValueError('service authentication is not configured')
    claims = jwt.decode(token, secret, algorithms=['HS256'],
        issuer=os.getenv('SERVICE_JWT_ISSUER', 'thpt-pvh-backend'),
        audience=os.getenv('SERVICE_JWT_AUDIENCE', 'thpt-pvh-ai'),
        options={'require': ['iss', 'aud', 'sub', 'exp', 'iat', 'jti', 'method', 'path', 'body_sha256', 'scope']})
    now = time.time()
    if not 0 < claims['exp'] - claims['iat'] <= 60 or claims['iat'] > now + 5:
        raise ValueError('invalid validity window')
    uuid.UUID(claims['jti'])
    if not isinstance(claims['sub'], str) or not claims['sub'].strip() or not isinstance(claims['scope'], str):
        raise ValueError('invalid subject or scope')
    if claims['method'] != method or claims['path'] != path or claims['body_sha256'] != hashlib.sha256(body).hexdigest():
        raise ValueError('request binding mismatch')
    if not consume_nonce(claims['jti']):
        raise ValueError('replayed token')
    return claims

async def internal_context(request: Request):
    header = request.headers.get('authorization', '')
    if not header.startswith('Bearer '):
        raise HTTPException(401, 'Internal service token required')
    try:
        claims = verify_token(header[7:], request.method, request.url.path, await request.body(), consume_nonce)
        request.state.service_context = claims
        return claims
    except (jwt.PyJWTError, ValueError, KeyError, TypeError) as error:
        reasons = {'invalid validity window', 'invalid subject or scope', 'request binding mismatch', 'replayed token'}
        logger.warning('Internal request rejected (%s)', str(error) if str(error) in reasons else type(error).__name__)
        raise HTTPException(401, 'Invalid internal service token') from None
    except Exception:
        raise HTTPException(503, 'Internal authorization temporarily unavailable') from None

def require_scope(claims, expected):
    if claims['scope'] != expected:
        raise HTTPException(403, 'Invalid service scope')
