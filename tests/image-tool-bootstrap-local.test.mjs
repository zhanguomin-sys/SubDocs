// Offline integration test for the public entry points. Only the file transfer
// is substituted. Use the actual shells, installer binaries and manifests.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const windows = process.platform === 'win32'
const supported = process.arch === 'x64' && (windows || process.platform === 'linux')
const name = 'myautoapi-imagines-tool'
const suffix = windows ? '.exe' : ''
const platform = windows ? 'windows' : 'linux'
const root = fileURLToPath(new URL('../docs/public/install/myautoapi-imagines-tool/', import.meta.url))
const read = file => readFileSync(file, 'utf8')
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex')
const latest = JSON.parse(read(join(root, 'latest.json')))
const artifact = latest.files[platform + '/amd64']
const fixture = 'synthetic-fully-offline-fixture'
const marker = '# Local preferences (preserve on upgrade)'

function sandbox(t) {
  const home = mkdtempSync(join(tmpdir(), 'myautoapi-local-'))
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 3 }))
  const codex = join(home, 'codex')
  mkdirSync(codex)
  writeFileSync(join(codex, 'AGENTS.md'), marker + '\n')
  const env = {
    HOME: home, USERPROFILE: home, CODEX_HOME: codex,
    TEMP: home, TMP: home, TMPDIR: home, APPDATA: home, LOCALAPPDATA: home,
    PAYLOAD: join(home, 'payload'), DOWNLOAD: join(home, 'download'),
    URL_EXPECTED: 'https://docs.myautoapi.com/install/myautoapi-imagines-tool/' + artifact.path,
    LOCAL_INSTALLER: join(home, windows ? 'install.ps1' : 'install.sh'),
  }
  const source = read(join(root, windows ? 'install.ps1' : 'install.sh'))
  if (windows) {
    const system = process.env.SystemRoot
    const shell = join(system, 'System32/WindowsPowerShell/v1.0')
    Object.assign(env, {
      SystemRoot: system, WINDIR: system, PROCESSOR_ARCHITECTURE: process.env.PROCESSOR_ARCHITECTURE,
      PATH: [shell, join(system, 'System32'), system].join(';'),
      // Windows PowerShell needs PATHEXT to recognize the installer as a console program.
      PATHEXT: '.COM;.EXE;.BAT;.CMD', PSModulePath: join(shell, 'Modules'),
    })
    const local = source.replace(/^function Download-WithPercent\b[\s\S]*?^\}/m, `function Download-WithPercent {
      param($Uri, $Destination, $Activity)
      if ($Uri -cne $env:URL_EXPECTED) { throw 'Unexpected artifact URL' }
      [IO.File]::WriteAllText($env:DOWNLOAD, 'requested')
      [IO.File]::Copy($env:PAYLOAD, $Destination)
    }`)
    assert.notEqual(source, local, 'The local download stub was not installed')
    writeFileSync(env.LOCAL_INSTALLER, local)
  } else {
    env.PATH = home + ':/usr/bin:/bin'
    env.LANG = 'C.UTF-8'
    writeFileSync(env.LOCAL_INSTALLER, source)
    writeFileSync(join(home, 'curl'), `#!/bin/sh
set -eu
while [ "$#" -gt 0 ] && [ "$1" != "$URL_EXPECTED" ]; do shift; done
[ "$#" -eq 3 ] && [ "$2" = --output ] || exit 42
printf requested > "$DOWNLOAD"
cp "$PAYLOAD" "$3"
`, { mode: 0o700 })
  }
  return env
}

// Keep the input open until the process exits. The shell reads from /dev/tty
// even when the installer body is redirected. Never log the child transcript.
async function bootstrap(env, input, { corrupt = false, cached = false } = {}) {
  rmSync(env.DOWNLOAD, { force: true })
  if (corrupt) writeFileSync(env.PAYLOAD, 'incomplete download')
  else copyFileSync(join(root, artifact.path), env.PAYLOAD)
  const command = windows
    ? [join(env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
        '-NoLogo', '-NoProfile', '-Command',
        '[Console]::OutputEncoding = [Text.UTF8Encoding]::new(); & ([ScriptBlock]::Create([IO.File]::ReadAllText($env:LOCAL_INSTALLER)))']
    : ['script', '--quiet', '--return', '--echo', 'never', '--command', 'bash < "$LOCAL_INSTALLER"', '/dev/null']
  const child = spawn(command[0], command.slice(1), { cwd: env.HOME, env, timeout: 15000, windowsHide: true })
  const chunks = []
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => chunks.push(chunk))
  const done = new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('close', resolve)
  })
  if (input) child.stdin.write(input)
  const code = await done
  assert.notEqual(code, null, 'installer did not exit with stdin open')
  assert.equal(existsSync(env.DOWNLOAD), !cached, 'unexpected download behavior')
  const output = Buffer.concat(chunks).toString('utf8')
  const contains = text => output.includes(text)
  assert.ok(!contains(fixture), 'input was echoed')
  if (corrupt) {
    assert.notEqual(code, 0)
    assert.ok(contains('SHA-256'))
    assert.ok(!contains('正在检查安装位置'))
  } else {
    assert.equal(code, 0, 'installer failed')
    assert.ok(contains('完成：' + latest.release))
  }
  return contains
}

function verify(env) {
  const home = env.CODEX_HOME
  const tool = join(home, 'tools', name)
  const binary = join(tool, name + suffix)
  assert.equal(digest(binary), artifact.sha256)
  assert.equal(read(join(tool, 'RELEASE')).trim(), latest.release)
  const state = JSON.parse(read(join(tool, 'install-manifest.json')))
  assert.equal(state.version, latest.version)
  assert.equal(state.files['tool/' + name + suffix], artifact.sha256)
  const version = spawnSync(binary, ['version'], { env, cwd: env.HOME, timeout: 5000, windowsHide: true })
  assert.equal(version.status, 0)
  assert.equal(version.stdout.toString().trim(), latest.version)
  const instructions = read(join(home, 'AGENTS.md'))
  assert.ok(instructions.includes(marker))
  assert.equal(instructions.split('<!-- myautoapi-image-generation:start -->').length, 2)
  assert.ok(instructions.includes('$myautoapi-image-video'))
  assert.ok(instructions.includes('普通静态图默认使用 `gpt-image-2.6-sunburst` 和 2K 尺寸'))
  assert.ok(read(join(home, 'rules', name + '.rules')).includes(name + suffix))
  const skill = join(home, 'skills/myautoapi-image-video')
  assert.ok(existsSync(join(skill, 'SKILL.md')))
  const images = read(join(skill, 'references/images.md'))
  assert.ok(images.includes('/images/generations/async') && images.includes('resume'))
  assert.ok(images.includes('/images/edits/async'))
  assert.ok(images.includes('连续修图和服务器原件') && images.includes('--source-image'))
  assert.ok(images.includes('普通静态图未指定模型时默认使用 `gpt-image-2.6-sunburst`'))
  assert.ok(!images.includes('未指定模型的任务默认使用 `gpt-image-2.6-flare`'))
}

test('offline bootstrap installs from scratch, retries blank input and reuses the verified binary', { skip: !supported }, async t => {
  const env = sandbox(t)
  const first = await bootstrap(env, '\n' + fixture + '\n')
  assert.ok(first('Key 不能为空') && first('Key 已保存'))
  verify(env)
  const repeat = await bootstrap(env, '\n', { cached: true })
  assert.ok(repeat('沿用已保存'))
  verify(env)
})

test('offline bootstrap rejects a corrupt download and then migrates 0.9.11 with saved settings', { skip: !supported }, async t => {
  const env = sandbox(t)
  const oldName = name + '-v0.9.11-' + platform + '-amd64' + suffix
  const legacy = join(env.HOME, oldName)
  copyFileSync(join(root, 'releases/v0.9.11', oldName), legacy)
  assert.ok(read(join(root, 'releases/v0.9.11/SHA256SUMS')).split(/\r?\n/).includes(digest(legacy) + '  ' + oldName))
  const seed = spawnSync(legacy, ['install', '--key-stdin'], {
    cwd: env.HOME, env, input: fixture + '\n', timeout: 10000, windowsHide: true,
  })
  assert.equal(seed.status, 0, '0.9.11 fixture failed')
  const tool = join(env.CODEX_HOME, 'tools', name)
  const oldSkill = join(env.CODEX_HOME, 'skills/myautoapi-image-generation/SKILL.md')
  assert.ok(existsSync(oldSkill))
  const previous = [join(tool, name + suffix), join(tool, 'install-manifest.json'), join(env.CODEX_HOME, 'AGENTS.md'), oldSkill]
  const before = previous.map(digest)
  await bootstrap(env, '', { corrupt: true })
  assert.deepEqual(previous.map(digest), before)
  const upgrade = await bootstrap(env, '\n')
  assert.ok(upgrade('升级完成') && upgrade('沿用已保存'))
  assert.ok(!existsSync(oldSkill), 'old managed skill would still be selected')
  verify(env)
})

test('upgrade from 0.13.0 replaces managed Flare instructions while keeping local preferences', { skip: !supported }, async t => {
  const env = sandbox(t)
  const previous = name + '-v0.13.0-' + platform + '-amd64' + suffix
  const legacy = join(env.HOME, previous)
  copyFileSync(join(root, 'releases/v0.13.0', previous), legacy)
  assert.ok(read(join(root, 'releases/v0.13.0/SHA256SUMS')).split(/\r?\n/).includes(digest(legacy) + '  ' + previous))
  const seed = spawnSync(legacy, ['install', '--key-stdin'], {
    cwd: env.HOME, env, input: fixture + '\n', timeout: 10000, windowsHide: true,
  })
  assert.equal(seed.status, 0, '0.13.0 fixture failed')
  const page = join(env.CODEX_HOME, 'skills/myautoapi-image-video/references/images.md')
  assert.ok(read(page).includes('未指定模型的任务默认使用 `gpt-image-2.6-flare`'))
  const upgrade = await bootstrap(env, '\n')
  assert.ok(upgrade('升级完成') && upgrade('沿用已保存'))
  verify(env)
})

test('upgrade from 0.13.1 adds server-side image references while keeping local preferences', { skip: !supported }, async t => {
  const env = sandbox(t)
  const previous = name + '-v0.13.1-' + platform + '-amd64' + suffix
  const legacy = join(env.HOME, previous)
  copyFileSync(join(root, 'releases/v0.13.1', previous), legacy)
  assert.ok(read(join(root, 'releases/v0.13.1/SHA256SUMS')).split(/\r?\n/).includes(digest(legacy) + '  ' + previous))
  const seed = spawnSync(legacy, ['install', '--key-stdin'], {
    cwd: env.HOME, env, input: fixture + '\n', timeout: 10000, windowsHide: true,
  })
  assert.equal(seed.status, 0, '0.13.1 fixture failed')
  const page = join(env.CODEX_HOME, 'skills/myautoapi-image-video/references/images.md')
  assert.ok(!read(page).includes('--source-image'))
  const upgrade = await bootstrap(env, '\n')
  assert.ok(upgrade('升级完成') && upgrade('沿用已保存'))
  verify(env)
})

// Exercise the real shell selection and integrity checks with Mach-O payloads,
// stopping at the terminal prompt before any foreign program can execute.
test('Mac installer selects Intel, Apple silicon and translated shell payloads', { skip: process.platform !== 'linux' }, t => {
  const env = sandbox(t)
  writeFileSync(join(env.HOME, 'uname'), '#!/bin/sh\ncase "$1" in -s) echo Darwin;; -m) echo "$ARCH";; esac\n', { mode: 0o700 })
  writeFileSync(join(env.HOME, 'sysctl'), '#!/bin/sh\necho "$TRANSLATED"\n', { mode: 0o700 })
  for (const [arch, translated, target] of [['x86_64', '0', 'amd64'], ['arm64', '0', 'arm64'], ['x86_64', '1', 'arm64']]) {
    const path = latest.files['darwin/' + target].path
    const result = spawnSync('bash', [env.LOCAL_INSTALLER], {
      cwd: env.HOME, detached: true, encoding: 'utf8', timeout: 5000,
      env: { ...env, ARCH: arch, TRANSLATED: translated, PAYLOAD: join(root, path),
        URL_EXPECTED: 'https://docs.myautoapi.com/install/myautoapi-imagines-tool/' + path },
    })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /未检测到可输入的终端/)
  }
})

test('backs up a recognizable legacy Skill without its old tool manifest only once', { skip: !supported }, async t => {
  const env = sandbox(t)
  const skill = 'myautoapi-image-generation'
  const legacy = join(env.CODEX_HOME, 'skills', skill)
  const backups = join(env.CODEX_HOME, 'backups')
  const original = '---\r\nname: myautoapi-image-generation\r\n---\r\n$CODEX_HOME/tools/myautoapi-imagines-tool/\r\nlocal changes'
  mkdirSync(legacy, { recursive: true })
  writeFileSync(join(legacy, 'SKILL.md'), original)
  writeFileSync(join(legacy, 'local.md'), 'user notes')
  const migrated = await bootstrap(env, fixture + '\n')
  assert.ok(migrated('旧版生图 Skill 已完整备份'))
  await bootstrap(env, '\n', { cached: true })
  assert.ok(!existsSync(legacy))
  const names = readdirSync(backups)
  assert.equal(names.length, 1)
  assert.equal(readFileSync(join(backups, names[0], skill, 'SKILL.md'), 'utf8'), original)
  assert.equal(readFileSync(join(backups, names[0], skill, 'local.md'), 'utf8'), 'user notes')
  verify(env)
})
