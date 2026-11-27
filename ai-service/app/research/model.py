import copy
import random
import torch
from torch import nn
from app.research.dataset import LABELS

VARIANTS = ['MLP_FIXED','MLP_SINGLE_STEP','MLP_REPLAY','MLP_EQUIVALENT_PARAMS','MLP_RHYTHM_1_1_1','MLP_MULTI_RATE_1_4_8','MLP_ABLATION_NO_SLOW']

def mlp(hidden=128): return nn.Sequential(nn.Linear(384,hidden),nn.ReLU(),nn.Linear(hidden,8))

class Learner:
    def __init__(self, variant, initial=None, initial_optimizer=None):
        if variant not in VARIANTS: raise ValueError('Unknown experiment variant')
        self.variant=variant
        self.rhythms = [1,4,8] if variant=='MLP_MULTI_RATE_1_4_8' else [1,4] if variant=='MLP_ABLATION_NO_SLOW' else [1,1,1] if variant=='MLP_RHYTHM_1_1_1' else [1]
        base = initial if initial is not None else mlp(384 if variant=='MLP_EQUIVALENT_PARAMS' else 128)
        self.models=nn.ModuleList([copy.deepcopy(base) for _ in self.rhythms])
        self.optimizers=[torch.optim.AdamW(m.parameters(),lr=.001,weight_decay=.01,betas=(.9,.999),eps=1e-8) for m in self.models]
        if initial_optimizer is not None:
            for optimizer in self.optimizers: optimizer.load_state_dict(copy.deepcopy(initial_optimizer))
        self.buffers=[[] for _ in self.rhythms]; self.counter=0; self.updates=[0]*len(self.rhythms)
        self.reservoir=[]; self.seen=0; self.examples_processed=0

    def update(self, x, y):
        if x.ndim!=2 or x.shape[1]!=384 or len(x)!=len(y) or not 1<=len(x)<=8: raise ValueError('Expected 1–8 fresh 384-dimensional examples')
        self.counter+=1
        if self.variant=='MLP_FIXED': return
        for i,(model,opt,rhythm) in enumerate(zip(self.models,self.optimizers,self.rhythms,strict=True)):
            self.buffers[i].append((x.detach().cpu().clone(),y.detach().cpu().clone()))
            if self.counter % rhythm: continue
            bx=torch.cat([a for a,b in self.buffers[i]]); by=torch.cat([b for a,b in self.buffers[i]])
            model.train(); opt.zero_grad(set_to_none=True); loss=nn.functional.cross_entropy(model(bx),by); processed=len(bx)
            if self.variant=='MLP_REPLAY' and self.reservoir:
                replay=random.choices(self.reservoir,k=8); rx=torch.stack([a for a,b in replay]); ry=torch.stack([b for a,b in replay])
                loss=.5*loss+.5*nn.functional.cross_entropy(model(rx),ry); processed+=8
            loss.backward(); nn.utils.clip_grad_norm_(model.parameters(),1.0); opt.step(); self.updates[i]+=1; self.examples_processed+=processed; self.buffers[i].clear()
        if self.variant=='MLP_REPLAY':
            self.remember(x,y)

    def remember(self,x,y):
        for a,b in zip(x,y,strict=True):
            self.seen+=1; sample=(a.detach().cpu().clone(),b.detach().cpu().clone())
            if len(self.reservoir)<64: self.reservoir.append(sample)
            else:
                index=random.randrange(self.seen)
                if index<64: self.reservoir[index]=sample

    def probabilities(self, x):
        with torch.inference_mode():
            for model in self.models: model.eval()
            return torch.stack([torch.softmax(model(x),dim=1) for model in self.models]).mean(dim=0)

    def save(self, path, metadata):
        import numpy as np
        state=np.random.get_state()
        torch.save({'schema':1,'variant':self.variant,'models':self.models.state_dict(),'optimizers':[o.state_dict() for o in self.optimizers],
            'buffers':self.buffers,'counter':self.counter,'updates':self.updates,'reservoir':self.reservoir,'seen':self.seen,'examples_processed':self.examples_processed,
            'torchRng':torch.get_rng_state(),'pythonRng':random.getstate(),'numpyRng':(state[0],state[1].tolist(),state[2],state[3],state[4]),'metadata':metadata,'labels':LABELS},path)

    @classmethod
    def load(cls,path,restore_rng=False):
        import numpy as np
        checkpoint=torch.load(path,map_location='cpu',weights_only=True)
        if checkpoint.get('schema')!=1 or checkpoint['labels']!=LABELS: raise ValueError('Unsupported checkpoint')
        result=cls(checkpoint['variant']); result.models.load_state_dict(checkpoint['models'])
        for optimizer,state in zip(result.optimizers,checkpoint['optimizers'],strict=True): optimizer.load_state_dict(state)
        for key in ('buffers','counter','updates','reservoir','seen','examples_processed'): setattr(result,key,checkpoint[key])
        if restore_rng:
            torch.set_rng_state(checkpoint['torchRng']); random.setstate(checkpoint['pythonRng']); state=checkpoint['numpyRng']; np.random.set_state((state[0],np.asarray(state[1],dtype='uint32'),state[2],state[3],state[4]))
        return result,checkpoint['metadata']
