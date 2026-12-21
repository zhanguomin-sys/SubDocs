"""Build immutable helpers and pin their hashes in the two bootstrap scripts."""
from pathlib import Path
import hashlib
import os
import re
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT.parent / "docs/public/install/myautoapi-codex-installer"
VERSION = "v1"
TARGETS = ["darwin-arm64", "darwin-amd64", "linux-arm64", "linux-amd64", "windows-amd64"]


def build():
    env = dict(os.environ, GOENV="off", GOWORK="off", GOTOOLCHAIN="local",
               CGO_ENABLED="0", GOAMD64="v1", GOARM64="v8.0")
    if subprocess.check_output(["go", "env", "GOVERSION"], env=env, text=True).strip() != "go1.25.0":
        raise SystemExit("Use Go 1.25.0 to reproduce the release")
    scripts = {ext: (ROOT / "install" / ("install." + ext)).read_text() for ext in ["sh", "ps1"]}
    folder = PUBLIC / "catalog" / VERSION
    with tempfile.TemporaryDirectory() as tmp:
        for target in TARGETS:
            system, arch = target.split("-")
            ps = system == "windows"
            name = "catalog-" + target + (".exe" if ps else "")
            exe = Path(tmp) / name
            subprocess.run(["go", "build", "-trimpath", "-buildvcs=false", "-ldflags=-s -w",
                            "-o", str(exe), "./catalog"], cwd=ROOT, check=True,
                           env=dict(env, GOOS=system, GOARCH=arch))
            digest = hashlib.sha256(exe.read_bytes()).hexdigest()
            print(name, digest, flush=True)
            ext = "ps1" if ps else "sh"
            start = r'\$CatalogSha256 = "' if ps else fr'artifact={name}; expected="'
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
            for dest in (ROOT / "install", PUBLIC):
                (dest / ("install." + ext)).write_bytes(data)


if __name__ == "__main__":
    build()
