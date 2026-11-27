"""Publish the explicitly synthetic chatbot corpus through local business APIs."""
import argparse
import html
import json
import os
import time
from pathlib import Path
from urllib.parse import unquote, urlsplit
import httpx

def seed(base_url):
    assert urlsplit(base_url).hostname in {'127.0.0.1', 'localhost'}, 'Only the local demo is supported'
    root=Path(__file__).resolve().parents[2]
    corpus=json.loads((root/'data/chatbot-demo-v1/corpus.json').read_text(encoding='utf-8'))
    assert corpus['official'] is False and len(corpus['entries'])==12
    def call(client,method,path,body=None,params=None,status=200):
        headers={}
        if method!='GET':
            client.get('/auth/csrf').raise_for_status(); headers['X-XSRF-TOKEN']=unquote(client.cookies['XSRF-TOKEN'])
        result=client.request(method,path,json=body,params=params,headers=headers)
        if result.status_code!=status: raise RuntimeError(f'{method} {path}: HTTP{result.status_code}')
        return result.json()['data']
    with httpx.Client(base_url=base_url.rstrip('/')+'/api/v1',timeout=35) as author, httpx.Client(base_url=base_url.rstrip('/')+'/api/v1',timeout=35) as reviewer:
        call(author,'POST','/auth/login',{'username':'van_phong','password':os.getenv('DEMO_STAFF_PASSWORD','Staff@123')})
        call(reviewer,'POST','/auth/login',{'username':'principal','password':os.getenv('DEMO_PRINCIPAL_PASSWORD','Principal@123')})
        assert all(call(c,'GET','/auth/me')['fullName'].startswith('DEMO') for c in [author,reviewer]), 'Refuse non-demo identities'
        existing=[]; page=1
        while True:
            batch=call(reviewer,'GET','/admin/articles',params={'page':page,'size':100}); existing.extend(batch)
            if len(batch)<100: break
            page+=1
        known=call(reviewer,'GET','/ai/knowledge'); state=[]
        for entry in corpus['entries']:
            paragraph=lambda value:'<p>'+html.escape(value)+'</p>'
            content=paragraph('DỮ LIỆU DEMO — không phải quy định chính thức.')+paragraph(entry['question']+' '+'; '.join(entry['aliases']))+paragraph(entry['answer'])
            post=next((p for p in existing if p['slug']==entry['slug']),None)
            if post:
                assert post['title']==entry['title'] and post['summary']==entry['answer'] and post['content']==content, 'Existing demo slug has different content; no overwrite'
                assert post['status']=='PUBLISHED', 'Existing demo post was withdrawn or changed; no automatic republication'
            else:
                post=call(author,'POST','/admin/articles',{'title':entry['title'],'slug':entry['slug'],'summary':entry['answer'],'content':content,'category':'THONG_BAO','channel':'ARTICLE','sourceUrl':None,'isFeatured':False,'urgency':'NORMAL','version':0},status=201)
                post=call(author,'PUT',f"/admin/articles/{post['id']}/submit",{'version':post['version'],'notes':'DEMO — dữ liệu giả lập, không phải văn bản chính thức.'})
                post=call(reviewer,'PUT',f"/principal/articles/{post['id']}/review",{'version':post['version'],'action':'APPROVE','notes':'Duyệt công khai tài liệu DEMO theo yêu cầu chuẩn bị chatbot.'})
            source=next((s for s in known if s['source_type']=='CONTENT' and s['source_id']==post['id'] and s['revision']==post['revision']),None)
            if source:
                assert source['enabled'], 'Source was disabled; do not override revocation'
                source_id=source['id']
            else: source_id=call(reviewer,'POST','/ai/knowledge',{'sourceType':'CONTENT','sourceId':post['id'],'noPersonalData':True})['id']
            state.append({'slug':entry['slug'],'postId':post['id'],'sourceId':source_id,'revision':post['revision']})
        previous=-1
        for _ in range(100):
            sources={s['id']:s for s in call(reviewer,'GET','/ai/knowledge')}
            ready=sum(sources[r['sourceId']]['ingest_status']=='READY' for r in state)
            if ready!=previous: print(f'DEMO ingestion READY: {ready}/12',flush=True); previous=ready
            failed=[r['slug'] for r in state if sources[r['sourceId']]['ingest_status']=='FAILED']
            if failed: raise RuntimeError('Ingestion failed: '+','.join(failed))
            if ready==12: break
            time.sleep(1)
        else: raise RuntimeError('Ingestion remains pending; rerun only after inspecting worker status')
        (root/'.runtime').mkdir(exist_ok=True)
        (root/'.runtime/chatbot-demo-sources.json').write_text(json.dumps({'version':corpus['version'],'official':False,'sources':state},ensure_ascii=False,indent=2),encoding='utf-8')
        print('PASS:12 labeled DEMO sources published/approved through separate demo accounts and ingested READY. No official facts or personal records. Repeated runs preserve existing sources and refuse overwritten/withdrawn data.',flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--base-url',default='http://127.0.0.1:5173')
    seed(parser.parse_args().base_url)
