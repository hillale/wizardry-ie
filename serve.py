#!/usr/bin/env python3
"""Serve the Wizardry tribute on loopback + the tailnet.

Binds loopback always, and the node's Tailscale IPv4 address as soon as it is
available. Running under launchd the Tailscale daemon may not be ready at load
time, so the tailnet listener is retried in the background rather than resolved
once at startup. Never binds 0.0.0.0, so the LAN stays closed.
"""
import http.server
import json
import os
import socketserver
import subprocess
import sys
import threading
import time

PORT = int(os.environ.get("WIZARDRY_PORT", "8099"))
ROOT = os.path.dirname(os.path.abspath(__file__))
TAILSCALE_BINS = [
    "/Applications/Tailscale.app/Contents/MacOS/Tailscale",
    "/usr/local/bin/tailscale",
    "tailscale",
]


def log(msg):
    print(msg, flush=True)


def tailnet_ip():
    """Return this node's Tailscale IPv4 address, or None if unavailable."""
    for cmd in TAILSCALE_BINS:
        try:
            out = subprocess.run([cmd, "status", "--json"],
                                 capture_output=True, text=True, timeout=15)
            if out.returncode != 0 or not out.stdout.strip():
                continue
            data = json.loads(out.stdout)
            self_node = data.get("Self") or {}
            # Prefer the top-level list, fall back to Self.
            for ip in list(data.get("TailscaleIPs") or []) + list(self_node.get("TailscaleIPs") or []):
                if ":" not in ip:  # IPv4 only
                    return ip
        except (FileNotFoundError, subprocess.TimeoutExpired, ValueError, KeyError, OSError):
            continue
    return None


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def serve(host, label):
    with Server((host, PORT), Handler) as httpd:
        log(f"{label}: http://{host}:{PORT}/index.html")
        httpd.serve_forever()


def wait_for_tailnet():
    """Poll until the tailnet IP resolves, then bind it. Retries forever:
    Tailscale can go down and come back, and the port must follow it."""
    bound = None
    while True:
        ip = tailnet_ip()
        if ip and ip != bound:
            try:
                serve(ip, "TAILNET")   # blocks for the life of the process
                bound = ip
            except OSError as e:
                log(f"tailnet bind on {ip} failed: {e}")
                time.sleep(10)
        time.sleep(10)


def main():
    log(f"root={ROOT} port={PORT}")
    threading.Thread(target=wait_for_tailnet, daemon=True).start()
    serve("127.0.0.1", "LOOPBACK")


if __name__ == "__main__":
    main()
