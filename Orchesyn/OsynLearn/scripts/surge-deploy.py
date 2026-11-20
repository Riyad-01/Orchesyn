#!/usr/bin/env python3
"""Surge deploy with pty-driven login (surge's password prompt needs a TTY).

Usage:
  python3 scripts/surge-deploy.py <domain> [email] [password]
Defaults: email/password from SURGE_LOGIN / SURGE_PASSWORD env vars.
Builds the static bundle first unless out/ is fresh (pass --no-build to skip).

Known accounts (state as of 2026-10):
  riyad2ahmed@gmail.com — owns osynlearn-live / orchesyn / osynlearn-riyad-x7k2
                          (UNVERIFIED email -> domains serve 403 until verified)
  <user's second account> — owns osynlearn-bd.surge.sh (verified, the live site)
"""
import os, pty, select, subprocess, sys, time

args = [a for a in sys.argv[1:] if not a.startswith('--')]
domain = args[0] if args else 'osynlearn-live.surge.sh'
email = args[1] if len(args) > 1 else os.environ.get('SURGE_LOGIN', 'riyad2ahmed@gmail.com')
password = args[2] if len(args) > 2 else os.environ.get('SURGE_PASSWORD', '')

os.chdir(os.path.join(os.path.dirname(__file__), '..'))

if '--no-build' not in sys.argv:
    print('static build…')
    os.rename('src/app/api', '/tmp/api-tmp')
    try:
        env = dict(os.environ, BUILD_TARGET='static')
        r = subprocess.run(['./node_modules/.bin/next', 'build'], env=env,
                           capture_output=True, text=True)
        if r.returncode != 0:
            print(r.stdout[-800:], r.stderr[-400:]); sys.exit(1)
    finally:
        os.rename('/tmp/api-tmp', 'src/app/api')
    subprocess.run(['cp', 'out/index.html', 'out/200.html'])
    print('build OK')

def run_surge(cmd_args, answers, timeout=240):
    pid, fd = pty.fork()
    if pid == 0:
        os.execvp('npx', ['npx', '-y', 'surge'] + cmd_args)
    buf, idx = b'', 0
    end = time.time() + timeout
    while time.time() < end:
        r, _, _ = select.select([fd], [], [], 2)
        if r:
            try:
                c = os.read(fd, 4096)
            except OSError:
                break
            if not c:
                break
            buf += c
            tail = buf.decode(errors='ignore').rstrip()[-40:]
            if idx < len(answers) and answers[idx][0] in tail:
                os.write(fd, answers[idx][1].encode() + b'\n')
                idx += 1
        if b'Success' in buf or b'Aborted' in buf:
            time.sleep(1.5)
            break
    try:
        os.close(fd)
    except OSError:
        pass
    return buf.decode(errors='ignore')

out = run_surge(['login'], [('email:', email), ('password:', password)])
ok = 'Success' in out
print('login:', 'OK' if ok else 'FAILED')
if not ok:
    sys.exit(1)

out = run_surge(['./out', domain], [])
for line in out.splitlines():
    if any(k in line for k in ('Success', 'Aborted', 'size:')):
        print(line.strip())
sys.exit(0 if 'Success' in out else 1)
