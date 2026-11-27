"""Opt-in native smoke on local demo fixtures. Does not operate the user's browser."""
import subprocess
import uuid
from pathlib import Path
import httpx

ROOT = Path(__file__).resolve().parents[2]
LAUNCHER = ROOT / 'infra/scripts/native-demo.ps1'


def launcher(*args):
    # Descendants may inherit pipe handles on Windows; use a real log file.
    log_path = ROOT / '.runtime/native-smoke-launcher.log'
    with log_path.open('a', encoding='utf-8') as log:
        result = subprocess.run(['powershell.exe', '-NoProfile', '-File', str(LAUNCHER), *args],
                                cwd=ROOT, stdout=log, stderr=subprocess.STDOUT, timeout=180,
                                creationflags=subprocess.CREATE_NO_WINDOW)
    if result.returncode:
        raise RuntimeError('Native launcher failed; inspect .runtime/native-smoke-launcher.log.')


def main():
    launcher('-Action', 'Stop')
    try:
        launcher('-Action', 'Start', '-SkipBuild', '-WithAI')
        with httpx.Client(base_url='http://127.0.0.1:5173', timeout=20) as client:
            assert client.get('/portal/profile').status_code == 200
            assert client.get('/actuator/health').json()['status'] == 'UP'
            assert httpx.get('http://127.0.0.1:8000/health/ready').json()['postgres_connected'] is True
            assert client.post('/api/v1/auth/login', json={'username': 'admin', 'password': 'Admin@123456'}).status_code == 403
            client.get('/api/v1/auth/csrf').raise_for_status()
            response = client.post('/api/v1/auth/login', json={'username': 'admin', 'password': 'Admin@123456'},
                                   headers={'X-XSRF-TOKEN': client.cookies.get('XSRF-TOKEN')})
            assert response.status_code == 200
            client.get('/api/v1/auth/csrf').raise_for_status()
            content = b'%PDF-1.7\nNative demo persistence smoke fixture\n%%EOF'
            name = 'native-smoke-' + uuid.uuid4().hex + '.pdf'
            uploaded = client.post('/api/v1/files', files={'file': (name, content, 'application/pdf')},
                                   headers={'X-XSRF-TOKEN': client.cookies.get('XSRF-TOKEN')})
            assert uploaded.status_code == 201, uploaded.status_code
            file_id = uploaded.json()['data']['id']
            url = '/api/v1/files/' + file_id
            assert client.get(url).content == content
            assert httpx.get('http://127.0.0.1:5173' + url).status_code == 401
            print('PASS: native bundle/proxy, CSRF rejection, login, owner upload/download, anonymous download denied.')
            launcher('-Action', 'Stop')
            launcher('-Action', 'Start', '-SkipBuild', '-WithAI')
            assert client.get('/api/v1/auth/me').json()['data']['username'] == 'admin'
            assert client.get(url).content == content
            print('PASS: same HTTP session and local file survive backend/API/worker restart.')
            print('Synthetic demo upload retained for inspection: ' + file_id)
    finally:
        launcher('-Action', 'Stop')
    listeners = subprocess.run(['powershell.exe', '-NoProfile', '-Command',
        "@(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -in 5173,8080,8000,8025,1025 }).Count"],
        capture_output=True, text=True, timeout=20, creationflags=subprocess.CREATE_NO_WINDOW)
    assert listeners.returncode == 0 and int(listeners.stdout.strip()) == 0, 'A demo port is still listening after stop'
    print('PASS: all owned HTTP services stopped; PostgreSQL retained.')


if __name__ == '__main__':
    main()
