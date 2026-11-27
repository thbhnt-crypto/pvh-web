"""Inspect the user-supplied public site through the shared toolkit MCP, preserving observations."""
import asyncio,json
from pathlib import Path
from mcp import ClientSession,StdioServerParameters
from mcp.client.stdio import stdio_client
ROOT=Path(__file__).resolve().parents[1];EVIDENCE=ROOT/'evidence';EVIDENCE.mkdir(parents=True,exist_ok=True)
TOOLKIT=Path('D:/DICH/re-toolkit')
def texts(result):return '\n'.join(c.text for c in result.content if c.type=='text')
async def main():
    params=StdioServerParameters(command=str(TOOLKIT/'runtimes/python/Scripts/python.exe'),args=[str(TOOLKIT/'scripts/hub.py')],cwd=str(TOOLKIT))
    async with stdio_client(params) as streams:
        async with ClientSession(*streams) as session:
            await session.initialize()
            for tool,args,label in [('backend_tools',{'backend':'chrome-devtools','limit':100},'chrome-schemas'),('capture_web',{'url':'https://th-truongdinh-donghungthuan.hcm.dlib.vn'},'initial-capture')]:
                result=await session.call_tool(tool,args);(EVIDENCE/(label+'.json')).write_text(texts(result),'utf-8');print(label,texts(result)[:3500],flush=True)
            result=await session.call_tool('call_backend',{'backend':'chrome-devtools','tool':'list_pages','arguments':{}});print('PAGES',texts(result),flush=True)
            # Page 1 is the first explicitly opened page in the isolated backend.
            for tool,args,label in [('take_snapshot',{'pageId':1},'initial-snapshot'),('take_screenshot',{'pageId':1,'fullPage':True,'filePath':str(EVIDENCE/'original-desktop.png')},'initial-screenshot'),('evaluate_script',{'pageId':1,'function':'() => ({url:location.href,body:document.body.innerText,html:document.documentElement.outerHTML})'},'initial-dom')]:
                result=await session.call_tool('call_backend',{'backend':'chrome-devtools','tool':tool,'arguments':args});(EVIDENCE/(label+'.json')).write_text(texts(result),'utf-8');print(label,texts(result)[:4500],flush=True)
if __name__=='__main__':asyncio.run(main())
