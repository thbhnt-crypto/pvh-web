"""Persistent local MCP client for the toolkit. Loopback control preserves browser sessions during this reconstruction."""
import asyncio,json,secrets,threading
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from mcp import ClientSession,StdioServerParameters
from mcp.client.stdio import stdio_client
ROOT=Path(__file__).resolve().parents[1];TOOLKIT=Path('D:/DICH/re-toolkit');TOKEN=secrets.token_hex(24)
class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.headers.get('X-Toolkit-Session')!=TOKEN:self.send_error(403);return
        try:
            request=json.loads(self.rfile.read(int(self.headers.get('Content-Length','0'))))
            if request.get('tool')=='shutdown':
                self.server.loop.call_soon_threadsafe(self.server.finished.set);data={'shutdown':True}
            else:
                future=asyncio.run_coroutine_threadsafe(self.server.invoke(request),self.server.loop);data=future.result(timeout=620)
            body=json.dumps(data,ensure_ascii=False).encode('utf-8');self.send_response(200);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
        except Exception as exc:self.send_error(500,str(exc))
    def log_message(self,*args):pass
async def main():
    params=StdioServerParameters(command=str(TOOLKIT/'runtimes/python/Scripts/python.exe'),args=[str(TOOLKIT/'scripts/hub.py')],cwd=str(TOOLKIT))
    async with stdio_client(params) as streams:
        async with ClientSession(*streams) as session:
            await session.initialize();lock=asyncio.Lock()
            async def invoke(request):
                async with lock:
                    result=await session.call_tool(request['tool'],request.get('arguments',{}))
                    texts=[c.text for c in result.content if c.type=='text']
                    try:data=json.loads(texts[0]) if len(texts)==1 else result.model_dump(mode='json')
                    except ValueError:data=result.model_dump(mode='json')
                    return data
            server=ThreadingHTTPServer(('127.0.0.1',0),Handler);server.loop=asyncio.get_running_loop();server.finished=asyncio.Event();server.invoke=invoke
            threading.Thread(target=server.serve_forever,daemon=True).start()
            (ROOT/'evidence/browser-control.json').write_text(json.dumps({'port':server.server_port,'token':TOKEN}),'utf-8');print('READY',server.server_port,flush=True)
            await server.finished.wait();server.shutdown()
if __name__=='__main__':asyncio.run(main())
