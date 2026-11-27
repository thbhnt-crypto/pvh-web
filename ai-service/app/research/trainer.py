"""Run only on reviewed real research input; no generated benchmark data or target-based metric edits."""
import argparse
import copy
import hashlib
import json
import random
import time
from pathlib import Path
import numpy as np
import torch
from torch import nn
from app.knowledge import encoder
from app.encoder_setup import MODEL_ID, MODEL_REVISION, WEIGHTS_SHA256
from app.research.dataset import LABELS,assert_isolated,digest,streams,prepare
from app.research.model import Learner,VARIANTS,mlp
from app.research.evaluator import metrics,threshold,rejection,forgetting,inference_latency

def seed_all(seed):
    random.seed(seed); np.random.seed(seed); torch.manual_seed(seed); torch.set_num_threads(1); torch.use_deterministic_algorithms(True)

def initialize(x,y,hidden=128):
    model=mlp(hidden); optimizer=torch.optim.AdamW(model.parameters(),lr=.001,weight_decay=.01)
    model.train()
    for _ in range(20):
        for start in range(0,len(x),8):
            optimizer.zero_grad(set_to_none=True); loss=nn.functional.cross_entropy(model(x[start:start+8]),y[start:start+8]); loss.backward(); nn.utils.clip_grad_norm_(model.parameters(),1.0); optimizer.step()
    return model,optimizer.state_dict()

def run(dataset_path,output):
    root=Path(dataset_path); manifest=json.loads((root/'manifest.json').read_text()); names=['train','val','test','ood_val','ood_test']
    data={name:json.loads((root/(name+'.json')).read_text(encoding='utf-8')) for name in names}; assert_isolated(data)
    if manifest['datasetSha256']!=digest(data) or {k:len(v) for k,v in data.items()}!={'train':720,'val':240,'test':240,'ood_val':60,'ood_test':60}: raise ValueError('Dataset manifest mismatch')
    model=encoder(); model.max_seq_length=128
    embeddings={name:torch.tensor(model.encode([r['text'] for r in rows],batch_size=8,normalize_embeddings=True,show_progress_bar=False)) for name,rows in data.items()}
    labels={name:torch.tensor([LABELS.index(r['label']) for r in data[name]]) for name in ['train','val','test']}
    index={row['id']:i for i,row in enumerate(data['train'])}; destination=Path(output); destination.mkdir(parents=True,exist_ok=False)
    results=[]
    for seed in [42,43,44]:
        seed_all(seed); phases=streams(data['train'],seed); phase_ids=[[r['id'] for r in phase] for phase in phases]
        (destination/f'stream-{seed}.json').write_text(json.dumps(phase_ids,indent=2))
        indices=[[index[r['id']] for r in phase] for phase in phases]; x=embeddings['train']; y=labels['train']
        small=initialize(x[indices[0]],y[indices[0]]); seed_all(seed); big=initialize(x[indices[0]],y[indices[0]],384)
        for variant in VARIANTS:
            seed_all(seed); base=big if variant=='MLP_EQUIVALENT_PARAMS' else small; learner=Learner(variant,copy.deepcopy(base[0]),base[1]); history=[]; phase_results=[]; update_seconds=0
            if variant=='MLP_REPLAY': learner.remember(x[indices[0]],y[indices[0]])
            for phase in range(3):
                if phase:
                    start=time.perf_counter()
                    for offset in range(0,len(indices[phase]),8):
                        batch=indices[phase][offset:offset+8]; learner.update(x[batch],y[batch])
                    update_seconds+=time.perf_counter()-start
                seen=4+phase*2; selected=[i for i,r in enumerate(data['test']) if LABELS.index(r['label'])<seen]
                probabilities=learner.probabilities(embeddings['test'][selected]); measured=metrics(labels['test'][selected].tolist(),probabilities.argmax(dim=1).tolist())
                history.append(measured['classAccuracy']); phase_results.append(measured)
            # Test is evaluated only for reporting; neither weights nor threshold are selected with it.
            t=threshold(learner.probabilities(embeddings['val']),learner.probabilities(embeddings['ood_val']))
            version=f'{variant.lower()}-s{seed}-{manifest["datasetSha256"][:12]}'
            metadata={'version':version,'datasetSha256':manifest['datasetSha256'],'encoder':MODEL_ID,'encoderRevision':MODEL_REVISION,'encoderWeightsSha256':WEIGHTS_SHA256,'seed':seed,'threshold':t,'thresholdSelectedOn':'validation','labelOrder':LABELS,'splitHashes':manifest['splitHashes']}
            checkpoint=destination/(version+'.pt'); learner.save(checkpoint,metadata)
            validation=metrics(labels['val'].tolist(),learner.probabilities(embeddings['val']).argmax(dim=1).tolist())
            report={**metadata,'variant':variant,'phases':phase_results,'validationMacroF1':validation['macroF1'],'macroF1':phase_results[-1]['macroF1'],'averageForgetting':forgetting(history),'updateSeconds':update_seconds,'optimizerSteps':learner.updates,'examplesProcessed':learner.examples_processed,'pendingSamples':[sum(len(a) for a,b in buf) for buf in learner.buffers],
                'oodRejection':rejection(learner.probabilities(embeddings['ood_test']),t),'idRejection':rejection(learner.probabilities(embeddings['test']),t),**inference_latency(learner,embeddings['test']),
                'checkpointBytes':checkpoint.stat().st_size,'checkpointSha256':hashlib.sha256(checkpoint.read_bytes()).hexdigest(),'status':'MEASURED','completeRoutingLatencyMs':None}
            (destination/(version+'.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8'); results.append(report)
    selected=max(results,key=lambda r:r['validationMacroF1'])['version']
    for report in results:
        report['selectedOnValidation']=report['version']==selected
        (destination/(report['version']+'.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    (destination/'comparison.json').write_text(json.dumps({'runs':results,'selectionRule':'Maximum validation macro-F1; ties use predefined variant/seed order. Test never selects a release. Human approval still required.','selectedVersion':selected,'targets':{'macroF1':.80},'encoderLatencyIncluded':False},indent=2),encoding='utf-8')

if __name__=='__main__':
    parser=argparse.ArgumentParser(); commands=parser.add_subparsers(dest='command',required=True)
    p=commands.add_parser('prepare'); p.add_argument('--input',required=True); p.add_argument('--ood',required=True); p.add_argument('--output',required=True)
    p=commands.add_parser('run'); p.add_argument('--dataset',required=True); p.add_argument('--output',required=True)
    args=parser.parse_args()
    if args.command=='prepare': prepare(args.input,args.ood,args.output)
    else: run(args.dataset,args.output)
