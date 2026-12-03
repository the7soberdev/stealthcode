#!/usr/bin/env python3
"""Rotating local egress proxy for the detached OpenCode v2.1.2 engine.

OpenCode (Bun runtime) reads HTTP_PROXY / HTTPS_PROXY from its environment.
This process owns a single stable local proxy address and swaps the *upstream*
egress identity underneath it. The provider therefore sees a different source
IP without the operator ever touching the router.

Upstream types:
  direct  - native WAN address (188.x.x.x on this box)
  http    - standard HTTP CONNECT proxy (http://user:pass@host:port)
  socks5  - SOCKS5 proxy, e.g. the dedicated Tor instance at 127.0.0.1:9052

Rotation triggers:
  auto      - a 429 / rate-limit line appears in the watched log
  interval  - every N minutes
  manual    - `egressctl next` / `egressctl use ID`

For plain HTTP requests an identity may also carry `spoof_ip`; the proxy adds
X-Forwarded-For / X-Real-IP / CF-Connecting-IP. That is the "resembles an IP
change" layer. It only has an effect when the far end trusts forwarded headers.
HTTPS API traffic cannot be header-spoofed without TLS termination; real
rotation for HTTPS requires an upstream proxy with a different egress IP.
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import random
import re
import socket
import socketserver
import struct
import sys
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
VAR = ROOT / "var" / "egress"
CONFIG = ROOT / "egress" / "egress.json"
STATE = VAR / "state.json"
LOG = VAR / "rotations.jsonl"
PID = VAR / "egress.pid"

IP_RE = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")
LIMIT_RE = re.compile(r"429|rate.?limit|quota exceeded|too many requests", re.I)


def now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def load_json(path: Path, default):
    try:
        return json.loads(path.read_text())
    except (OSError, ValueError):
        return default


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, indent=2) + "\n")
    os.replace(tmp, path)


def append_log(entry: dict) -> None:
    LOG.parent.mkdir(parents=True, exist_ok=True)
    with LOG.open("a") as fh:
        fh.write(json.dumps(entry) + "\n")


# --------------------------------------------------------------------------
# state / config
# --------------------------------------------------------------------------

def default_config() -> dict:
    return {
        "listen": "127.0.0.1:8899",
        "mode": "auto",
        "rotate_minutes": 0,
        "echo_urls": ["http://api.ipify.org", "http://ifconfig.me/ip"],
        "watch_logs": [
            str(ROOT / "var" / "engine" / "engine.log"),
            str(Path.home() / ".stealthcode" / "log" / "*.log"),
        ],
        "identities": [
            {"id": "direct", "type": "direct", "label": "native WAN"},
            {
                "id": "tor",
                "type": "socks5",
                "url": "socks5://127.0.0.1:9052",
                "label": "dedicated Tor circuit",
                "control": "127.0.0.1:9051",
            },
        ],
    }


def get_config() -> dict:
    cfg = load_json(CONFIG, None)
    if not isinstance(cfg, dict):
        cfg = default_config()
        save_json(CONFIG, cfg)
    return cfg


def get_state(cfg: dict) -> dict:
    state = load_json(STATE, None)
    ids = [i["id"] for i in cfg["identities"]]
    if not isinstance(state, dict):
        state = {}
    state.setdefault("index", 0)
    state.setdefault("pinned", None)
    state.setdefault("observed", {})
    state.setdefault("rotations", 0)
    state.setdefault("last_rotation", None)
    if state["index"] >= len(ids):
        state["index"] = 0
    return state


def current_identity(cfg: dict, state: dict) -> dict:
    ids = cfg["identities"]
    if state.get("pinned"):
        for ident in ids:
            if ident["id"] == state["pinned"]:
                return ident
    return ids[state["index"] % len(ids)]


def set_identity(cfg: dict, state: dict, ident_id: str, reason: str) -> dict:
    ids = cfg["identities"]
    for n, ident in enumerate(ids):
        if ident["id"] == ident_id:
            state["index"] = n
            state["pinned"] = None
            break
    else:
        raise ValueError(f"unknown identity: {ident_id}")
    state["rotations"] = int(state.get("rotations", 0)) + 1
    state["last_rotation"] = now()
    save_json(STATE, state)
    append_log({
        "at": now(), "identity": ident_id, "reason": reason,
        "observed_ip": state["observed"].get(ident_id),
    })
    return ids[n]


def rotate(cfg: dict, state: dict, reason: str) -> dict:
    ids = cfg["identities"]
    if len(ids) < 2:
        return current_identity(cfg, state)
    nxt = ids[(state["index"] + 1) % len(ids)]
    ident = set_identity(cfg, state, nxt["id"], reason)
    if ident.get("control"):
        newnym(ident["control"])
    return ident


# --------------------------------------------------------------------------
# Tor control: force a fresh circuit so the exit IP really changes
# --------------------------------------------------------------------------

def newnym(control: str) -> bool:
    try:
        host, port = control.rsplit(":", 1)
        cookie = ROOT / "var" / "tor" / "control_auth_cookie"
        with socket.create_connection((host, int(port)), timeout=5) as s:
            if cookie.exists():
                cmd = "AUTHENTICATE " + cookie.read_bytes().hex() + "\r\n"
            else:
                cmd = "AUTHENTICATE \"\"\r\n"
            s.sendall(cmd.encode())
            head = s.recv(256)
            if not head.startswith(b"250"):
                return False
            s.sendall(b"SIGNAL NEWNYM\r\n")
            return s.recv(256).startswith(b"250")
    except OSError:
        return False


# --------------------------------------------------------------------------
# upstream connections
# --------------------------------------------------------------------------

def recv_exact(sock: socket.socket, n: int) -> bytes:
    out = b""
    while len(out) < n:
        chunk = sock.recv(n - len(out))
        if not chunk:
            raise OSError("upstream closed")
        out += chunk
    return out


def read_headers(sock: socket.socket, limit: int = 65536) -> tuple[bytes, bytes]:
    data = b""
    while b"\r\n\r\n" not in data:
        chunk = sock.recv(4096)
        if not chunk:
            raise OSError("upstream closed during headers")
        data += chunk
        if len(data) > limit:
            raise OSError("header overflow")
    head, rest = data.split(b"\r\n\r\n", 1)
    return head, rest


def parse_proxy(url: str) -> tuple[str, int, str | None]:
    p = urlparse(url if "://" in url else "http://" + url)
    host = p.hostname or "127.0.0.1"
    port = p.port or (9052 if p.scheme in ("socks5", "socks5h") else 8080)
    auth = None
    if p.username:
        raw = f"{p.username}:{p.password or ''}".encode()
        auth = base64.b64encode(raw).decode()
    return host, port, auth


def connect_upstream(ident: dict, host: str, port: int, timeout: float = 20.0) -> socket.socket:
    kind = ident.get("type", "direct")
    if kind == "direct":
        return socket.create_connection((host, port), timeout=timeout)

    ph, pp, auth = parse_proxy(ident["url"])

    if kind == "socks5":
        s = socket.create_connection((ph, pp), timeout=timeout)
        try:
            s.sendall(b"\x05\x01\x00")
            ver, method = recv_exact(s, 2)
            if ver != 5 or method != 0:
                raise OSError("SOCKS5 auth method rejected")
            target = host.encode("latin-1")
            req = b"\x05\x01\x00\x03" + bytes([len(target)]) + target + struct.pack("!H", port)
            s.sendall(req)
            reply = recv_exact(s, 4)
            if reply[1] != 0:
                raise OSError(f"SOCKS5 connect failed: {reply[1]}")
            atyp = reply[3]
            if atyp == 1:
                recv_exact(s, 4)
            elif atyp == 3:
                recv_exact(s, recv_exact(s, 1)[0])
            elif atyp == 4:
                recv_exact(s, 16)
            recv_exact(s, 2)  # BND.PORT — consuming it prevents stray bytes in the tunnel
            return s
        except Exception:
            s.close()
            raise

    if kind == "http":
        s = socket.create_connection((ph, pp), timeout=timeout)
        try:
            req = f"CONNECT {host}:{port} HTTP/1.1\r\nHost: {host}:{port}\r\n"
            if auth:
                req += f"Proxy-Authorization: Basic {auth}\r\n"
            s.sendall(req.encode() + b"\r\n")
            head, _ = read_headers(s)
            status = head.split(b"\r\n", 1)[0]
            if b" 200 " not in status and not status.endswith(b"200"):
                raise OSError("HTTP proxy CONNECT rejected: " + status.decode("latin-1"))
            return s
        except Exception:
            s.close()
            raise

    raise OSError(f"unknown upstream type: {kind}")


def http_get(ident: dict, host: str, path: str, timeout: float = 12.0) -> str:
    """Fetch a plain-HTTP URL through one identity; returns the response body."""
    port = 80
    kind = ident.get("type", "direct")
    if kind == "http":
        ph, pp, auth = parse_proxy(ident["url"])
        s = socket.create_connection((ph, pp), timeout=timeout)
        req = f"GET http://{host}{path} HTTP/1.1\r\nHost: {host}\r\n"
        if auth:
            req += f"Proxy-Authorization: Basic {auth}\r\n"
    else:
        s = connect_upstream(ident, host, port, timeout)
        req = f"GET {path} HTTP/1.1\r\nHost: {host}\r\n"
    req += "User-Agent: egress-rotator/1.0\r\nConnection: close\r\n\r\n"
    s.sendall(req.encode())
    try:
        head, rest = read_headers(s)
        body = rest
        while True:
            chunk = s.recv(65536)
            if not chunk:
                break
            body += chunk
        return body.decode("latin-1", "replace")
    finally:
        s.close()


def apparent_ip(ident: dict, cfg: dict) -> str | None:
    for url in cfg.get("echo_urls", []):
        p = urlparse(url)
        try:
            body = http_get(ident, p.hostname or "api.ipify.org", p.path or "/")
            match = IP_RE.search(body)
            if match:
                return match.group(0)
        except Exception:
            continue
    return None


# --------------------------------------------------------------------------
# relay
# --------------------------------------------------------------------------

def pump(src: socket.socket, dst: socket.socket) -> None:
    try:
        while True:
            data = src.recv(65536)
            if not data:
                break
            dst.sendall(data)
    except OSError:
        pass
    finally:
        try:
            dst.shutdown(socket.SHUT_WR)
        except OSError:
            pass


def relay(client: socket.socket, upstream: socket.socket, initial: bytes = b"") -> None:
    if initial:
        try:
            upstream.sendall(initial)
        except OSError:
            return
    a = threading.Thread(target=pump, args=(client, upstream), daemon=True)
    b = threading.Thread(target=pump, args=(upstream, client), daemon=True)
    a.start()
    b.start()
    a.join()
    b.join()
    for s in (client, upstream):
        try:
            s.close()
        except OSError:
            pass


def spoof_headers(raw: bytes, spoof_ip: str | None, enabled: bool) -> bytes:
    if not enabled or not spoof_ip:
        return raw
    head, rest = raw.split(b"\r\n\r\n", 1) if b"\r\n\r\n" in raw else (raw, b"")
    lines = head.split(b"\r\n")
    out = [lines[0]]
    for line in lines[1:]:
        low = line.lower()
        if low.startswith((b"x-forwarded-for:", b"x-real-ip:", b"cf-connecting-ip:")):
            continue
        out.append(line)
    out += [
        f"X-Forwarded-For: {spoof_ip}".encode(),
        f"X-Real-IP: {spoof_ip}".encode(),
        f"CF-Connecting-IP: {spoof_ip}".encode(),
    ]
    return b"\r\n".join(out) + b"\r\n\r\n" + rest


# --------------------------------------------------------------------------
# local proxy
# --------------------------------------------------------------------------

class ProxyHandler(socketserver.BaseRequestHandler):
    def handle(self) -> None:
        cfg = get_config()
        state = get_state(cfg)
        ident = current_identity(cfg, state)
        try:
            data = b""
            while b"\r\n\r\n" not in data:
                chunk = self.request.recv(4096)
                if not chunk:
                    return
                data += chunk
                if len(data) > 65536:
                    return
            head, rest = data.split(b"\r\n\r\n", 1)
            parts = head.split(b"\r\n")
            request_line = parts[0].decode("latin-1")
            headers = {}
            for line in parts[1:]:
                if b":" in line:
                    k, v = line.split(b":", 1)
                    headers[k.decode("latin-1").lower()] = v.decode("latin-1").strip()

            method, target, _ = request_line.split(" ", 2)

            if method.upper() == "CONNECT":
                host, _, port = target.partition(":")
                port = int(port or 443)
                upstream = connect_upstream(ident, host, port)
                self.request.sendall(b"HTTP/1.1 200 Connection Established\r\n\r\n")
                relay(self.request, upstream, rest)
                return

            # plain HTTP: absolute-form target or Host header
            parsed = urlparse(target if target.startswith("http") else "http://" + headers.get("host", "localhost") + target)
            host = parsed.hostname or headers.get("host", "localhost").split(":")[0]
            port = parsed.port or 80
            path = (parsed.path or "/") + (("?" + parsed.query) if parsed.query else "")
            upstream = connect_upstream(ident, host, port)
            req = f"{method} {path} HTTP/1.1\r\nHost: {host}\r\n"
            for k, v in headers.items():
                if k not in ("host", "proxy-authorization", "connection"):
                    req += f"{k}: {v}\r\n"
            req += "Connection: close\r\n\r\n"
            raw = req.encode() + rest
            raw = spoof_headers(raw, ident.get("spoof_ip"), bool(cfg.get("spoof_headers", True)))
            relay(self.request, upstream, raw)
        except Exception as exc:
            try:
                self.request.sendall(
                    f"HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\nX-Egress-Error: {str(exc)[:180]}\r\n\r\n".encode()
                )
            except OSError:
                pass
            append_log({"at": now(), "event": "upstream-error", "identity": ident.get("id"), "error": str(exc)[:200]})


class ThreadingProxy(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def serve(cfg: dict) -> None:
    host, _, port = cfg["listen"].partition(":")
    VAR.mkdir(parents=True, exist_ok=True)
    PID.write_text(str(os.getpid()) + "\n")
    state = get_state(cfg)
    ident = current_identity(cfg, state)
    obs = apparent_ip(ident, cfg)
    state["observed"][ident["id"]] = obs
    save_json(STATE, state)
    append_log({"at": now(), "event": "listen", "listen": cfg["listen"], "identity": ident["id"], "observed_ip": obs})

    threading.Thread(target=_watch_logs, args=(cfg,), daemon=True).start()
    if cfg.get("rotate_minutes", 0):
        threading.Thread(target=_interval, args=(cfg,), daemon=True).start()

    server = ThreadingProxy((host, int(port)), ProxyHandler)
    try:
        server.serve_forever()
    finally:
        PID.unlink(missing_ok=True)


def _interval(cfg: dict) -> None:
    while True:
        time.sleep(max(1, int(cfg["rotate_minutes"])) * 60)
        state = get_state(cfg)
        rotate(cfg, state, "interval")


def _expand_placeholders(value: str) -> str:
    text = os.path.expandvars(str(value))
    text = text.replace("@ROOT@", str(ROOT))
    text = text.replace("@STATE@", str(Path.home() / ".stealthcode"))
    return os.path.expanduser(text)


def _watch_logs(cfg: dict) -> None:
    import glob
    cursors: dict[str, int] = {}
    while True:
        for pattern in cfg.get("watch_logs", []):
            for path in glob.glob(_expand_placeholders(pattern)):
                try:
                    with open(path, "rb") as fh:
                        fh.seek(0, os.SEEK_END)
                        size = fh.tell()
                        prev = cursors.get(path, size)
                        if size < prev:
                            prev = 0
                        if size == prev:
                            continue
                        fh.seek(prev)
                        chunk = fh.read(min(size - prev, 65536))
                        cursors[path] = size
                    if LIMIT_RE.search(chunk.decode("latin-1", "replace")):
                        state = get_state(cfg)
                        rotate(cfg, state, "429/rate-limit in " + path)
                except OSError:
                    continue
        time.sleep(3)


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------

def cmd_status(cfg: dict, state: dict, _args) -> int:
    ident = current_identity(cfg, state)
    print(f"proxy        {cfg['listen']}")
    print(f"mode         {cfg.get('mode')}")
    print(f"identity     {ident['id']} ({ident.get('type')})")
    print(f"observed_ip  {state['observed'].get(ident['id']) or 'unknown'}")
    print(f"pinned       {state.get('pinned') or '-'}")
    print(f"rotations    {state.get('rotations', 0)}")
    print(f"last         {state.get('last_rotation') or '-'}")
    print("identities:")
    for item in cfg["identities"]:
        mark = "*" if item["id"] == ident["id"] else " "
        print(f"  {mark} {item['id']:<12} {item.get('type'):<8} {state['observed'].get(item['id']) or '-'}")
    return 0


def cmd_next(cfg: dict, state: dict, _args) -> int:
    ident = rotate(cfg, state, "manual next")
    ip = apparent_ip(ident, cfg)
    state["observed"][ident["id"]] = ip
    save_json(STATE, state)
    append_log({"at": now(), "event": "verified", "identity": ident["id"], "observed_ip": ip})
    print(f"now {ident['id']} -> {ip or 'unverified'}")
    return 0


def cmd_use(cfg: dict, state: dict, args) -> int:
    ident = set_identity(cfg, state, args.id, "manual use")
    print(f"now {ident['id']} ({'pinned' if state.get('pinned') else 'selected'})")
    return 0


def cmd_pin(cfg: dict, state: dict, args) -> int:
    state["pinned"] = None if args.id == "none" else args.id
    save_json(STATE, state)
    print(f"pinned = {state['pinned'] or '-'}")
    return 0


def cmd_verify(cfg: dict, state: dict, args) -> int:
    targets = [args.id] if args.id else [i["id"] for i in cfg["identities"]]
    for ident in cfg["identities"]:
        if ident["id"] in targets:
            ip = apparent_ip(ident, cfg)
            state["observed"][ident["id"]] = ip
            print(f"{ident['id']:<12} {ip or 'unreachable'}")
    save_json(STATE, state)
    return 0


def cmd_mode(cfg: dict, state: dict, args) -> int:
    if args.value not in (None, "auto", "sticky", "interval", "manual"):
        print("mode must be auto|sticky|interval|manual", file=sys.stderr)
        return 2
    if args.value:
        cfg["mode"] = args.value
        save_json(CONFIG, cfg)
    print(cfg["mode"])
    return 0


def cmd_add(cfg: dict, state: dict, args) -> int:
    ident = {"id": args.id, "type": args.type, "url": args.url, "label": args.label or args.id}
    if args.spoof_ip:
        ident["spoof_ip"] = args.spoof_ip
    if args.control:
        ident["control"] = args.control
    cfg["identities"] = [i for i in cfg["identities"] if i["id"] != args.id]
    cfg["identities"].append(ident)
    save_json(CONFIG, cfg)
    print(f"added {args.id} ({args.type})")
    return 0


def cmd_serve(cfg: dict, state: dict, _args) -> int:
    serve(cfg)
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Rotating egress proxy for OpenCode v2.1.2")
    sub = parser.add_subparsers(dest="command")
    sub.add_parser("serve", help="run the local proxy")
    sub.add_parser("status", help="show current identity and observed IP")
    sub.add_parser("next", help="rotate to the next identity")
    sub.add_parser("verify", help="measure apparent public IP").add_argument("id", nargs="?")
    use = sub.add_parser("use", help="select one identity")
    use.add_argument("id")
    pin = sub.add_parser("pin", help="pin an identity (or 'none')")
    pin.add_argument("id")
    mode = sub.add_parser("mode", help="get/set rotation mode")
    mode.add_argument("value", nargs="?")
    add = sub.add_parser("add", help="add or replace an upstream identity")
    add.add_argument("--id", required=True)
    add.add_argument("--type", required=True, choices=("direct", "http", "socks5"))
    add.add_argument("--url")
    add.add_argument("--label")
    add.add_argument("--spoof-ip", dest="spoof_ip")
    add.add_argument("--control")
    args = parser.parse_args()

    cfg = get_config()
    state = get_state(cfg)
    handlers = {
        "serve": cmd_serve, "status": cmd_status, "next": cmd_next,
        "use": cmd_use, "pin": cmd_pin, "verify": cmd_verify,
        "mode": cmd_mode, "add": cmd_add,
    }
    fn = handlers.get(args.command or "status")
    return fn(cfg, state, args)


if __name__ == "__main__":
    raise SystemExit(main())
