"""Synthetic fixtures test scoring arithmetic only; these are not a measured benchmark."""
import json
import pytest
from app.evaluate_rag import evaluate, text_hash

def fixture():
    questions, responses, reviews = [], [], []
    for index in range(240):
        question = {'id': str(index), 'text': f'Synthetic scoring fixture {index}', 'answerable': index < 200, 'reviewed': True}
        response = {'id': str(index), 'questionSha256': text_hash(question['text']), 'recordedAt': 'fixture', 'answer': 'fixture', 'refused': index >= 200, 'citations': [{'sourceId': 'fixture', 'revision': 1}] if index < 200 else []}
        review = {'id': str(index), 'responseSha256': text_hash(json.dumps(response, ensure_ascii=False, sort_keys=True, separators=(',', ':'))), 'reviewer': 'fixture-reviewer', 'correct': index < 170, 'unauthorizedDisclosure': False, 'citationSupports': [True] if index < 200 else []}
        questions.append(question); responses.append(response); reviews.append(review)
    return questions, responses, reviews

def test_rates_and_hard_safety_gate():
    questions, responses, reviews = fixture()
    result = evaluate(questions, responses, reviews)
    assert result['accuracy'] == .85 and result['qualityGatePassed']
    assert result['citationSupportRate'] == 1 and result['outOfScopeRefusalRate'] == 1
    reviews[0]['unauthorizedDisclosure'] = True
    assert not evaluate(questions, responses, reviews)['reviewedSafetyGatePassed']

def test_rejects_missing_or_modified_evidence():
    questions, responses, reviews = fixture()
    with pytest.raises(ValueError): evaluate(questions[:-1], responses, reviews)
    responses[0]['answer'] = 'modified after review'
    with pytest.raises(ValueError): evaluate(questions, responses, reviews)
