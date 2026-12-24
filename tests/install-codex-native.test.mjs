import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const published = fileURLToPath(new URL('../docs/public/install/myautoapi-codex-installer/', import.meta.url))

test('published shell installer leaves model discovery and cache to Codex, including on reconnect and rollback', {
  skip: !['linux', 'darwin'].includes(process.platform),
}, t => {
  const root = mkdtempSync(join(tmpdir(), 'native-codex-'))
  t.after(() => rmSync(root, { force: true, recursive: true }))
  const bin = join(root, 'bin')
  const home = join(root, "用户 O'Neil")
  const dot = join(home, '.codex')
  const config = join(dot, 'config.toml')
  const catalog = join(dot, 'myautoapi-native-models.json')
  const cache = join(dot, 'models_cache.json')
  const requests = join(root, 'requests')
  mkdirSync(bin)
  const script = (name, body) => writeFileSync(join(bin, name), '#!/bin/sh\nset -eu\n' + body + '\n', { mode: 0o700 })
  const read = path => readFileSync(path, 'utf8')
  script('id', 'echo 1000')
  for (const name of ['ps', 'sleep']) script(name, 'exit 0')
  for (const name of ['launchctl', 'crontab', 'codex', 'wget', 'systemctl']) {
    script(name, 'echo unexpected >> "$LOG"; exit 1')
  }
  script('curl', `
    case "$*" in
      *'https://api.myautoapi.com/v1/usage') echo usage >> "$LOG"; exit 7 ;;
      *) echo unexpected >> "$LOG"; exit 1 ;;
    esac
  `)
  script('mv', `
    if [ "$FAIL_MOVE" = yes ] && [ "$3" = "$HOME/.codex/config.toml" ]; then exit 2; fi
    exec /bin/mv "$@"
  `)
  let calls = 0
  const run = (failMove = false) => {
    const result = spawnSync('/bin/bash', [join(published, 'install.sh')], {
      cwd: root, timeout: 20000, encoding: 'utf8', env: {
        PATH: bin + ':/usr/bin:/bin:/usr/sbin:/sbin', TMPDIR: root, HOME: home, LANG: 'en_US.UTF-8',
        MYAUTOAPI_KEY: 'sk-synthetic-offline-test', FAIL_MOVE: failMove ? 'yes' : 'no', LOG: requests,
      },
    })
    assert.ifError(result.error)
    assert.equal(result.status === 0, !failMove, 'installer status ' + result.status + ' ' + result.stderr)
    assert.equal(read(requests), 'usage\n'.repeat(++calls))
    assert.equal(readdirSync(dot).some(p => p.startsWith('.myautoapi-install.')), false)
    assert.equal(existsSync(join(dot, 'myautoapi-model-refresh')), false)
    assert.equal(existsSync(join(home, 'Library/LaunchAgents')), false)
    if (!failMove) {
      assert.doesNotMatch(read(config), /model_catalog_(json|url)/)
      assert.match(read(config), /^model_provider = "OpenAI"$/m)
      assert.match(read(config), /\[model_providers\.OpenAI\]\s+name = "MyAutoAPI"/)
      assert.match(read(config), /^model = "gpt-6\.2-sol"$/m)
      assert.match(result.stdout, /Codex 将自行发现并刷新模型列表/)
    }
  }
  run()
  assert.equal(existsSync(catalog), false)
  assert.equal(existsSync(cache), false)
  writeFileSync(catalog, 'old catalog')
  writeFileSync(cache, 'client-owned cache')
  const previous = 'model_catalog_json = "myautoapi-native-models.json"\n[mcp_servers.demo]\ncommand = "test"\n'
  writeFileSync(config, previous)
  run(true)
  assert.equal(read(config), previous)
  run()
  const first = read(config)
  assert.match(first, /\[mcp_servers.demo\]\s+command = "test"/)
  assert.equal(read(cache), 'client-owned cache')
  writeFileSync(cache, 'client update')
  run()
  assert.equal(read(config), first)
  assert.equal(read(cache), 'client update')
  assert.equal(read(catalog), 'old catalog')
})
