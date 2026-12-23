"""Stage the pinned CLI and its update manifest. Does not publish or run the CLI."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

VERSION = '0.13.1'
MAC_ZIP_SHA = '5c59df37c7d1866e03171da7d35bafd53ece26429ed1149686d32c1cbdd2202e'
PUBLIC = Path(__file__).resolve().parents[2] / 'docs/public/install/myautoapi-imagines-tool'
PLATFORMS = ('windows/amd64', 'darwin/arm64', 'darwin/amd64', 'linux/amd64')


def digest(data):
    return hashlib.sha256(data).hexdigest()


def build(source, archive, temp):
    # Use the build tools from the same verified source archive as the app.
    sys.path.insert(0, str(source / 'packaging'))
    import ci
    import verify
    goenv = dict(os.environ, GOENV='off', GOTOOLCHAIN='local', GOWORK='off',
                 CGO_ENABLED='0', GOAMD64='v1', GOARM64='v8.0', GOPROXY='off')
    if subprocess.check_output(['go', 'env', 'GOVERSION'], env=goenv).strip() != b'go1.25.0':
        raise ValueError('Expected Go 1.25.0')
    if (source / 'image-source/VERSION').read_text().strip() != VERSION:
        raise ValueError('Image source version mismatch')
    (temp / 'VERSION').write_text(VERSION + '\n')
    ci.stage_image(archive, MAC_ZIP_SHA, temp)
    mac = verify.universal_slices((temp / 'program').read_bytes())
    binaries = {'darwin/amd64': mac['x86_64'], 'darwin/arm64': mac['arm64']}
    for system in ('windows', 'linux'):
        target = temp / ('program-' + system)
        subprocess.run(['go', 'build', '-mod=readonly', '-trimpath', '-buildvcs=false',
                        '-ldflags', '-s -w', '-o', target, '.'], check=True,
                       cwd=source / 'image-source', env=dict(goenv, GOOS=system, GOARCH='amd64'))
        binaries[system + '/amd64'] = target.read_bytes()
    return binaries


def stage(binaries, destination):
    manifest = {'version': VERSION, 'release': 'V' + VERSION, 'files': {}}
    versioned = Path('releases') / ('v' + VERSION)
    current = Path('current')
    sums = {versioned: [], current: []}
    staged = {}
    for platform in PLATFORMS:
        data = binaries[platform]
        if (b'api.myautoapi.com/v1/images/generations' not in data or
                b'/v1/images/tasks/' not in data or b'usegoodai' in data.lower()):
            raise ValueError('Unexpected endpoints for ' + platform)
        for rule in ('普通静态图默认使用 `gpt-image-2.6-sunburst` 和 2K 尺寸',
                     '普通静态图未指定模型时默认使用 `gpt-image-2.6-sunburst`'):
            if rule.encode() not in data:
                raise ValueError('Missing Sunburst default for ' + platform)
        suffix = platform.replace('/', '-') + ('.exe' if platform.startswith('windows') else '')
        sha = digest(data)
        release = versioned / f'myautoapi-imagines-tool-v{VERSION}-{suffix}'
        alias = current / ('myautoapi-imagines-tool-' + suffix)
        manifest['files'][platform] = dict(path=release.as_posix(), sha256=sha, size=len(data))
        for path in (release, alias):
            sums[path.parent].append(f'{sha}  {path.name}\n')
            staged[path] = data
    for folder, lines in sums.items():
        staged[folder / 'SHA256SUMS'] = ''.join(lines).encode('ascii')
    staged[Path('latest.json')] = (json.dumps(manifest, indent=2) + '\n').encode('ascii')
    for path, data in staged.items():
        output = destination / path
        if path.parent == versioned and output.exists() and output.read_bytes() != data:
            raise ValueError(f'Refusing to change a versioned file: {path}')
    for path, data in staged.items():
        output = destination / path
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_bytes(data)
        output.chmod(0o755 if path.name.startswith('myautoapi-') and path.suffix != '.exe' else 0o644)
    print(json.dumps(manifest, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mac_source', type=Path, help='Local checkout of the verified Mac assistant')
    parser.add_argument('mac_zip', type=Path, help='Signed app ZIP with its matching JSON')
    parser.add_argument('--dest', type=Path, default=PUBLIC)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as work:
        stage(build(args.mac_source.resolve(), args.mac_zip.resolve(), Path(work)), args.dest)
