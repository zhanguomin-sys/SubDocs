import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const installers = [
  [
    'Shell',
    new URL('../docs/public/install/myautoapi-codex-installer/install.sh', import.meta.url),
    new URL('../myautoapi-codex-installer/install/install.sh', import.meta.url),
  ],
  [
    'PowerShell',
    new URL('../docs/public/install/myautoapi-codex-installer/install.ps1', import.meta.url),
    new URL('../myautoapi-codex-installer/install/install.ps1', import.meta.url),
  ],
]

for (const [name, path, sourcePath] of installers) {
  test(`${name} installer writes the required OpenAI auth config`, async () => {
    const installer = await readFile(path, 'utf8')

    assert.match(installer, /(?:CodexModel|CODEX_MODEL)\s*=\s*"gpt-6\.2-sol"/)
    assert.match(installer, /(?:CodexReasoningEffort|CODEX_REASONING_EFFORT)\s*=\s*"xhigh"/)
    assert.match(installer, /requires_openai_auth = true/)
    assert.match(installer, /\[model_providers\.myautoapi\]/)
    assert.doesNotMatch(installer, /x-openai-actor-authorization|local-image-extension/)
  })

  test(`published ${name} installer matches the installer source`, async () => {
    const installer = await readFile(path, 'utf8')
    const source = await readFile(sourcePath, 'utf8')

    assert.equal(installer, source)
  })
}

for (const name of ['restore.sh', 'restore.ps1']) {
  test(`published ${name} matches the installer source`, async () => {
    const installer = await readFile(new URL(`../docs/public/install/myautoapi-codex-installer/${name}`, import.meta.url), 'utf8')
    const source = await readFile(new URL(`../myautoapi-codex-installer/install/${name}`, import.meta.url), 'utf8')

    assert.equal(installer, source)
  })
}

for (const [name, path] of installers) {
  test(`${name} lets Codex discover and refresh its own models`, async () => {
    const script = await readFile(path, 'utf8')
    assert.match(script, /Codex 将自行发现并刷新模型列表/)
    assert.match(script, /model_catalog_json/) // remove the old root setting on reconnect
    assert.doesNotMatch(script, /model_catalog_json\s*=|models_cache\.json|myautoapi-.*models\.json/i)
    assert.doesNotMatch(script, /\/catalog\/|catalog-helper|myautoapi-model-refresh|Invoke-CatalogProbe/i)
    assert.doesNotMatch(script, /schtasks|ScheduledTask|LaunchAgents?|launchctl|crontab|systemctl|15 分钟/i)
  })
}

for (const shell of ['powershell.exe', 'pwsh.exe']) {
  test(`${shell} preserves Codex cache, legacy sessions and user settings on reconnect and rollback`, {
    skip: process.platform !== 'win32',
  }, async () => {
    const home = await mkdtemp(join(tmpdir(), 'myautoapi-install-test-'))
    const installer = await readFile(installers[1][1], 'utf8')
    const installerPath = join(home, 'install.ps1')
    const scriptPath = join(home, 'test.ps1')
    const codexHome = join(home, '.codex')
    const configPath = join(codexHome, 'config.toml')
    const catalogPath = join(codexHome, 'myautoapi-native-models.json')
    const cache = join(codexHome, 'models_cache.json')
    const testKey = 'sk-synthetic-windows-test'
    // Keep process and user settings in memory. Never access the real client or gateway.
    assert.match(installer, /\$AssistantKeyVariable = "MYAUTOAPI_CODEX_KEY"/)
    const isolated = installer
      .replaceAll('[Environment]::', '[TestEnvironment]::')
      .replace('[TestEnvironment]::OSVersion', '[Environment]::OSVersion')
    const harness = String.raw`
$ErrorActionPreference = 'Stop'
if ($HOME -ne $env:MYAUTOAPI_TEST_HOME) { throw 'Refusing to use non-test home' }
class TestEnvironment {
  static [hashtable] $values = @{ User = 'prior'; Process = 'prior' }
  static [string] GetEnvironmentVariable($name, $scope) { return [TestEnvironment]::values[$scope] }
  static [void] SetEnvironmentVariable($name, $value, $scope) { [TestEnvironment]::values[$scope] = $value }
}
function Start-Sleep { }
function Get-Process { $script:checkedClients = $true }
function Stop-Process { throw 'Unexpected real process operation' }
function Read-Host { throw 'Unexpected prompt' }
function Invoke-WebRequest {
  [CmdletBinding()] param($Uri, $Headers, $TimeoutSec, [switch]$UseBasicParsing, $OutFile)
  $script:requests++
  if ($OutFile) { throw 'Unexpected download' }
  if ($Uri -ne 'https://api.myautoapi.com/v1/usage' -or $Headers.Authorization -ne "Bearer $expected") {
    throw 'Unexpected gateway request'
  }
  $script:validated = $true
  return @{StatusCode = 200; Content = '{"isValid":true}'}
}
$script:requests = 0
$expected = $env:MYAUTOAPI_KEY
$rollback = $env:MYAUTOAPI_TEST_SCENARIO -eq 'rollback'
if ($rollback) {
  $locked = [IO.File]::Open((Join-Path $HOME '.codex\config.toml'), 'Open', 'Read', 'Read')
}
$failed = $false
try {
  . $env:MYAUTOAPI_TEST_INSTALLER
} catch {
  $failed = $true
} finally {
  if ($rollback) { $locked.Dispose() }
}
if ($failed -ne $rollback) { throw 'Unexpected installer result' }
if (-not $script:validated -or $script:requests -ne 1) { throw 'Unexpected requests' }
if (-not $script:checkedClients) { throw 'Missing client check' }
foreach ($scope in 'User','Process') {
  $want = if ($failed) { 'prior' } else { $expected }
  if ([TestEnvironment]::values[$scope] -cne $want) { throw 'Unexpected credential store state' }
}
`
    function run(scenario) {
      execFileSync(shell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath], {
        cwd: home, timeout: 60000, windowsHide: true,
        env: {
          SystemRoot: process.env.SystemRoot, WINDIR: process.env.SystemRoot, PATH: process.env.PATH,
          TEMP: home, TMP: home, USERPROFILE: home, HOME: home, LOCALAPPDATA: home, APPDATA: home,
          PSModulePath: join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'Modules'),
          PSModuleAnalysisCachePath: join(home, 'module-cache'),
          MYAUTOAPI_KEY: scenario === 'rollback' ? testKey + '-changed' : testKey,
          MYAUTOAPI_TEST_HOME: home, MYAUTOAPI_TEST_SCENARIO: scenario,
          MYAUTOAPI_TEST_INSTALLER: installerPath,
        },
      })
    }
    try {
      await writeFile(installerPath, '\ufeff' + isolated)
      await writeFile(scriptPath, harness)
      run('fresh')
      assert.deepEqual((await readdir(codexHome)).sort(), ['auth.json', 'config.toml'])
      const fresh = await readFile(configPath, 'utf8')
      assert.match(fresh, /^model_provider = "OpenAI"$/m)
      assert.doesNotMatch(fresh, /model_catalog_(json|url)/)
      await writeFile(catalogPath, 'old catalog')
      await writeFile(cache, 'native cache')
      const previous = [
        'model_provider = "myautoapi"',
        'model_catalog_json = "myautoapi-native-models.json"',
        '[model_providers.myautoapi]',
        'base_url = "https://api.myautoapi.com"',
        '[mcp_servers.example]',
        'command = "example"',
      ].join('\n')
      await writeFile(configPath, previous)
      run('rollback')
      assert.equal(await readFile(configPath, 'utf8'), previous)
      run('upgrade')
      const config = await readFile(configPath, 'utf8')
      assert.match(config, /^model_provider = "OpenAI"$/m)
      assert.match(config, /^model = "gpt-6\.2-sol"$/m)
      assert.match(config, /^model_reasoning_effort = "xhigh"$/m)
      assert.match(config, /\[model_providers\.myautoapi\]\s+name = "MyAutoAPI"\s+base_url = "https:\/\/api\.myautoapi\.com\/v1"\s+wire_api = "responses"\s+env_key = "MYAUTOAPI_CODEX_KEY"\s+requires_openai_auth = false/)
      assert.match(config, /\[model_providers\.OpenAI\]\s+name = "MyAutoAPI"\s+base_url = "https:\/\/api\.myautoapi\.com"\s+wire_api = "responses"\s+requires_openai_auth = true/)
      assert.match(config, /\[mcp_servers\.example\]\s+command = "example"/)
      assert.doesNotMatch(config, /model_catalog_(json|url)/)
      assert.equal(await readFile(cache, 'utf8'), 'native cache')
      await writeFile(cache, 'client update')
      run('reconnect')
      assert.equal(await readFile(configPath, 'utf8'), config)
      assert.equal(await readFile(catalogPath, 'utf8'), 'old catalog')
      assert.equal(await readFile(cache, 'utf8'), 'client update')
      assert.equal((await readdir(codexHome)).some(p => /model-refresh|\.tmp\./.test(p)), false)
    } finally {
      await rm(home, { recursive: true, force: true })
    }
  })
}
