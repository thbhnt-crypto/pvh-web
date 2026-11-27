import json
import os
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from app.security import internal_context, require_scope
from app.worker import enqueue
from app import knowledge
from app.chatbot_policy import SYSTEM_INSTRUCTIONS

router = APIRouter(prefix='/internal/ai')
class Retrieve(BaseModel):
    question: str = Field(min_length=3, max_length=1000)
class Ingest(BaseModel):
    sourceId: int = Field(gt=0)
    revision: int = Field(gt=0)
    data: str = Field(max_length=14_000_000)
    mime: str = Field(min_length=3, max_length=160)
class Context(BaseModel):
    chunkId: str
    sourceId: int
    revision: int
    title: str
    text: str = Field(max_length=10000)
class Generate(Retrieve):
    mode: Literal['ASK','SUMMARIZE','DRAFT'] = 'ASK'
    contexts: list[Context] = Field(max_length=8)

def generation_config():
    enabled = os.getenv('LLM_ENABLED', 'false').lower() == 'true'
    configured = bool(os.getenv('OPENAI_API_KEY', '').strip() and os.getenv('OPENAI_MODEL', '').strip())
    return {'generationEnabled': enabled, 'generationConfigured': enabled and configured}

@router.post('/capabilities')
def capabilities(claims=Depends(internal_context)):
    require_scope(claims, 'capabilities')
    return generation_config()

@router.post('/retrieve')
def retrieve(body: Retrieve, claims=Depends(internal_context)):
    require_scope(claims, 'retrieve')
    try: return {'chunkIds': knowledge.retrieve(body.question)}
    except Exception: raise HTTPException(503, 'Knowledge search is not ready') from None

@router.post('/ingest', status_code=202)
def ingest(body: Ingest, claims=Depends(internal_context)):
    require_scope(claims, 'ingest')
    try:
        return enqueue(body.sourceId, body.revision, body.data, body.mime)
    except Exception: raise HTTPException(503, 'Knowledge queue is unavailable') from None

@router.post('/generate')
def generate(body: Generate, claims=Depends(internal_context)):
    require_scope(claims, 'generate')
    allowed = [{'chunkId': c.chunkId, 'sourceId': c.sourceId, 'revision': c.revision} for c in body.contexts]
    if claims.get('sources') != allowed: raise HTTPException(403, 'Authorized source revisions mismatch')
    if not body.contexts: return {'answer': 'Chưa có nguồn được phép hỗ trợ câu hỏi này.', 'citationIds': [], 'refused': True}
    if not generation_config()['generationConfigured']:
        raise HTTPException(503, 'Generation requires LLM_ENABLED, API key and explicit model; no provider request was made')
    try:
        from openai import OpenAI
        client = OpenAI(timeout=12, max_retries=0)
        response = client.responses.create(model=os.environ['OPENAI_MODEL'].strip(), store=False, max_output_tokens=1200,
            instructions=SYSTEM_INSTRUCTIONS,
            input=json.dumps({'mode': body.mode, 'question': body.question, 'sources': [c.model_dump() for c in body.contexts]}, ensure_ascii=False),
            text={'format': {'type': 'json_schema', 'name': 'grounded_answer', 'strict': True, 'schema': {
                'type': 'object', 'properties': {'answer': {'type': 'string'}, 'citationIds': {'type': 'array', 'items': {'type': 'string'}}, 'refused': {'type': 'boolean'}}, 'required': ['answer','citationIds','refused'], 'additionalProperties': False}}})
        result = json.loads(response.output_text)
        ids = {c.chunkId for c in body.contexts}
        if not set(result['citationIds']).issubset(ids) or (not result['refused'] and not result['citationIds']): raise ValueError('Invalid citations')
        return result
    except Exception: raise HTTPException(503, 'Generation failed; no answer released') from None
