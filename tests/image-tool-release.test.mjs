import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import test from 'node:test'

const publicRoot = new URL('../docs/public/', import.meta.url)
const entryRoot = new URL('install/myautoapi-imagines-tool/', publicRoot)
const releasesRoot = new URL('releases/', entryRoot)
const version = '0.15.1'
const releaseRoot = new URL(`v${version}/`, releasesRoot)
const currentRoot = new URL('current/', entryRoot)
const previousReleases = [
  'v0.15.0', 'v0.13.1', 'v0.13.0',
  'v0.8.1', 'v0.8.2', 'v0.9.1', 'v0.9.11', 'v0.9.2', 'v0.9.2-upstream-c28a911', 'v0.9.7-upstream-af1c363',
]
const suffixes = ['windows-amd64.exe', 'darwin-arm64', 'darwin-amd64', 'linux-amd64']
const artifactNames = suffixes.map(suffix => `myautoapi-imagines-tool-v${version}-${suffix}`)
const currentArtifactNames = suffixes.map(suffix => `myautoapi-imagines-tool-${suffix}`)
const shellUrl = new URL('install/myautoapi-imagines-tool/install.sh', publicRoot)
const powershellUrl = new URL('install/myautoapi-imagines-tool/install.ps1', publicRoot)
const checksumUrl = new URL('SHA256SUMS', releaseRoot)
const currentChecksumUrl = new URL('SHA256SUMS', currentRoot)
const headersUrl = new URL('_headers', publicRoot)

function parseChecksums(text) {
  const lines = text.trim().split(/\r?\n/)
  const checksums = new Map(
    lines.map((line) => {
      const match = line.match(/^([0-9a-f]{64})\s{2}(.+)$/)
      assert.ok(match, `invalid checksum line: ${line}`)
      return [match[2], match[1]]
    }),
  )
  assert.equal(checksums.size, lines.length, 'duplicate checksum file names')
  return checksums
}

test('keeps previous immutable releases and their checksums available', async () => {
  for (const release of previousReleases) {
    const root = new URL(release + '/', releasesRoot)
    const tag = release.split('-')[0]
    const names = suffixes.map(suffix => `myautoapi-imagines-tool-${tag}-${suffix}`)
    const sums = parseChecksums(await readFile(new URL('SHA256SUMS', root), 'utf8'))
    assert.deepEqual([...sums.keys()].sort(), names.sort(), release)
    for (const name of names) {
      const bytes = await readFile(new URL(name, root))
      assert.equal(createHash('sha256').update(bytes).digest('hex'), sums.get(name), release + '/' + name)
    }
  }
})

test(`publishes matching V${version} native artifacts, scripts and checksums`, async () => {
  assert.deepEqual((await readdir(releaseRoot)).sort(), ['SHA256SUMS', ...artifactNames].sort())
  assert.deepEqual((await readdir(currentRoot)).sort(), ['SHA256SUMS', ...currentArtifactNames].sort())
  assert.deepEqual((await readdir(entryRoot)).sort(), ['current', 'install.ps1', 'install.sh', 'latest.json', 'releases'])
  assert.deepEqual(
    (await readdir(releasesRoot)).sort(),
    [...previousReleases, 'v' + version].sort(),
  )
  const [shell, powershell, checksum, currentChecksum, ...files] = await Promise.all([
    readFile(shellUrl, 'utf8'),
    readFile(powershellUrl, 'utf8'),
    readFile(checksumUrl, 'utf8'),
    readFile(currentChecksumUrl, 'utf8'),
    ...artifactNames.map((name) => readFile(new URL(name, releaseRoot))),
    ...currentArtifactNames.map((name) => readFile(new URL(name, currentRoot))),
  ])
  const artifacts = files.slice(0, artifactNames.length)
  const currentArtifacts = files.slice(artifactNames.length)
  const checksums = parseChecksums(checksum)
  const currentChecksums = parseChecksums(currentChecksum)
  assert.equal(checksums.size, artifactNames.length)
  assert.equal(currentChecksums.size, currentArtifactNames.length)

  for (const [index, name] of artifactNames.entries()) {
    const digest = createHash('sha256').update(artifacts[index]).digest('hex')
    assert.equal(checksums.get(name), digest)
    const installScript = name.includes('windows') ? powershell : shell
    const currentName = currentArtifactNames[index]
    assert.equal(currentChecksums.get(currentName), digest, currentName)
    assert.equal(createHash('sha256').update(currentArtifacts[index]).digest('hex'), digest, currentName)
    assert.ok(installScript.includes(name), 'installer must name ' + name)
    assert.ok(installScript.includes(digest), 'installer must pin the checksum of ' + name)
  }
  for (const script of [shell, powershell]) {
    assert.ok(script.includes(`https://docs.myautoapi.com/install/myautoapi-imagines-tool/releases/v${version}`))
    assert.ok(script.includes(`"V${version}"`))
    assert.doesNotMatch(script, /python|Expand-Archive|v0\.2-r1\.zip/i)
  }
  for (const script of [powershell]) {
    assert.match(script, /if\s*\(\$Architecture.*?-ne\s*"AMD64"\).*?throw\s*\(/s)
    assert.match(script, /catch\s*\{\s*throw\s*\(/s)
    assert.doesNotMatch(script, /^\s*exit\b/im)
    assert.match(script, /Download-WithPercent/)
    assert.match(script, /Write-Progress/)
    assert.match(script, /-PercentComplete\s+\$Percent/)
    assert.doesNotMatch(script, /Invoke-WebRequest/)
  }
  const combined = [shell, powershell].join('\n')
  assert.match(combined, /darwin-amd64/)
  assert.match(combined, /linux-amd64/)
  assert.match(shell, /Darwin\/x86_64/)
  assert.match(shell, /sysctl\.proc_translated/)
  assert.match(shell, /expected_binary_format/)
  assert.doesNotMatch(combined, /windows-arm64|linux-arm64/)
})

test('publishes explicit content types and cache policy', async () => {
  const headers = await readFile(headersUrl, 'utf8')

  for (const name of ['install.ps1', 'install.sh']) {
    assert.match(
      headers,
      new RegExp(`/install/myautoapi-imagines-tool/${name.replace('.', '\\.')}` +
        '\\s+Content-Type:\\s*text/plain;\\s*charset=utf-8', 'i'),
    )
  }
  for (const release of [...previousReleases, 'v' + version]) {
    const prefix = '/install/myautoapi-imagines-tool/releases/' + release.replaceAll('.', '\\.') + '/'
    const immutable = /\s+Cache-Control:\s*public,\s*max-age=31536000,\s*immutable/.source
    assert.match(headers, new RegExp(prefix + /myautoapi-imagines-tool-\*\s+Content-Type:\s*application\/octet-stream/.source + immutable, 'i'))
    assert.match(headers, new RegExp(prefix + /SHA256SUMS\s+Content-Type:\s*text\/plain;\s*charset=utf-8/.source + immutable, 'i'))
  }
  assert.match(
    headers,
    /\/install\/myautoapi-imagines-tool\/current\/myautoapi-imagines-tool-\*\s+Content-Type:\s*application\/octet-stream\s+Cache-Control:\s*public,\s*max-age=0,\s*must-revalidate/i,
  )
  assert.match(
    headers,
    /\/install\/myautoapi-imagines-tool\/current\/SHA256SUMS\s+Content-Type:\s*text\/plain;\s*charset=utf-8\s+Cache-Control:\s*public,\s*max-age=0,\s*must-revalidate/i,
  )
})
