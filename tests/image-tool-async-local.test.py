"""Verify the staged CLI's two async protocols using loopback and a static PNG."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import platform
import ssl
import subprocess
import tempfile
import threading
import time
import unittest

PUBLIC = Path(__file__).resolve().parents[1] / 'docs/public'
PROGRAM = PUBLIC / 'install/myautoapi-imagines-tool/current/myautoapi-imagines-tool-linux-amd64'
ORIGIN = b'https://api.myautoapi.com'


@unittest.skipUnless(platform.system() == 'Linux' and platform.machine() == 'x86_64', 'Linux x64')
class AsyncTest(unittest.TestCase):
    def test_accept_interrupt_resume_and_download_once(self):
        with tempfile.TemporaryDirectory(prefix='docs-async-') as tmp:
            root = Path(tmp)
            cert, private = root / 'local.crt', root / 'local.key'
            subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
                            '-keyout', private, '-out', cert, '-subj', '/CN=127.0.0.1',
                            '-addext', 'subjectAltName=IP:127.0.0.1'], check=True, capture_output=True)
            fixture = (PUBLIC / 'images/quick-start/assistant-windows.png').read_bytes()
            events = []
            submissions = []
            polls = {}

            class Handler(BaseHTTPRequestHandler):
                def log_message(self, *_):
                    pass

                def reply(self, status, data):
                    png = isinstance(data, bytes)
                    body = data if png else json.dumps(data).encode()
                    self.send_response(status)
                    self.send_header('Content-Type', 'image/png' if png else 'application/json')
                    self.send_header('Content-Length', str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)

                def do_POST(self):
                    path = self.path.removeprefix(prefix)
                    events.append(('POST', path))
                    submissions.append(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
                    task = 'imgtask_%032x' % len(submissions)
                    polls[task] = 0
                    self.reply(202, dict(status='processing', task_id=task))

                def do_GET(self):
                    events.append(('GET', self.path))
                    task = self.path.removeprefix('/v1/images/tasks/')
                    if self.path == '/result.png':
                        self.reply(200, fixture)
                    elif task not in polls:
                        self.reply(404, {})
                    elif polls[task] == 0:
                        polls[task] += 1
                        self.reply(200, dict(status='unknown', task_id=task))
                    else:
                        self.reply(200, dict(status='completed', task_id=task, result_expires_at=int(time.time())+300,
                                             result=dict(data=[dict(url=base + '/result.png')])))

            server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
            self.addCleanup(server.server_close)
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            ctx.load_cert_chain(cert, private)
            server.socket = ctx.wrap_socket(server.socket, server_side=True)
            base = f'https://127.0.0.1:{server.server_port}'
            prefix = '/' + 'x' * (len(ORIGIN) - len(base) - 1)
            local = (base + prefix).encode()
            self.assertEqual(len(ORIGIN), len(local))
            # Replace only the service address in a disposable copy. Do not touch release bytes.
            data = PROGRAM.read_bytes()
            self.assertGreater(data.count(ORIGIN), 0)
            program = root / 'local-test'
            program.write_bytes(data.replace(ORIGIN, local))
            program.chmod(0o700)
            threading.Thread(target=server.serve_forever, daemon=True).start()
            self.addCleanup(server.shutdown)
            env = dict(HOME=tmp, CODEX_HOME=str(root/'codex'), SSL_CERT_FILE=str(cert),
                       PATH='/usr/bin:/bin', LANG='C.UTF-8')

            def run(*args, stdin=''):
                return subprocess.run([program, *args], text=True, cwd=tmp, env=env,
                                      input=stdin, capture_output=True, timeout=15)

            self.assertEqual(run('install', '--key-stdin', stdin='synthetic-local-test-only\n').returncode, 0)
            cases = [
                ('gpt-image-2.6-sunburst', '/v1/images/generations/async'),
                ('nano-banana-3', '/v1beta/models/nano-banana-3:generateContent/async'),
            ]
            for index, (model, route) in enumerate(cases, start=1):
                events.clear()
                task = 'imgtask_%032x' % index
                tag = 'local_test_number_%d' % index
                poll = ('GET', '/v1/images/tasks/' + task)
                first = run('generate', '--model', model, '--task-tag', tag, '--prompt', 'offline fixture',
                            '--output-name', tag, '--output-dir', str(root/'results'))
                self.assertEqual(events, [('POST', route), poll])
                self.assertNotEqual(first.returncode, 0)
                self.assertIn(task, first.stdout + first.stderr)
                resume = ('--task-tag', tag) if index == 1 else ('--task-id', task)
                result = run('resume', *resume)
                self.assertEqual(result.returncode, 0)
                self.assertEqual(Path(json.loads(result.stdout)['output_file']).read_bytes(), fixture)
                self.assertEqual(run('resume', *resume).returncode, 0)
                self.assertEqual(events, [('POST', route), poll, poll, ('GET', '/result.png')])
            self.assertEqual(submissions[0]['model'], cases[0][0])
            self.assertIn('contents', submissions[1])


if __name__ == '__main__':
    unittest.main(verbosity=2)
