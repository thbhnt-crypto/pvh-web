import time
import torch

def metrics(labels,predictions,classes=8):
    if not labels or len(labels)!=len(predictions): raise ValueError('Nonempty aligned predictions required')
    matrix=[[0]*classes for _ in range(classes)]
    for actual,predicted in zip(labels,predictions,strict=True):
        if not 0<=actual<classes or not 0<=predicted<classes: raise ValueError('Invalid class')
        matrix[actual][predicted]+=1
    f1=[]; per_class=[]
    for i in range(classes):
        tp=matrix[i][i]; support=sum(matrix[i]); predicted=sum(row[i] for row in matrix)
        f1.append(2*tp/(support+predicted) if support+predicted else 0)
        per_class.append(tp/support if support else None)
    return {'accuracy':sum(matrix[i][i] for i in range(classes))/len(labels),'macroF1':sum(f1)/classes,'confusionMatrix':matrix,'classAccuracy':per_class}

def threshold(id_probabilities,ood_probabilities):
    # Validation-only selection: maximize mean ID acceptance and OOD rejection; ties prefer lower rejection.
    if not len(id_probabilities) or not len(ood_probabilities): raise ValueError('Both validation sets required')
    inside=id_probabilities.max(dim=1).values; outside=ood_probabilities.max(dim=1).values
    candidates=[i/100 for i in range(101)]
    return max(candidates,key=lambda t:((float((inside>=t).float().mean())+float((outside<t).float().mean()))/2,-t))

def rejection(probabilities,t): return float((probabilities.max(dim=1).values<t).float().mean())

def forgetting(history):
    losses=[]
    for label,current in enumerate(history[-1]):
        previous=[phase[label] for phase in history[:-1] if phase[label] is not None]
        if previous and current is not None: losses.append(max(previous)-current)
    return sum(losses)/len(losses) if losses else 0.0

def inference_latency(learner,embedding,repeats=100):
    for _ in range(5): learner.probabilities(embedding[:1])
    samples=[]
    for _ in range(repeats):
        start=time.perf_counter(); learner.probabilities(embedding[:1]); samples.append((time.perf_counter()-start)*1000)
    return {'mlpMedianMs':sorted(samples)[len(samples)//2],'mlpP95Ms':sorted(samples)[int(.95*(len(samples)-1))]}
