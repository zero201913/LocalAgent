"""Local-only feedback desk. Run python lab.py --open."""
import argparse
import json
import re
import secrets
import tempfile
import traceback
from threading import Lock
import unicodedata
import webbrowser
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from train import ROOT, read, train, threadpool_limits

ASSETS = {'index.html', 'guide.html', 'web/style.css', 'web/inference.js',
          'web/desk.js', 'web/policy.js', 'web/agent.js', 'web/lab.js',
          'web/lab.css', 'web/model.js', 'report.json'}
CATEGORIES = set(r['label'] for r in read('train'))


def normalize(text):
    return re.sub(r'[\W_]+', '', unicodedata.normalize('NFKC', text).casefold())


def load(path):
    return json.loads(path.read_text(encoding='utf8'))


def save(path, data):
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf8')
    tmp.replace(path)


class Lab:
    def __init__(self, folder):
        self.lock = Lock()
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)
        self.path = self.folder / 'state.json'
        if not self.path.exists():
            save(self.path, dict(active='base', feedback={}, history=[], revision=0))
        self.reserved = {normalize(r['text']) for split in ('test', 'valid') for r in read(split)}
        self.existing = {normalize(r['text']) for r in read('train')}

    def directory(self, version):
        return ROOT if version == 'base' else self.folder / version

    def view(self):
        state = load(self.path)
        versions = []
        for item in [dict(id='base', name='基础模型', count=0)] + state['history']:
            report = load(self.directory(item['id']) / 'report.json')
            versions.append({**item, 'report': report})
        return dict(active=state['active'], revision=state['revision'], versions=versions,
                    feedback=list(state['feedback'].values())[::-1])

    def change(self, op, body):
        state = load(self.path)
        if body.get('revision') != state['revision']:
            raise ValueError('数据已更新，请刷新页面后再试')
        feedback = state['feedback']
        if op in ('save', 'remove'):
            text = body.get('text')
            if not isinstance(text, str) or len(text) > 240 or not normalize(text):
                raise ValueError('请填写 1 至 240 个字符的有效留言')
            key = normalize(text)
            if op == 'remove':
                feedback.pop(key, None)
            else:
                label, predicted = body.get('label'), body.get('predicted')
                if label not in CATEGORIES or predicted not in CATEGORIES:
                    raise ValueError('请选择有效分类')
                if key in self.reserved:
                    raise ValueError('这条留言属于验证集或测试集，请换用独立的新样本')
                if key in self.existing:
                    raise ValueError('基础训练集已包含这条留言，请换用新样本')
                feedback.pop(key, None)
                feedback[key] = dict(text=text.strip(), label=label, predicted=predicted,
                                     version=state['active'], time=datetime.now().isoformat(timespec='seconds'))
        elif op == 'train':
            if not feedback:
                raise ValueError('请先保存至少一条标注')
            version = secrets.token_hex(8)
            dest = self.directory(version)
            records = list(feedback.values())
            extra = [dict(text=r['text'], label=r['label'], group=f'feedback-{i}')
                     for i, r in enumerate(records)]
            with tempfile.TemporaryDirectory(dir=self.folder) as tmp:
                with threadpool_limits(limits=1):
                    train(extra, Path(tmp))
                save(Path(tmp) / 'samples.json', records)
                Path(tmp).rename(dest)
            n = len(state['history']) + 1
            state['history'].append(dict(id=version, name=f'模型 {n:02d}', count=len(extra),
                                         time=datetime.now().strftime('%m-%d %H:%M')))
        elif op == 'activate':
            target = body.get('id')
            if target not in ['base'] + [v['id'] for v in state['history']]:
                raise ValueError('找不到这个版本')
            state['active'] = target
        else:
            raise ValueError('未知操作')
        state['revision'] += 1
        save(self.path, state)
        return self.view()


class Handler(BaseHTTPRequestHandler):
    def reply(self, data, status=200, kind='application/json'):
        if not isinstance(data, bytes):
            data = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', kind + '; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.headers.get('Host') != self.server.host:
            return self.reply({}, 403)
        path = urlsplit(self.path).path[1:] or 'index.html'
        lab = self.server.lab
        if path == 'api/state':
            return self.reply(lab.view())
        if path not in ASSETS:
            return self.reply({}, 404)
        folder = ROOT
        if path in ('web/model.js', 'report.json'):
            version = load(lab.path)['active']
            folder = lab.directory(version)
        data = (folder / path).read_bytes()
        if path == 'web/model.js':
            data += b'\nglobalThis.PARCEL_VERSION=' + json.dumps(version).encode() + b';'
        mime = {'js':'text/javascript', 'css':'text/css', 'html':'text/html', 'json':'application/json'}
        self.reply(data, kind=mime[path.split('.')[-1]])

    def do_POST(self):
        if (self.headers.get('Host') != self.server.host or
                self.headers.get('Origin') != 'http://' + self.server.host or
                self.headers.get_content_type() != 'application/json' or
                not self.path.startswith('/api/')):
            return self.reply({}, 403)
        try:
            length = int(self.headers.get('Content-Length', 0))
            if not 0 < length <= 8192:
                raise ValueError('请求大小不正确')
            body = json.loads(self.rfile.read(length))
            if not isinstance(body, dict):
                raise ValueError('请求格式错误')
            with self.server.lab.lock:
                result = self.server.lab.change(self.path[5:], body)
        except (ValueError, TypeError) as error:
            return self.reply(dict(error=str(error)), 400)
        except Exception:
            traceback.print_exc()
            return self.reply(dict(error='操作失败，请检查服务窗口中的错误信息'), 500)
        self.reply(result)


def serve(port=8765, folder=ROOT / '.parcel'):
    server = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    server.host = '127.0.0.1:' + str(server.server_port)
    server.lab = Lab(folder)
    return server


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--open', action='store_true')
    args = parser.parse_args()
    with serve() as http:
        url = 'http://' + http.host + '/'
        print('Parcel 1.1   ' + url + '   Ctrl+C to stop', flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            http.serve_forever()
        except KeyboardInterrupt:
            pass
