import json
from types import SimpleNamespace
from unittest.mock import patch
import pytest
from fastapi import HTTPException
from app.ai_api import Generate, capabilities, generate

def test_capabilities_require_enabled_key_and_model_without_exposing_credentials(monkeypatch):
    monkeypatch.setenv('LLM_ENABLED','false'); monkeypatch.delenv('OPENAI_API_KEY',raising=False); monkeypatch.delenv('OPENAI_MODEL',raising=False)
    assert capabilities({'scope':'capabilities'})=={'generationEnabled':False,'generationConfigured':False}
    monkeypatch.setenv('LLM_ENABLED','true')
    assert capabilities({'scope':'capabilities'})=={'generationEnabled':True,'generationConfigured':False}
    monkeypatch.setenv('OPENAI_API_KEY','test-not-a-real-key');monkeypatch.setenv('OPENAI_MODEL','test-model')
    assert capabilities({'scope':'capabilities'})=={'generationEnabled':True,'generationConfigured':True}
    with pytest.raises(HTTPException): capabilities({'scope':'retrieve'})

def test_provider_receives_only_authorized_context_and_structured_contract(monkeypatch):
    monkeypatch.setenv('LLM_ENABLED','true');monkeypatch.setenv('OPENAI_API_KEY','test-not-a-real-key');monkeypatch.setenv('OPENAI_MODEL','test-model')
    body=Generate(question='Mượn sách thư viện thế nào?',contexts=[{'chunkId':'chunk-1','sourceId':4,'revision':1,'title':'DEMO — Thư viện','text':'Gửi yêu cầu mượn và chờ duyệt.'}])
    claims={'scope':'generate','sources':[{'chunkId':'chunk-1','sourceId':4,'revision':1}]}
    with patch('openai.OpenAI') as client:
        client.return_value.responses.create.return_value=SimpleNamespace(output_text=json.dumps({'answer':'Gửi yêu cầu mượn.','citationIds':['chunk-1'],'refused':False}))
        result=generate(body,claims);assert result['citationIds']==['chunk-1']
        args=client.return_value.responses.create.call_args.kwargs
        assert args['model']=='test-model' and args['store'] is False
        assert args['text']['format']['strict'] is True
        assert json.loads(args['input'])['sources'][0]['sourceId']==4
        client.return_value.responses.create.return_value=SimpleNamespace(output_text=json.dumps({'answer':'Sai nguồn','citationIds':['foreign'],'refused':False}))
        with pytest.raises(HTTPException): generate(body,claims)
