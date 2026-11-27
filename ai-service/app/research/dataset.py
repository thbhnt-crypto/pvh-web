import hashlib
import json
import random
from collections import Counter, defaultdict
from pathlib import Path

LABELS = ['TUYEN_SINH','GIAO_VU','CHUYEN_CAN','CHUYEN_MON','THU_VIEN','VAN_PHONG','BAN_GIAM_HIEU','TAI_KHOAN']

def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',',':')).encode()).hexdigest()

def validate(rows, ood):
    if len(rows) != 1200 or len(ood) != 120: raise ValueError('Require 1200 reviewed labeled samples and 120 reviewed OOD samples')
    groups = defaultdict(list); seen_text = set(); seen_ids = set()
    for sample in rows + ood:
        if not all(isinstance(sample.get(k), str) and sample[k].strip() for k in ('id','groupId','text')) or sample.get('reviewed') is not True:
            raise ValueError('Every sample needs id, groupId, text and reviewed=true')
        normalized = ' '.join(sample['text'].casefold().split())
        if normalized in seen_text or sample['id'] in seen_ids: raise ValueError('Duplicate text or sample id')
        if len(sample['text']) > 1000: raise ValueError('Routing text exceeds limit')
        seen_text.add(normalized); seen_ids.add(sample['id'])
    for sample in rows:
        if sample.get('label') not in LABELS: raise ValueError('Invalid intent label')
        groups[sample['groupId']].append(sample)
    for group in groups.values():
        if len(group) != 5 or len({s['label'] for s in group}) != 1: raise ValueError('Each situation must have five paraphrases of one label')
    if Counter(s['label'] for s in rows) != Counter({label:150 for label in LABELS}): raise ValueError('Require 150 samples per intent')
    if any(s.get('label') not in (None,'OOD') or s['groupId'] in groups for s in ood): raise ValueError('OOD must be separate from all intent groups')
    return groups

def split(rows, ood, seed=42):
    groups = validate(rows, ood); rng = random.Random(seed); output = {key:[] for key in ('train','val','test','ood_val','ood_test')}
    for label in LABELS:
        keys = sorted(k for k, values in groups.items() if values[0]['label'] == label); rng.shuffle(keys)
        for name, subset in [('train',keys[:18]),('val',keys[18:24]),('test',keys[24:])]:
            output[name].extend(sample for key in subset for sample in groups[key])
    # Keep OOD situation groups intact too; require an exact 60/60 partition.
    ood_groups = defaultdict(list)
    for sample in ood: ood_groups[sample['groupId']].append(sample)
    keys = sorted(ood_groups); rng.shuffle(keys); selection = {0:[]}
    for key in keys:
        for total, chosen in list(selection.items())[::-1]:
            amount = total + len(ood_groups[key])
            if amount <= 60 and amount not in selection: selection[amount] = chosen + [key]
    if 60 not in selection: raise ValueError('Cannot isolate OOD groups into 60/60')
    val_keys = set(selection[60])
    for key, samples in ood_groups.items(): output['ood_val' if key in val_keys else 'ood_test'].extend(samples)
    assert_isolated(output)
    return output

def assert_isolated(splits):
    seen_groups = set(); seen_text = set()
    for rows in splits.values():
        groups = {s['groupId'] for s in rows}; texts = {' '.join(s['text'].casefold().split()) for s in rows}
        if seen_groups & groups or seen_text & texts: raise ValueError('Dataset split leakage')
        seen_groups |= groups; seen_text |= texts

def streams(train, seed):
    by_label = {label:sorted((r for r in train if r['label']==label), key=lambda r:r['id']) for label in LABELS}
    if any(len(rows)!=90 for rows in by_label.values()): raise ValueError('Train split must contain 90 samples per intent')
    phases = [[],[],[]]
    for index, rows in enumerate(by_label.values()):
        if index < 4: phases[0] += rows[:60]; phases[1] += rows[60:75]; phases[2] += rows[75:]
        else: phases[1 if index < 6 else 2] += rows
    rng = random.Random(seed)
    for phase in phases: rng.shuffle(phase)
    if [len(p) for p in phases] != [240,240,240]: raise ValueError('Invalid phase sizes')
    return phases

def prepare(input_path, ood_path, output):
    rows = json.loads(Path(input_path).read_text(encoding='utf-8')); ood = json.loads(Path(ood_path).read_text(encoding='utf-8'))
    splits = split(rows,ood); root = Path(output); root.mkdir(parents=True,exist_ok=False)
    for name, samples in splits.items(): (root / (name+'.json')).write_text(json.dumps(samples,ensure_ascii=False,indent=2),encoding='utf-8')
    manifest = {'schema':1,'datasetSha256':digest(splits),'splitSeed':42,'counts':{k:len(v) for k,v in splits.items()},'splitHashes':{k:digest(v) for k,v in splits.items()}}
    (root/'manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
