"""Build immutable helpers and pin their hashes in the two bootstrap scripts."""
from pathlib import Path
import hashlib
import os
import re
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT.parent / "docs/public/install/myautoapi-codex-installer"
VERSION = "v2"
TARGETS = ["darwin-arm64", "darwin-amd64", "linux-arm64", "linux-amd64", "windows-amd64"]


def build():
    env = dict(os.environ, GOENV="off", GOWORK="off", GOTOOLCHAIN="local",
               CGO_ENABLED="0", GOAMD64="v1", GOARM64="v8.0")
    if subprocess.check_output(["go", "env", "GOVERSION"], env=env, text=True).strip() != "go1.25.0":
        raise SystemExit("Use Go 1.25.0 to reproduce the release")
    scripts = {ext: (ROOT / "install" / ("install." + ext)).read_text() for ext in ["sh", "ps1"]}
    restore = {ext: (ROOT / "install" / ("restore." + ext)).read_text() for ext in scripts}
    folder = PUBLIC / "catalog" / VERSION
    with tempfile.TemporaryDirectory() as tmp:
        for target in TARGETS:
            system, arch = target.split("-")
            ps = system == "windows"
            name = "catalog-" + target + (".exe" if ps else "")
            exe = Path(tmp) / name
            subprocess.run(["go", "build", "-trimpath", "-buildvcs=false", "-ldflags=-s -w" + (" -H=windowsgui" if ps else ""),
                            "-o", str(exe), "./catalog"], cwd=ROOT, check=True,
                           env=dict(env, GOOS=system, GOARCH=arch))
            digest = hashlib.sha256(exe.read_bytes()).hexdigest()
            print(name, digest, flush=True)
            ext = "ps1" if ps else "sh"
            start = r'\$CatalogSha256 = "' if ps else fr'artifact={name}; expected="'
            if system in ("windows", "darwin"):
                old = re.search(start + r'([a-f0-9]{64})"', scripts[ext])[1]
                if restore[ext].count(old) != 1:
                    raise SystemExit(f"Missing restore pin for {name}")
                restore[ext] = restore[ext].replace(old, digest)
            scripts[ext], n = re.subn('(' + start + r')[^"]+"', lambda m: m[1] + digest + '"', scripts[ext])
            if n != 1:
                raise SystemExit(f"Missing SHA pin for {name}")
        folder.mkdir(parents=True, exist_ok=True)
        for file in Path(tmp).iterdir():
            (folder / file.name).write_bytes(file.read_bytes())
        for ext, script in scripts.items():
            script, n = re.subn(r'(/myautoapi-codex-installer/catalog/)v[0-9]+',
                                lambda m: m[1] + VERSION, script)
            if n != 1:
                raise SystemExit(f"Missing versioned URL for {ext}")
            data = (script.replace("\n", "\r\n") if ext == "ps1" else script).encode()
            cleanup = restore[ext].replace("\n", "\r\n") if ext == "ps1" else restore[ext]
            for dest in (ROOT / "install", PUBLIC):
                (dest / ("install." + ext)).write_bytes(data)
                (dest / ("restore." + ext)).write_bytes(cleanup.encode())


if __name__ == "__main__":
    build()
