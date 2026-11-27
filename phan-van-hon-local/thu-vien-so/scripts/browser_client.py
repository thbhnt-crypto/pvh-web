import json,re,sys
from pathlib import Path
import requests
ROOT=Path(__file__).resolve().parents[1]
def call(tool,arguments=None):
    config=json.loads((ROOT/'evidence/browser-control.json').read_text('utf-8'))
    response=requests.post(f"http://127.0.0.1:{config['port']}",headers={'X-Toolkit-Session':config['token']},json={'tool':tool,'arguments':arguments or {}},timeout=625);response.raise_for_status();return response.json()
def chrome(tool,arguments=None):return call('call_backend',{'backend':'chrome-devtools','tool':tool,'arguments':arguments or {}})
def text(result):return '\n'.join(c.get('text','') for c in result.get('content',[]) if c.get('type')=='text')
def evaluated(result):
    match=re.search(r'```json\s*([\s\S]*?)\s*```',text(result))
    if not match:raise ValueError(text(result)[:500])
    return json.loads(match.group(1))
def save(label,data):
    file=ROOT/'evidence'/label;file.parent.mkdir(parents=True,exist_ok=True);file.write_text(json.dumps(data,ensure_ascii=False,indent=2),'utf-8');return file
if __name__=='__main__':
    request=json.loads(Path(sys.argv[1]).read_text('utf-8'));result=call(request['tool'],request.get('arguments',{}))
    if len(sys.argv)>2:save(sys.argv[2],result)
    print(json.dumps(result,ensure_ascii=False)[:12000])
