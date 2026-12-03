from pathlib import Path
import base64, hashlib, io, json, re, tarfile

root = Path(__file__).resolve().parents[2]
site = root / 'apps/marketing'
files = {f'site/{p.relative_to(site).as_posix()}': p.read_bytes() for p in site.rglob('*') if p.is_file()}
html = files['site/index.html'].decode()
structured = re.search(r'<script type="application/ld\+json">(.*?)</script>', html).group(1)
digest = base64.b64encode(hashlib.sha256(structured.encode()).digest()).decode()
files['nginx.conf'] = (root/'deploy/marketing/nginx.conf').read_text().replace('JSON_LD_HASH',digest).encode()
files['compose.yaml'] = (root/'deploy/marketing/compose.yaml').read_bytes()
manifest = [{'path':name,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()} for name,data in sorted(files.items())]
manifest_bytes=json.dumps(manifest,sort_keys=True).encode()
release=hashlib.sha256(manifest_bytes).hexdigest()[:16]
destination=root/'deploy/run/marketing-releases'
destination.mkdir(exist_ok=True)
archive=destination/f'marketing-{release}.tar.gz'
with tarfile.open(archive,'w:gz') as tar:
    for name,data in {**files,'manifest.json':manifest_bytes}.items():
        info=tarfile.TarInfo(name);info.size=len(data);info.mode=0o644;info.mtime=0
        tar.addfile(info,io.BytesIO(data))
result={'release':release,'archive':str(archive),'sha256':hashlib.sha256(archive.read_bytes()).hexdigest(),'files':len(files),'bytes':archive.stat().st_size}
(destination/'current.json').write_text(json.dumps(result,indent=2))
print(json.dumps(result))
