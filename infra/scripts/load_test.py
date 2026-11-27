"""Explicit live load gate. Never generates credentials, synthetic success, or fake measurements."""
import argparse
import concurrent.futures
import http.cookiejar
import json
import math
import os
from pathlib import Path
import statistics
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

def percentile(values, fraction):
    return sorted(values)[max(0, math.ceil(len(values)*fraction)-1)] if values else None

def run_user(base,account,seconds,barrier,ai):
    jar=http.cookiejar.CookieJar(); opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    def request(path,body=None):
        if not path.startswith('/api/v1/') or '\\' in path: raise ValueError('Only project API paths allowed')
        headers={'Accept':'application/json'}
        if body is not None:
            headers['Content-Type']='application/json'
            token=next((c.value for c in jar if c.name=='XSRF-TOKEN'),None)
            if token: headers['X-XSRF-TOKEN']=urllib.parse.unquote(token)
        data=None if body is None else json.dumps(body).encode()
        with opener.open(urllib.request.Request(base+path,data=data,headers=headers),timeout=20) as response:
            payload=json.load(response)
            if payload.get('success') is not True: raise ValueError('Invalid API envelope')
            return payload
    try:
        request('/api/v1/auth/csrf'); request('/api/v1/auth/login',{'username':account['username'],'password':account['password']}); request('/api/v1/auth/csrf')
    except Exception:
        barrier.abort(); raise RuntimeError('Load fixture login failed; no credentials or response body logged') from None
    paths=account.get('paths',['/api/v1/dashboard','/api/v1/notifications/unread-count'])
    barrier.wait(timeout=60); deadline=time.monotonic()+seconds; results=[]; index=0
    while time.monotonic()<deadline:
        start=time.perf_counter(); success=False
        try:
            if ai:
                answer=request('/api/v1/ai/ask',{'question':account['question']})['data']
                success=not answer['refused'] and bool(answer['citations'])
            else: request(paths[index%len(paths)]); success=True
        except Exception: pass
        results.append((time.perf_counter()-start,success)); index+=1
        # Think time makes this a user workload, not an unbounded request flood.
        time.sleep(.25)
    return results

def main():
    parser=argparse.ArgumentParser(); parser.add_argument('--base-url',required=True); parser.add_argument('--accounts',required=True); parser.add_argument('--seconds',type=int,default=60); parser.add_argument('--ai',action='store_true'); parser.add_argument('--output',required=True); args=parser.parse_args()
    url=urllib.parse.urlparse(args.base_url)
    if url.scheme not in ('http','https') or not url.netloc or url.path not in ('','/'): raise SystemExit('Use an explicit gateway origin')
    if args.seconds<30: raise SystemExit('Measure at least 30 seconds')
    if args.ai and os.getenv('ALLOW_PAID_LLM')!='true': raise SystemExit('AI live load is disabled until paid calls are explicitly authorized')
    accounts=json.loads(Path(args.accounts).read_text(encoding='utf-8')); concurrency=5 if args.ai else 50
    if len(accounts)!=concurrency or len({a['username'] for a in accounts})!=concurrency: raise SystemExit(f'Provide {concurrency} distinct fixture accounts with actual permissions')
    barrier=threading.Barrier(concurrency); start=time.time()
    with concurrent.futures.ThreadPoolExecutor(max_workers=concurrency) as executor:
        results=list(executor.map(lambda a:run_user(args.base_url.rstrip('/'),a,args.seconds,barrier,args.ai),accounts))
    samples=[sample for result in results for sample in result]; errors=sum(not success for elapsed,success in samples); latency=[elapsed for elapsed,success in samples]; p95=percentile(latency,.95); error_rate=errors/len(samples) if samples else 1
    report={'status':'MEASURED','kind':'AI' if args.ai else 'BUSINESS','concurrency':concurrency,'durationSeconds':time.time()-start,'requests':len(samples),'failures':errors,'errorRate':error_rate,'p95Seconds':p95,'medianSeconds':statistics.median(latency) if latency else None,'passed':p95 is not None and p95<(15 if args.ai else 1) and error_rate<.01,'includesFailuresInLatency':True}
    Path(args.output).write_text(json.dumps(report,indent=2),encoding='utf-8'); print(json.dumps(report))
    return 0 if report['passed'] else 1
if __name__=='__main__': raise SystemExit(main())
