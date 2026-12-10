#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
圣诞祝福树 · 后端

纯 Python 标准库：HTTP 服务 + SQLite + 匿名身份 / 微信网页授权（可选）。

运行：
    python server.py

环境变量：
    PORT             端口，默认 8000
    HOST             监听地址，默认 127.0.0.1
    BASE_URL         对外访问地址，例如 https://tree.example.com（微信授权必须）
    WECHAT_APPID     公众号 AppID（配置后启用真实微信登录）
    WECHAT_SECRET    公众号 AppSecret
    DEV_LOGIN=1      配置微信后仍开放匿名领取（仅本机调试用）
    SECRET           会话签名密钥（不设置则自动生成到 data/secret）
    DB_PATH          SQLite 文件路径
"""

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import sys
import threading
import time
import traceback
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(ROOT, 'static')
DATA_DIR = os.path.join(ROOT, 'data')
DB_PATH = os.environ.get('DB_PATH') or os.path.join(DATA_DIR, 'app.db')

HOST = os.environ.get('HOST', '127.0.0.1')
PORT = int(os.environ.get('PORT', '8000'))

WECHAT_APPID = (os.environ.get('WECHAT_APPID') or '').strip()
WECHAT_SECRET = (os.environ.get('WECHAT_SECRET') or '').strip()
BASE_URL = (os.environ.get('BASE_URL') or '').strip().rstrip('/')
DEV_LOGIN_ENV = (os.environ.get('DEV_LOGIN') or '').lower() in ('1', 'true', 'yes')
# 放在 Nginx 等本机反代后面时设为 1，才会信任 X-Forwarded-For / X-Forwarded-Proto。
# 否则反代会发现所有请求都来自 127.0.0.1：限流会算成同一个人，调试接口也会被外人当成"本机"。
TRUST_PROXY = (os.environ.get('TRUST_PROXY') or '').lower() in ('1', 'true', 'yes')

COLORS = {'ruby', 'gold', 'emerald', 'ivory', 'cobalt'}
MAX_TEXT = 80
MAX_NAME = 16

MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
    '.json': 'application/json; charset=utf-8',
}


# ---------------------------------------------------------------- 配置与存储
def load_secret():
    env = os.environ.get('SECRET')
    if env:
        return env.encode('utf-8')
    os.makedirs(DATA_DIR, exist_ok=True)
    path = os.path.join(DATA_DIR, 'secret')
    if os.path.exists(path):
        with open(path, 'rb') as fh:
            return fh.read()
    value = secrets.token_bytes(32)
    with open(path, 'wb') as fh:
        fh.write(value)
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass
    return value


SECRET = load_secret()


def db():
    conn = sqlite3.connect(DB_PATH, timeout=15)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = db()
    try:
        conn.execute('PRAGMA journal_mode=WAL')
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id          TEXT PRIMARY KEY,
                openid      TEXT UNIQUE,
                nickname    TEXT NOT NULL,
                avatar      TEXT,
                tree_slug   TEXT UNIQUE NOT NULL,
                created_at  INTEGER NOT NULL,
                recover_hash TEXT
            );
            CREATE TABLE IF NOT EXISTS messages (
                id          TEXT PRIMARY KEY,
                tree_owner  TEXT NOT NULL,
                author_id   TEXT,
                anon_id     TEXT,
                name        TEXT NOT NULL,
                text        TEXT NOT NULL,
                color       TEXT NOT NULL,
                sealed      INTEGER NOT NULL DEFAULT 0,
                unlock_at   INTEGER,
                created_at  INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_messages_tree
                ON messages(tree_owner, created_at);
            """
        )
        # 老数据库升级：补上找回码列、索引，并为已有用户生成找回码
        cols = {row[1] for row in conn.execute('PRAGMA table_info(users)').fetchall()}
        if 'recover_hash' not in cols:
            conn.execute('ALTER TABLE users ADD COLUMN recover_hash TEXT')
        conn.execute(
            'CREATE UNIQUE INDEX IF NOT EXISTS idx_users_recover ON users(recover_hash)'
        )
        missing = conn.execute('SELECT id FROM users WHERE recover_hash IS NULL').fetchall()
        for row in missing:
            conn.execute(
                'UPDATE users SET recover_hash=? WHERE id=?',
                (recover_hash(recover_code(row['id'])), row['id']),
            )
        conn.commit()
    finally:
        conn.close()


# ---------------------------------------------------------------- 小工具
def sign(value):
    mac = hmac.new(SECRET, value.encode('utf-8'), hashlib.sha256).digest()
    return value + '.' + base64.urlsafe_b64encode(mac).decode('ascii').rstrip('=')


def unsign(value):
    if not value or '.' not in value:
        return None
    raw, sig = value.rsplit('.', 1)
    mac = hmac.new(SECRET, raw.encode('utf-8'), hashlib.sha256).digest()
    expected = base64.urlsafe_b64encode(mac).decode('ascii').rstrip('=')
    return raw if hmac.compare_digest(sig, expected) else None


def recover_code(uid):
    """由用户 ID 和服务端密钥推导出的找回码（100 位随机度，形如 ABCD-EFGH-...）。

    推导式生成的好处：树主登录状态下随时可以再看到它，不必在数据库里保存明文。
    """
    mac = hmac.new(SECRET, ('recover-code:' + uid).encode('utf-8'), hashlib.sha256).digest()
    raw = base64.b32encode(mac).decode('ascii')[:20]
    return '-'.join(raw[i:i + 4] for i in range(0, 20, 4))


def recover_hash(code):
    norm = ''.join(ch for ch in str(code).upper() if ch.isalnum())
    return hmac.new(SECRET, ('recover-hash:' + norm).encode('utf-8'), hashlib.sha256).hexdigest()


def next_christmas_ts():
    now = datetime.now()
    when = datetime(now.year, 12, 25, 0, 0, 0)
    if now >= when:
        when = datetime(now.year + 1, 12, 25, 0, 0, 0)
    return int(when.timestamp())


def new_slug(conn):
    alphabet = 'abcdefghjkmnpqrstuvwxyz23456789'
    while True:
        slug = ''.join(secrets.choice(alphabet) for _ in range(8))
        if not conn.execute('SELECT 1 FROM users WHERE tree_slug=?', (slug,)).fetchone():
            return slug


def public_user(row):
    if not row:
        return None
    return {
        'id': row['id'],
        'name': row['nickname'],
        'avatar': row['avatar'],
        'slug': row['tree_slug'],
    }


RATE = {}
RATE_LOCK = threading.Lock()


def rate_ok(ip):
    now = time.time()
    with RATE_LOCK:
        stamps = [t for t in RATE.get(ip, []) if now - t < 3600]
        if len(stamps) >= 30:
            return False
        if stamps and now - stamps[-1] < 3:
            return False
        stamps.append(now)
        RATE[ip] = stamps
    return True


JOIN = {}


def join_ok(ip):
    """领取新树的频率限制：每个 IP 每小时最多 6 棵，避免脚本刷树。"""
    now = time.time()
    with RATE_LOCK:
        stamps = [t for t in JOIN.get(ip, []) if now - t < 3600]
        if len(stamps) >= 6:
            return False
        stamps.append(now)
        JOIN[ip] = stamps
    return True


RECOVER = {}


def recover_ok(ip):
    """找回尝试频率：每 IP 每小时 10 次，避免被拿来猜码。"""
    now = time.time()
    with RATE_LOCK:
        stamps = [t for t in RECOVER.get(ip, []) if now - t < 3600]
        if len(stamps) >= 10:
            return False
        stamps.append(now)
        RECOVER[ip] = stamps
    return True


# ---------------------------------------------------------------- HTTP
class App(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    server_version = 'WishTree/1.0'

    # ---------- 基础设施 ----------
    def log_message(self, fmt, *args):
        sys.stderr.write('[%s] %s\n' % (self.log_date_time_string(), fmt % args))

    def reset_request(self):
        # BaseHTTPRequestHandler 会复用同一个实例处理 keep-alive 上的多个请求，
        # 因此每个请求都要清掉上一个请求留下的 Cookie 缓存与待发 Cookie。
        self._pending = []
        self._sent = False
        self._cookie_cache = None
        self._raw_body = b''

    def do_GET(self):
        self.reset_request()
        try:
            self.route_get()
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception:
            traceback.print_exc()
            if not self._sent:
                self.send_json({'ok': False, 'error': 'server_error'}, 500)

    def do_HEAD(self):
        # 健康检查只关心服务是否在线
        self.reset_request()
        self._sent = True
        self.send_response(200)
        self.send_header('Content-Type', 'text/plain; charset=utf-8')
        self.send_header('Content-Length', '0')
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()

    def do_POST(self):
        self.reset_request()
        try:
            self.route_post()
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception:
            traceback.print_exc()
            if not self._sent:
                self.send_json({'ok': False, 'error': 'server_error'}, 500)

    def secure(self):
        if BASE_URL.startswith('https://'):
            return True
        if TRUST_PROXY and (self.headers.get('X-Forwarded-Proto') or '').lower() == 'https':
            return True
        return False

    def client_ip(self):
        """真实访客 IP。

        直接连进来时用 TCP 对端地址；只有当对端是本机反代、
        且显式设置了 TRUST_PROXY 时，才采用 X-Forwarded-For 的第一段。
        """
        peer = self.client_address[0]
        if TRUST_PROXY and peer in ('127.0.0.1', '::1', '::ffff:127.0.0.1'):
            fwd = (self.headers.get('X-Forwarded-For') or '').split(',')[0].strip()
            if fwd:
                return fwd
        return peer

    def set_cookie(self, name, value, max_age=2592000, http_only=True):
        parts = ['%s=%s' % (name, value), 'Path=/', 'Max-Age=%d' % max_age, 'SameSite=Lax']
        if http_only:
            parts.append('HttpOnly')
        if self.secure():
            parts.append('Secure')
        self._pending.append('; '.join(parts))

    def cookies(self):
        cached = getattr(self, '_cookie_cache', None)
        if cached is not None:
            return cached
        raw = self.headers.get('Cookie') or ''
        out = {}
        for chunk in raw.split(';'):
            chunk = chunk.strip()
            if not chunk or '=' not in chunk:
                continue
            key, value = chunk.split('=', 1)
            out[key.strip()] = value.strip()
        self._cookie_cache = out
        return out

    def send_json(self, payload, status=200):
        data = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('X-Frame-Options', 'SAMEORIGIN')
        for cookie in self._pending:
            self.send_header('Set-Cookie', cookie)
        self.end_headers()
        self._sent = True
        self.wfile.write(data)

    def send_bytes(self, data, content_type, status=200, extra=None):
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(data)))
        for key, value in (extra or {}).items():
            self.send_header(key, value)
        for cookie in self._pending:
            self.send_header('Set-Cookie', cookie)
        self.end_headers()
        self._sent = True
        self.wfile.write(data)

    def redirect(self, location):
        self.send_response(302)
        self.send_header('Location', location)
        self.send_header('Content-Length', '0')
        self.send_header('Cache-Control', 'no-store')
        for cookie in self._pending:
            self.send_header('Set-Cookie', cookie)
        self.end_headers()
        self._sent = True

    def read_body(self):
        """无论路由是否用到，都要把请求体读完，否则会污染 keep-alive 上的下一条请求。"""
        try:
            length = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            length = 0
        if length <= 0:
            return b''
        if length > 65536:
            self.close_connection = True
            return b''
        try:
            return self.rfile.read(length)
        except (OSError, ValueError):
            self.close_connection = True
            return b''

    def read_json(self):
        if not self._raw_body or len(self._raw_body) > 20000:
            return None
        try:
            data = json.loads(self._raw_body.decode('utf-8'))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return None
        return data if isinstance(data, dict) else None

    def same_origin(self):
        origin = self.headers.get('Origin')
        if not origin:
            return True
        try:
            netloc = urllib.parse.urlsplit(origin).netloc
        except ValueError:
            return False
        return netloc == (self.headers.get('Host') or '')

    def base_url(self):
        if BASE_URL:
            return BASE_URL
        host = self.headers.get('Host') or ('127.0.0.1:%d' % PORT)
        scheme = 'https' if self.secure() else 'http'
        return '%s://%s' % (scheme, host)

    def in_wechat(self):
        ua = (self.headers.get('User-Agent') or '').lower()
        return 'micromessenger' in ua

    def dev_allowed(self):
        if DEV_LOGIN_ENV:
            return True
        if WECHAT_APPID and WECHAT_SECRET:
            return False
        ip = self.client_ip()
        return ip in ('127.0.0.1', '::1', '::ffff:127.0.0.1')

    def anon_allowed(self):
        """匿名领取是否开放。

        没有配置微信时，任何人都可以领一棵树（这正是匿名模式）；
        配置了微信后默认关闭，只有显式 DEV_LOGIN=1 才保留本地入口。
        """
        if DEV_LOGIN_ENV:
            return True
        return not (WECHAT_APPID and WECHAT_SECRET)

    # ---------- 身份 ----------
    def current_user(self):
        uid = unsign(self.cookies().get('sess', ''))
        if not uid:
            return None
        conn = db()
        try:
            return conn.execute('SELECT * FROM users WHERE id=?', (uid,)).fetchone()
        finally:
            conn.close()

    def anon_id(self, create=False):
        raw = self.cookies().get('anon', '')
        aid = unsign(raw) if raw else None
        if aid:
            return aid
        if not create:
            return None
        aid = 'a_' + secrets.token_hex(12)
        self.set_cookie('anon', sign(aid), 365 * 86400)
        return aid

    def me_payload(self, user):
        return {
            'ok': True,
            'loggedIn': bool(user),
            'name': user['nickname'] if user else None,
            'avatar': user['avatar'] if user else None,
            'slug': user['tree_slug'] if user else None,
            'inWechat': self.in_wechat(),
            'wechatConfigured': bool(WECHAT_APPID and WECHAT_SECRET),
            'anonLogin': self.anon_allowed(),
            'devLogin': self.dev_allowed(),
        }

    # ---------- 路由 ----------
    def route_get(self):
        parsed = urllib.parse.urlsplit(self.path)
        path = urllib.parse.unquote(parsed.path)
        query = urllib.parse.parse_qs(parsed.query)

        if path == '/api/me':
            self.send_json(self.me_payload(self.current_user()))
            return

        if path == '/api/anon/code':
            self.anon_code()
            return

        match = re.match(r'^/api/tree/([a-z0-9]{4,32})/?$', path)
        if match:
            payload = self.tree_payload(match.group(1))
            if payload is None:
                self.send_json({'ok': False, 'error': 'tree_not_found'}, 404)
            else:
                self.send_json(payload)
            return

        if path == '/auth/wechat':
            self.wechat_start(query)
            return

        if path == '/auth/wechat/callback':
            self.wechat_callback(query)
            return

        if path == '/healthz':
            self.send_json({'ok': True})
            return

        if path == '/favicon.svg' or path == '/favicon.ico':
            self.serve_static('favicon.svg')
            return

        if path in ('/styles.css', '/app.js', '/qrcode.js', '/jsqr.js'):
            self.serve_static(path.lstrip('/'))
            return

        if path == '/' or re.match(r'^/t/[a-z0-9]{4,32}/?$', path):
            self.serve_static('index.html', is_html=True)
            return

        if path.startswith('/api/'):
            self.send_json({'ok': False, 'error': 'not_found'}, 404)
            return

        self.redirect('/')

    def route_post(self):
        parsed = urllib.parse.urlsplit(self.path)
        path = urllib.parse.unquote(parsed.path)

        # 先读完请求体，保证 keep-alive 连接上的请求边界正确
        self._raw_body = self.read_body()

        if not self.same_origin():
            self.send_json({'ok': False, 'error': 'bad_origin'}, 403)
            return

        match = re.match(r'^/api/tree/([a-z0-9]{4,32})/wish$', path)
        if match:
            self.post_wish(match.group(1))
            return

        if path in ('/api/anon/login', '/api/dev/login'):
            self.anon_login()
            return

        if path == '/api/anon/recover':
            self.anon_recover()
            return

        if path == '/api/logout':
            self.set_cookie('sess', '', 0)
            self.send_json({'ok': True})
            return

        self.send_json({'ok': False, 'error': 'not_found'}, 404)

    # ---------- 树与留言 ----------
    def tree_payload(self, slug):
        conn = db()
        try:
            owner = conn.execute('SELECT * FROM users WHERE tree_slug=?', (slug,)).fetchone()
            if not owner:
                return None
            user = self.current_user()
            anon = self.anon_id(create=False)
            is_owner = bool(user and owner['id'] == user['id'])
            rows = conn.execute(
                'SELECT * FROM messages WHERE tree_owner=? ORDER BY created_at ASC, rowid ASC',
                (owner['id'],),
            ).fetchall()

            now = int(time.time())
            items = []
            for row in rows:
                # 登录之后只认 author_id；匿名 Cookie 只对未登录的访客生效，
                # 否则同一浏览器换账号后会把别人的匿名留言误认成“自己写的”。
                mine = False
                if user:
                    if row['author_id'] and row['author_id'] == user['id']:
                        mine = True
                elif anon and row['anon_id'] and row['anon_id'] == anon:
                    mine = True
                if not (mine or is_owner):
                    continue

                sealed = bool(row['sealed'])
                unlock_at = row['unlock_at'] or 0
                unlocked = (not sealed) or now >= unlock_at
                show_text = mine or (not sealed) or unlocked

                items.append({
                    'id': row['id'],
                    'name': row['name'],
                    'text': row['text'] if show_text else None,
                    'color': row['color'] if row['color'] in COLORS else 'gold',
                    'sealed': sealed,
                    'unlocked': True if not sealed else unlocked,
                    'unlockAt': unlock_at * 1000 if sealed else None,
                    'mine': mine,
                    'createdAt': row['created_at'] * 1000,
                })

            return {
                'ok': True,
                'session': self.me_payload(user),
                'tree': {
                    'slug': slug,
                    'ownerName': owner['nickname'],
                    'ownerAvatar': owner['avatar'],
                    'isOwner': is_owner,
                    'total': len(rows),
                    'visible': len(items),
                    'createdAt': owner['created_at'] * 1000,
                },
                'messages': items,
            }
        finally:
            conn.close()

    def post_wish(self, slug):
        if not rate_ok(self.client_ip()):
            self.send_json({
                'ok': False,
                'error': 'rate_limit',
                'message': '慢一点，先喝口热可可再写。',
            }, 429)
            return

        data = self.read_json()
        if data is None:
            self.send_json({'ok': False, 'error': 'bad_request'}, 400)
            return

        text = str(data.get('text') or '').strip()
        name = str(data.get('name') or '').strip()[:MAX_NAME]
        color = str(data.get('color') or 'gold')
        sealed = bool(data.get('sealed'))

        if not text:
            self.send_json({'ok': False, 'error': 'empty_text', 'message': '先写一句祝福吧。'}, 400)
            return
        text = text[:MAX_TEXT]
        if color not in COLORS:
            color = 'gold'
        if not name:
            name = '匿名'

        conn = db()
        try:
            owner = conn.execute('SELECT * FROM users WHERE tree_slug=?', (slug,)).fetchone()
            if not owner:
                self.send_json({'ok': False, 'error': 'tree_not_found'}, 404)
                return

            user = self.current_user()
            anon = None if user else self.anon_id(create=True)
            now = int(time.time())
            mid = 'm_' + secrets.token_hex(8)
            unlock_at = next_christmas_ts() if sealed else None

            conn.execute(
                'INSERT INTO messages '
                '(id, tree_owner, author_id, anon_id, name, text, color, sealed, unlock_at, created_at) '
                'VALUES (?,?,?,?,?,?,?,?,?,?)',
                (mid, owner['id'], user['id'] if user else None, anon,
                 name, text, color, 1 if sealed else 0, unlock_at, now),
            )
            conn.commit()
        finally:
            conn.close()

        self.send_json({'ok': True, 'id': mid})

    # ---------- 匿名领取 ----------
    def anon_login(self):
        if not self.anon_allowed():
            self.send_json({
                'ok': False, 'error': 'anon_disabled',
                'message': '当前没有开放匿名领取。',
            }, 403)
            return

        data = self.read_json() or {}

        # 本地调试：直接以某棵树树主的身份登录（仅 loopback / DEV_LOGIN 下可用）
        as_slug = str(data.get('as') or '').strip()
        if as_slug and self.dev_allowed() and re.match(r'^[a-z0-9]{4,32}$', as_slug):
            conn = db()
            try:
                row = conn.execute('SELECT * FROM users WHERE tree_slug=?', (as_slug,)).fetchone()
            finally:
                conn.close()
            if not row:
                self.send_json({'ok': False, 'error': 'tree_not_found'}, 404)
                return
            self.set_cookie('sess', sign(row['id']), 30 * 86400)
            self.send_json({'ok': True, 'slug': row['tree_slug'], 'name': row['nickname'],
                            'switched': True})
            return

        if not join_ok(self.client_ip()):
            self.send_json({
                'ok': False, 'error': 'rate_limit',
                'message': '领取得太频繁了，歇一会儿再来。',
            }, 429)
            return

        name = str(data.get('name') or '').strip()[:MAX_NAME] or '圣诞树友'

        conn = db()
        try:
            uid = 'u_' + secrets.token_hex(8)
            code = recover_code(uid)
            slug = new_slug(conn)
            now = int(time.time())
            conn.execute(
                'INSERT INTO users (id, openid, nickname, avatar, tree_slug, created_at, recover_hash) '
                'VALUES (?,?,?,?,?,?,?)',
                (uid, None, name, None, slug, now, recover_hash(code)),
            )
            anon = self.anon_id(create=False)
            if anon:
                conn.execute(
                    'UPDATE messages SET author_id=?, anon_id=NULL WHERE anon_id=?',
                    (uid, anon),
                )
            conn.commit()
        finally:
            conn.close()

        if anon:
            self.set_cookie('anon', '', 0)
        self.set_cookie('sess', sign(uid), 30 * 86400)
        self.send_json({'ok': True, 'slug': slug, 'name': name, 'recover': code})

    def anon_code(self):
        """登录状态下取回自己的找回码。"""
        user = self.current_user()
        if not user:
            self.send_json({'ok': False, 'error': 'not_logged_in'}, 401)
            return
        code = recover_code(user['id'])
        conn = db()
        try:
            conn.execute(
                'UPDATE users SET recover_hash=? WHERE id=?',
                (recover_hash(code), user['id']),
            )
            conn.commit()
        finally:
            conn.close()
        self.send_json({'ok': True, 'code': code})

    def anon_recover(self):
        if not recover_ok(self.client_ip()):
            self.send_json({
                'ok': False, 'error': 'rate_limit',
                'message': '试得太频繁了，过一会儿再来。',
            }, 429)
            return
        data = self.read_json() or {}
        raw = str(data.get('code') or '')
        norm = ''.join(ch for ch in raw.upper() if ch.isalnum())
        if len(norm) < 16:
            self.send_json({
                'ok': False, 'error': 'invalid_code',
                'message': '找回码不对，再检查一下。',
            }, 400)
            return

        conn = db()
        try:
            row = conn.execute(
                'SELECT * FROM users WHERE recover_hash=?', (recover_hash(norm),)
            ).fetchone()
        finally:
            conn.close()
        if not row:
            self.send_json({
                'ok': False, 'error': 'invalid_code',
                'message': '找回码不对，再检查一下。',
            }, 404)
            return

        self.set_cookie('sess', sign(row['id']), 30 * 86400)
        self.send_json({'ok': True, 'slug': row['tree_slug'], 'name': row['nickname']})

    # ---------- 微信 OAuth ----------
    def wechat_start(self, query):
        if not (WECHAT_APPID and WECHAT_SECRET):
            self.redirect('/?auth=not_configured')
            return
        state = secrets.token_urlsafe(18)
        self.set_cookie('wx_state', sign(state), 600)
        nxt = (query.get('next') or [''])[0]
        if nxt.startswith('/') and not nxt.startswith('//'):
            self.set_cookie('wx_next', sign(nxt), 600)

        params = urllib.parse.urlencode({
            'appid': WECHAT_APPID,
            'redirect_uri': self.base_url() + '/auth/wechat/callback',
            'response_type': 'code',
            'scope': 'snsapi_userinfo',
            'state': state,
        })
        self.redirect('https://open.weixin.qq.com/connect/oauth2/authorize?' + params + '#wechat_redirect')

    def wechat_callback(self, query):
        code = (query.get('code') or [''])[0]
        state = (query.get('state') or [''])[0]
        expected = unsign(self.cookies().get('wx_state', '') or '')
        if not expected or not state or not hmac.compare_digest(state, expected):
            self.redirect('/?auth=state')
            return
        if not code:
            self.redirect('/?auth=denied')
            return

        try:
            token_url = 'https://api.weixin.qq.com/sns/oauth2/access_token?' + urllib.parse.urlencode({
                'appid': WECHAT_APPID,
                'secret': WECHAT_SECRET,
                'code': code,
                'grant_type': 'authorization_code',
            })
            with urllib.request.urlopen(token_url, timeout=10) as resp:
                token = json.loads(resp.read().decode('utf-8'))
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
            self.redirect('/?auth=network')
            return

        openid = token.get('openid')
        access_token = token.get('access_token')
        if not openid or not access_token:
            self.redirect('/?auth=token')
            return

        nickname = None
        avatar = None
        try:
            info_url = 'https://api.weixin.qq.com/sns/userinfo?' + urllib.parse.urlencode({
                'access_token': access_token,
                'openid': openid,
                'lang': 'zh_CN',
            })
            with urllib.request.urlopen(info_url, timeout=10) as resp:
                info = json.loads(resp.read().decode('utf-8'))
            nickname = (info.get('nickname') or '').strip()[:MAX_NAME] or None
            avatar = info.get('headimgurl') or None
            if avatar and avatar.startswith('http://'):
                avatar = 'https://' + avatar[len('http://'):]
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
            pass

        conn = db()
        try:
            row = conn.execute('SELECT * FROM users WHERE openid=?', (openid,)).fetchone()
            if row:
                uid = row['id']
                slug = row['tree_slug']
                conn.execute(
                    'UPDATE users SET nickname=?, avatar=?, '
                    'recover_hash=COALESCE(recover_hash, ?) WHERE id=?',
                    (nickname or row['nickname'],
                     avatar if avatar is not None else row['avatar'],
                     recover_hash(recover_code(uid)),
                     uid),
                )
            else:
                uid = 'u_' + secrets.token_hex(8)
                slug = new_slug(conn)
                conn.execute(
                    'INSERT INTO users '
                    '(id, openid, nickname, avatar, tree_slug, created_at, recover_hash) '
                    'VALUES (?,?,?,?,?,?,?)',
                    (uid, openid, nickname or '圣诞树友', avatar, slug, int(time.time()),
                     recover_hash(recover_code(uid))),
                )

            anon = self.anon_id(create=False)
            if anon:
                conn.execute(
                    'UPDATE messages SET author_id=?, anon_id=NULL WHERE anon_id=?',
                    (uid, anon),
                )
            conn.commit()
        finally:
            conn.close()

        nxt = unsign(self.cookies().get('wx_next', '') or '')
        if not (nxt and nxt.startswith('/') and not nxt.startswith('//')):
            nxt = '/t/' + slug

        if anon:
            self.set_cookie('anon', '', 0)
        self.set_cookie('sess', sign(uid), 30 * 86400)
        self.set_cookie('wx_state', '', 0)
        self.set_cookie('wx_next', '', 0)
        self.redirect(nxt)

    # ---------- 静态文件 ----------
    def serve_static(self, name, is_html=False):
        path = os.path.normpath(os.path.join(STATIC_DIR, name))
        if not path.startswith(os.path.normpath(STATIC_DIR) + os.sep):
            self.send_json({'ok': False, 'error': 'not_found'}, 404)
            return
        if not os.path.isfile(path):
            self.send_json({'ok': False, 'error': 'not_found'}, 404)
            return
        with open(path, 'rb') as fh:
            data = fh.read()
        ext = os.path.splitext(path)[1].lower()
        extra = {
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'no-referrer',
        }
        if is_html or ext == '.html':
            extra['Content-Security-Policy'] = (
                "default-src 'self'; img-src 'self' https: data:; "
                "style-src 'self' 'unsafe-inline'; script-src 'self'; "
                "connect-src 'self'; base-uri 'none'; form-action 'self'"
            )
            extra['X-Frame-Options'] = 'SAMEORIGIN'
        self.send_bytes(data, MIME.get(ext, 'application/octet-stream'), extra=extra)


def main():
    global HOST, PORT
    args = sys.argv[1:]
    for i, arg in enumerate(args):
        if arg == '--port' and i + 1 < len(args):
            try:
                PORT = int(args[i + 1])
            except ValueError:
                pass
        elif arg == '--host' and i + 1 < len(args):
            HOST = args[i + 1]

    init_db()
    server = ThreadingHTTPServer((HOST, PORT), App)
    server.daemon_threads = True
    if WECHAT_APPID and WECHAT_SECRET:
        mode = '微信登录已配置'
    else:
        mode = '匿名领取已开启（未配置微信，任何人都能领一棵树）'
    print('圣诞祝福树  ->  http://%s:%d' % (HOST, PORT))
    print('模式: %s' % mode)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\n再见，圣诞快乐。')
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
