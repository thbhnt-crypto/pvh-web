import copy
import random
import pytest
import torch
from app.research.model import Learner
from app.research.dataset import LABELS, split, assert_isolated, streams
from app.research.evaluator import metrics, threshold, forgetting

torch.set_num_threads(1)
def batch(): return torch.nn.functional.normalize(torch.randn(8,384),dim=1),torch.arange(8)

def test_rhythm_buffers_and_checkpoint_resume_exactly(tmp_path):
    torch.manual_seed(42); random.seed(42); learner=Learner('MLP_MULTI_RATE_1_4_8'); x,y=batch()
    for _ in range(5): learner.update(x,y)
    assert learner.updates==[5,1,0]
    assert [sum(len(a) for a,b in buf) for buf in learner.buffers]==[0,8,40]
    path=tmp_path/'resume.pt'; learner.save(path,{'testFixture':True})
    for _ in range(3): learner.update(x,y)
    restored,metadata=Learner.load(path,restore_rng=True)
    for _ in range(3): restored.update(x,y)
    assert metadata=={'testFixture':True}; assert restored.updates==[8,2,1]; assert restored.buffers==[[],[],[]]
    for a,b in zip(learner.models.parameters(),restored.models.parameters()): assert torch.equal(a,b)
    assert restored.counter==learner.counter

def test_same_rhythm_starts_identically_and_stays_identical():
    learner=Learner('MLP_RHYTHM_1_1_1'); x,y=batch(); learner.update(x,y)
    for a,b in zip(learner.models[0].parameters(),learner.models[2].parameters()): assert torch.equal(a,b)

def test_replay_one_optimizer_step_and_reservoir_resume(tmp_path):
    learner=Learner('MLP_REPLAY'); x,y=batch(); learner.update(x,y); assert learner.examples_processed==8
    learner.update(x,y); assert learner.examples_processed==24; assert learner.updates==[2]
    for _ in range(12): learner.update(x,y)
    assert len(learner.reservoir)==64 and learner.seen==112
    path=tmp_path/'replay.pt'; learner.save(path,{}); learner.update(x,y)
    restored,_=Learner.load(path,restore_rng=True); restored.update(x,y)
    for a,b in zip(learner.models.parameters(),restored.models.parameters()): assert torch.equal(a,b)
    assert restored.seen==120

def test_fixed_does_not_learn_and_ablation_has_two_heads():
    fixed=Learner('MLP_FIXED'); before=copy.deepcopy(fixed.models.state_dict()); x,y=batch(); fixed.update(x,y)
    assert all(torch.equal(before[k],v) for k,v in fixed.models.state_dict().items()); assert Learner('MLP_ABLATION_NO_SLOW').rhythms==[1,4]

def fixtures():
    # Schema/splitting test fixtures only, never written into research data or included in benchmark results.
    rows=[{'id':f'{label}-{group}-{phrase}','groupId':f'{label}-{group}','text':f'unit fixture {label} {group} {phrase}','label':label,'reviewed':True} for label in LABELS for group in range(30) for phrase in range(5)]
    ood=[{'id':f'ood-{i}','groupId':f'ood-{i}','text':f'ood fixture {i}','reviewed':True} for i in range(120)]
    return rows,ood

def test_group_split_and_streams_have_no_dropped_samples():
    data=split(*fixtures()); assert_isolated(data)
    assert {k:len(v) for k,v in data.items()}=={'train':720,'val':240,'test':240,'ood_val':60,'ood_test':60}
    phases=streams(data['train'],42); assert [len(p) for p in phases]==[240,240,240]
    assert len({r['id'] for phase in phases for r in phase})==720
    leaked={**data,'test':data['test']+[data['train'][0]]}
    with pytest.raises(ValueError): assert_isolated(leaked)

def test_metrics_and_validation_threshold():
    result=metrics([0,0,1,1],[0,1,1,1],classes=2); assert result['accuracy']==.75
    assert result['confusionMatrix']==[[1,1],[0,2]]
    t=threshold(torch.tensor([[.9,.1],[.8,.2]]),torch.tensor([[.5,.5],[.6,.4]])); assert .6<t<=.8
    assert forgetting([[.9,None],[.7,.8]])==pytest.approx(.2)
