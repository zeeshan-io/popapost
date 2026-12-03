"""Activate only the isolated static website; verify other app identities."""
from pathlib import Path
import hashlib, json, os, re, socket, subprocess, sys, tarfile, time, urllib.request

release, expected = sys.argv[1:3]
assert re.fullmatch(r'[a-f0-9]{16}',release)
archive=Path('/root/popapost-marketing.tar.gz')
assert hashlib.sha256(archive.read_bytes()).hexdigest()==expected
root=Path('/opt/popapost-marketing')
shared=root/'shared';shared.mkdir(parents=True,exist_ok=True)
protected=['popapost-web-1','popapost-worker-1','popapost-waha-1','covenant-pilot-covenant-1']
def identity(name):
    return subprocess.check_output(['docker','inspect','--format','{{.Id}}:{{.State.StartedAt}}',name],text=True).strip()
before={name:identity(name) for name in protected}
(shared/f'protected-before-{release}.json').write_text(json.dumps(before))
existing=subprocess.run(['docker','inspect','popapost-marketing'],capture_output=True).returncode==0
if existing:
    owned=subprocess.check_output(['docker','inspect','--format','{{index .Config.Labels "com.docker.compose.project"}}','popapost-marketing'],text=True).strip()
    assert owned=='popapost-marketing','Unexpected service on marketing name'
else:
    probe=socket.socket();occupied=probe.connect_ex(('127.0.0.1',3047))==0;probe.close()
    assert not occupied,'Marketing origin port already in use'
target=root/'releases'/release;target.mkdir(parents=True,exist_ok=True)
with tarfile.open(archive) as tar:
    members=tar.getmembers()
    assert all(m.isfile() and not Path(m.name).is_absolute() and '..' not in Path(m.name).parts for m in members)
    manifest=json.load(tar.extractfile('manifest.json'))
    assert hashlib.sha256(json.dumps(manifest,sort_keys=True).encode()).hexdigest()[:16]==release
    assert set(m.name for m in members)=={e['path'] for e in manifest}|{'manifest.json'}
    for entry in manifest:
        data=tar.extractfile(entry['path']).read();assert hashlib.sha256(data).hexdigest()==entry['sha256']
        output=target/entry['path'];output.parent.mkdir(parents=True,exist_ok=True);output.write_bytes(data);output.chmod(0o644)
subprocess.run(['docker','pull','nginx:stable-alpine'],check=True)
image=subprocess.check_output(['docker','image','inspect','nginx:stable-alpine','--format','{{index .RepoDigests 0}}'],text=True).strip()
assert image.startswith('nginx@sha256:')
env=shared/'compose.env'
old_env=env.read_bytes() if env.exists() else None
old_target=(root/'current').resolve() if (root/'current').exists() else None
env.write_text(f'MARKETING_IMAGE={image}\nMARKETING_ROOT={target}/site\nMARKETING_CONFIG={target}/nginx.conf\n')
compose=['docker','compose','--env-file',str(env),'-f',str(target/'compose.yaml')]
def point(path):
    link=root/'next';link.unlink(missing_ok=True);link.symlink_to(path);os.replace(link,root/'current')
try:
    subprocess.run(compose+['config','--quiet'],check=True)
    subprocess.run(compose+['up','-d','--no-deps','marketing'],check=True)
    healthy=False
    for _ in range(20):
        try:
            req=urllib.request.Request('http://127.0.0.1:3047/',headers={'Host':'popapost.com'})
            with urllib.request.urlopen(req,timeout=2) as response:
                healthy=response.status==200 and b'Social Media Scheduling for Non-Profits' in response.read()
            if healthy:break
        except Exception:pass
        time.sleep(1)
    assert healthy,'New static origin failed health check'
    point(target)
except Exception:
    if old_env is not None and old_target:
        env.write_bytes(old_env)
        subprocess.run(['docker','compose','--env-file',str(env),'-f',str(old_target/'compose.yaml'),'up','-d','--no-deps','marketing'],check=True)
        point(old_target)
    else:
        subprocess.run(compose+['stop','marketing'],check=False)
    raise
assert before=={name:identity(name) for name in protected},'A protected app changed during deployment'
receipt={'release':release,'image':image,'origin':'http://127.0.0.1:3047','protected_services_unchanged':True}
(shared/'current.json').write_text(json.dumps(receipt,indent=2))
print(json.dumps(receipt))
