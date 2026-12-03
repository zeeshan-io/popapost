"""Package the current app source without local operator data or credentials."""

import hashlib
import io
import json
from pathlib import Path
import re
import tarfile


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "deploy/run/releases"
SKIP_DIRS = {
    ".git", ".agents", ".next", ".next-dev", ".turbo", "node_modules",
    "dist", "coverage", "test-results", "playwright-report", ".sessions",
    "sessions", "waha-state", "backups", "sidebar-studies",
}
SKIP_SUFFIXES = {".log", ".tsbuildinfo", ".pem", ".key", ".token"}
ROOT_FILES = {
    ".dockerignore", ".gitignore", "package.json", "pnpm-lock.yaml",
    "pnpm-workspace.yaml", "turbo.json",
}
DEPLOY_FILES = {"compose.yaml", "compose.tunnel.yaml", "Caddyfile"}
SECRET_PATTERN = re.compile(rb"sb_secret_[A-Za-z0-9_-]{24,}")


def collect(directory: Path):
    for child in sorted(directory.iterdir()):
        if child.is_symlink():
            raise RuntimeError(f"Unexpected source symlink: {child.relative_to(ROOT)}")
        if child.is_dir():
            if child.name not in SKIP_DIRS:
                yield from collect(child)
        elif (
            child.suffix not in SKIP_SUFFIXES
            and not child.name.startswith(".env")
            and child.name != "Thumbs.db"
        ):
            yield child


paths = [ROOT / name for name in ROOT_FILES]
paths += list(collect(ROOT / "apps/web"))
paths += list(collect(ROOT / "packages"))
paths += [ROOT / "deploy" / name for name in DEPLOY_FILES]
paths += sorted((ROOT / "deploy/env").glob("*.example"))
paths = sorted(set(paths), key=lambda path: path.relative_to(ROOT).as_posix())

OUTPUT.mkdir(parents=True, exist_ok=True)
temporary = OUTPUT / "source-pending.tar.gz"
entries = []
try:
    with tarfile.open(temporary, "w:gz") as archive:
        for path in paths:
            if not path.resolve().is_relative_to(ROOT):
                raise RuntimeError("Source path escaped repository")
            relative = path.relative_to(ROOT).as_posix()
            data = path.read_bytes()
            if SECRET_PATTERN.search(data):
                raise RuntimeError(f"Potential privileged key in source: {relative}")
            entry = {
                "path": relative,
                "bytes": len(data),
                "sha256": hashlib.sha256(data).hexdigest(),
            }
            entries.append(entry)
            info = tarfile.TarInfo(relative)
            info.size = len(data)
            info.mode = 0o644
            info.mtime = 0
            archive.addfile(info, io.BytesIO(data))
        manifest = json.dumps(entries, sort_keys=True, indent=2).encode("utf-8")
        info = tarfile.TarInfo("release-manifest.json")
        info.size = len(manifest)
        info.mode = 0o644
        info.mtime = 0
        archive.addfile(info, io.BytesIO(manifest))
    release_id = hashlib.sha256(manifest).hexdigest()[:16]
    artifact = OUTPUT / f"popapost-{release_id}.tar.gz"
    temporary.replace(artifact)
    digest = hashlib.sha256(artifact.read_bytes()).hexdigest()
    with tarfile.open(artifact, "r:gz") as archive:
        for member in archive.getmembers():
            name = Path(member.name)
            if name.is_absolute() or ".." in name.parts or not member.isfile():
                raise RuntimeError("Unsafe archive member")
            if member.name != "release-manifest.json":
                expected = next(entry for entry in entries if entry["path"] == member.name)
                data = archive.extractfile(member).read()
                if hashlib.sha256(data).hexdigest() != expected["sha256"]:
                    raise RuntimeError("Archive checksum mismatch")
    result = {
        "release": release_id,
        "artifact": str(artifact),
        "sha256": digest,
        "files": len(entries),
        "bytes": artifact.stat().st_size,
    }
    (OUTPUT / "current-release.json").write_text(
        json.dumps(result, indent=2), encoding="utf-8"
    )
    print(json.dumps(result))
finally:
    if temporary.exists():
        temporary.unlink()
