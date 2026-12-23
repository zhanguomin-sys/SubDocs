import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const published = fileURLToPath(new URL('../docs/public/install/myautoapi-codex-installer/', import.meta.url))
const desktop = process.platform === 'darwin'
const supported = ['linux', 'darwin'].includes(process.platform) && ['x64', 'arm64'].includes(process.arch)

test('published shell installer follows client upgrades, keeps native metadata and rolls back failed writes', {
  skip: !supported,
}, t => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-e2e-'))
  t.after(() => rmSync(root, { force: true, recursive: true }))
  const bin = join(root, 'bin')
  const home = join(root, "用户 O'Neil")
  const dot = join(home, '.codex')
  const config = join(dot, 'config.toml')
  const catalog = join(dot, 'myautoapi-native-models.json')
  const legacy = join(dot, 'myautoapi-five-models.json')
  const contents = join(home, 'Applications/ChatGPT.app/Contents')
  const cli = desktop ? join(contents, 'Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex') : join(bin, 'codex')
  const bundle = join(dirname(cli), 'bundled.json')
  for (const d of [bin, dot, dirname(cli)]) mkdirSync(d, { recursive: true })
  const script = (path, body) => writeFileSync(path, '#!/bin/sh\nset -eu\n' + body + '\n', { mode: 0o700 })
  const read = path => readFileSync(path, 'utf8')
  script(join(bin, 'id'), 'echo 1000')
  for (const name of ['ps', 'sleep']) script(join(bin, name), 'exit 0')
  script(join(bin, 'curl'), `
    case "$*" in *'/v1/usage'*) exit 7 ;; esac
    name='' dest=''
    while [ "$#" -gt 0 ]; do
      case "$1" in
        https://docs.myautoapi.com/install/myautoapi-codex-installer/catalog/v*/catalog-*) name=$(basename "$1") ;;
        -o) shift; dest="$1" ;;
      esac
      shift
    done
    test "$name" = "$ARTIFACT"
    cp "$HELPERS/$name" "$dest"
  `)
  script(join(bin, 'mv'), `
    if [ "$FAIL_MOVE" = yes ] && [ "$3" = "$HOME/.codex/config.toml" ]; then exit 2; fi
    exec /bin/mv "$@"
  `)
  if (desktop) {
    writeFileSync(join(contents, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
      <plist version="1.0"><dict><key>CFBundleIdentifier</key><string>com.openai.codex</string></dict></plist>`)
    script(join(bin, 'codex'), 'exit 15')
  }
  script(cli, `
    test "$CODEX_HOME" = "$HOME/.codex"
    test -z "\${MYAUTOAPI_KEY-}\${OPENAI_API_KEY-}\${MYAUTOAPI_CODEX_KEY-}\${HELPERS-}"
    case "$*" in
      'debug models --bundled') cat "$(dirname "$0")/bundled.json" ;;
      'debug models') cat "$CODEX_HOME/probe.json" ;;
      *) exit 17 ;;
    esac
  `)
  const targets = JSON.parse(read(fileURLToPath(new URL('../myautoapi-codex-installer/install/models.json', import.meta.url)))).models
  const native = { slug: 'gpt-6.2-sol', priority: 18, feature: ['preserved'] }
  const future = { slug: 'future-model', priority: 0, visibility: 'hide' }
  const supply = models => writeFileSync(bundle, JSON.stringify({ future: 42, models }))
  writeFileSync(legacy, 'legacy file')
  writeFileSync(config, `model_catalog_json = "${legacy}"\n[mcp_servers.demo]\ncommand = "test"\n`)
  const run = (success, failMove = 'no') => {
    const result = spawnSync('/bin/bash', [join(published, 'install.sh')], {
      cwd: root, timeout: 20000, encoding: 'utf8', env: {
        PATH: bin + ':/usr/bin:/bin:/usr/sbin:/sbin', TMPDIR: root, HOME: home, LANG: 'en_US.UTF-8',
        MYAUTOAPI_KEY: 'sk-synthetic-offline-test', OPENAI_API_KEY: 'mock', MYAUTOAPI_CODEX_KEY: 'mock',
        FAIL_MOVE: failMove, HELPERS: join(published, 'catalog/v2'),
        ARTIFACT: 'catalog-' + process.platform + (process.arch === 'arm64' ? '-arm64' : '-amd64'),
      },
    })
    assert.ifError(result.error)
    assert.equal(result.status === 0, success, 'installer status ' + result.status + ' ' + result.stderr)
    assert.equal(read(legacy), 'legacy file')
    assert.match(read(config), /\[mcp_servers.demo\]/)
    assert.equal(readdirSync(dot).some(p => p.startsWith('.myautoapi-install.')), false)
    assert.equal(readdirSync(root).some(p => p.startsWith('myautoapi-probe-')), false)
  }
  supply([native, future])
  run(true)
  const first = read(catalog)
  const merged = JSON.parse(first)
  assert.equal(merged.future, 42)
  assert.deepEqual(merged.models.slice(1, 3), [native, future])
  assert.equal(merged.models[0].slug, 'gpt-6.3-astra')
  assert.ok(merged.models[0].supported_reasoning_levels.some(l => l.effort === 'persistent'))
  assert.equal(merged.models.length, targets.length + 1)
  assert.ok(read(config).includes('model_catalog_json = "' + catalog + '"'))
  run(true)
  assert.equal(read(catalog), first)
  const original = read(config)
  supply([])
  run(false)
  assert.equal(read(config), original)
  assert.equal(read(catalog), first)
  supply([native, { slug: 'next-release' }])
  run(false, 'yes')
  assert.equal(read(config), original)
  assert.equal(read(catalog), first)
  run(true)
  assert.ok(read(catalog).includes('next-release'))
  assert.ok(!read(catalog).includes('future-model'))
  supply([...targets, future])
  run(true)
  assert.doesNotMatch(read(config), /model_catalog_json/)
  assert.match(read(config), /model = "gpt-6.2-sol"/)
})
