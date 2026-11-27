import hashlib
import json
import os
import re
import time
from functools import lru_cache
from pathlib import Path
from fastapi import APIRouter,Depends,HTTPException
from pydantic import BaseModel,Field
from app.security import internal_context,require_scope

router=APIRouter(prefix='/internal/ai')
def artifact_root(): return Path(os.getenv('RESEARCH_ARTIFACT_DIR','research-artifacts')).resolve()
def report(version):
    if not re.fullmatch(r'[a-z0-9_-]{1,150}',version): raise ValueError('Invalid model version')
    path=artifact_root()/(version+'.json')
    if path.stat().st_size>2_000_000: raise ValueError('Oversized model report')
    result=json.loads(path.read_text(encoding='utf-8'))
    if result.get('version')!=version or result.get('status')!='MEASURED' or result.get('thresholdSelectedOn')!='validation': raise ValueError('Unverified model report')
    return result

@router.post('/models')
def models(claims=Depends(internal_context)):
    require_scope(claims,'models'); result=[]
    for path in sorted(artifact_root().glob('*.json'))[:200]:
        if path.name in ('comparison.json',) or path.name.startswith('stream-'): continue
        try: result.append(report(path.stem))
        except (ValueError,OSError): continue
    return {'models':result,'datasetReady':bool(result),'detail':'Measured reports only; no dataset or metrics are fabricated'}

@lru_cache(maxsize=1)
def load_model(version,expected_sha):
    from app.research.model import Learner
    import torch
    torch.set_num_threads(1)
    path=artifact_root()/(version+'.pt')
    if path.stat().st_size>50_000_000 or hashlib.sha256(path.read_bytes()).hexdigest()!=expected_sha: raise ValueError('Checkpoint digest mismatch')
    learner,metadata=Learner.load(path)
    if metadata.get('version')!=version: raise ValueError('Checkpoint metadata mismatch')
    return learner,metadata

class RouteRequest(BaseModel):
    text:str=Field(min_length=3,max_length=1000)
    version:str=Field(max_length=150)
    checkpointSha256:str=Field(pattern=r'^[0-9a-f]{64}$')

@router.post('/route')
def route(body:RouteRequest,claims=Depends(internal_context)):
    require_scope(claims,'route')
    try:
        import torch
        from app.knowledge import encoder
        measured=report(body.version)
        if measured['checkpointSha256']!=body.checkpointSha256: raise ValueError('Release mismatch')
        learner,meta=load_model(body.version,body.checkpointSha256); start=time.perf_counter()
        from app.encoder_setup import MODEL_ID, MODEL_REVISION, WEIGHTS_SHA256
        for metadata in (measured, meta):
            if (metadata.get('encoder'), metadata.get('encoderRevision'), metadata.get('encoderWeightsSha256')) != (MODEL_ID, MODEL_REVISION, WEIGHTS_SHA256):
                raise ValueError('Checkpoint was trained with a different or unpinned encoder')
        embedding=encoder().encode([body.text],normalize_embeddings=True,show_progress_bar=False)
        probabilities=learner.probabilities(torch.tensor(embedding)); confidence,index=probabilities[0].max(dim=0)
        refused=float(confidence)<meta['threshold']
        return {'suggestion':None if refused else meta['labelOrder'][int(index)],'confidence':float(confidence),'threshold':meta['threshold'],'refused':refused,'modelVersion':body.version,'latencyMs':(time.perf_counter()-start)*1000,'calibratedProbability':False}
    except Exception: raise HTTPException(503,'Reviewed routing checkpoint is not ready') from None
