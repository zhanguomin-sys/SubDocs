import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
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

test('the helper embeds the original five definitions solely as supplements', async () => {
  const source = await readFile(new URL('../myautoapi-codex-installer/install/models.json', import.meta.url))
  const hash = createHash('sha256').update(source).digest('hex')
  const name = `myautoapi-models-${hash.slice(0, 12)}.json`
  const published = await readFile(new URL(`../docs/public/install/myautoapi-codex-installer/${name}`, import.meta.url))
  assert.deepEqual(published, source)
  const { models } = JSON.parse(source)
  assert.deepEqual(models.map((model) => model.slug), [
    'gpt-6.1-terra', 'gpt-6.1-sol', 'gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6.3-astra',
  ])
  for (const model of models) {
    assert.equal(model.visibility, 'list')
    assert.equal(model.default_reasoning_level, 'xhigh')
    assert.ok(model.supported_reasoning_levels.some((level) => level.effort === 'xhigh'))
  }
  const embed = await readFile(new URL('../myautoapi-codex-installer/install/supplement.go', import.meta.url), 'utf8')
  assert.ok(embed.includes('//go:embed models.json'))
})

test('each supported platform downloads the matching hash-pinned helper', async () => {
  for (const [name, path] of installers) {
    const script = await readFile(path, 'utf8')
    const restore = await readFile(new URL(name === 'Shell' ? 'restore.sh' : 'restore.ps1', path), 'utf8')
    assert.doesNotMatch(script, /myautoapi-five-models\.json/)
    assert.ok(script.includes('15 分钟'))
    assert.ok(restore.includes('--action disable'))
    assert.ok(script.includes('model_catalog_json'))
    assert.ok(script.includes('myautoapi-native-models.json'))
    assert.ok(script.includes('https://docs.myautoapi.com/install/myautoapi-codex-installer/catalog/v2'))
    const targets = name === 'Shell'
      ? ['linux-amd64', 'linux-arm64', 'darwin-amd64', 'darwin-arm64']
      : ['windows-amd64.exe']
    for (const target of targets) {
      const file = 'catalog-' + target
      const bytes = await readFile(new URL('catalog/v2/' + file, path))
      const hash = createHash('sha256').update(bytes).digest('hex')
      if (!target.startsWith('linux')) assert.ok(restore.includes(hash), 'restore must verify the installed helper')
      assert.ok(bytes.length > 0 && bytes.length < 25 * 1024 * 1024)
      if (name === 'Shell') {
        assert.ok(script.includes(`artifact=${file}; expected="${hash}"`))
        if (target.startsWith('darwin-')) {
          assert.equal(bytes.readUInt32LE(0), 0xfeedfacf)
          assert.equal(bytes.readUInt32LE(4), target.endsWith('arm64') ? 0x100000c : 0x1000007)
        } else {
          assert.equal(bytes.readUInt16LE(18), target.endsWith('arm64') ? 183 : 62)
        }
      } else {
        assert.ok(script.includes('/' + file + '"'))
        assert.ok(script.includes(`$CatalogSha256 = "${hash}"`))
        assert.equal(bytes.readUInt16LE(bytes.readUInt32LE(60) + 4), 0x8664)
      }
    }
  }
})

test('Windows installer shares the assistant credential and keeps both provider IDs across catalog changes', {
  skip: process.platform !== 'win32',
}, async () => {
  const home = await mkdtemp(join(tmpdir(), 'myautoapi-install-test-'))
  const installer = await readFile(installers[1][1], 'utf8')
  const helper = await readFile(new URL('catalog/v2/catalog-windows-amd64.exe', installers[1][1]))
  const installerPath = join(home, 'install.ps1')
  const scriptPath = join(home, 'test.ps1')
  const helperPath = join(home, 'catalog.exe')
  const codexHome = join(home, '.codex')
  const configPath = join(codexHome, 'config.toml')
  const catalogPath = join(codexHome, 'myautoapi-native-models.json')
  const legacyPath = join(codexHome, 'myautoapi-five-models.json')
  const testKey = 'sk-synthetic-windows-test'
  // Exercise the real download digest and config writes. Isolate the User and
  // Process stores in memory and stub discovery independently of installed apps.
  assert.match(installer, /\$AssistantKeyVariable = "MYAUTOAPI_CODEX_KEY"/)
  assert.match(installer, /Invoke-CatalogProbe \$temp \$OutputPath/)
  const isolated = installer
    .replace('Invoke-CatalogProbe $temp $OutputPath', 'Invoke-TestProbe $temp $OutputPath')
    .replace("Invoke-CatalogProbe $CatalogHelper '' 'enable'", "Invoke-TestEnable")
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
  if ($OutFile) {
    if ($Uri -ne 'https://docs.myautoapi.com/install/myautoapi-codex-installer/catalog/v2/catalog-windows-amd64.exe') {
      throw 'Unexpected helper URL'
    }
    Copy-Item -LiteralPath $env:MYAUTOAPI_TEST_HELPER -Destination $OutFile
    if ($scenario -eq 'corrupt') { Add-Content -LiteralPath $OutFile -Value 'bad' }
    return
  }
  if ($Uri -ne 'https://api.myautoapi.com/v1/usage' -or $Headers.Authorization -ne "Bearer $expected") {
    throw 'Unexpected gateway request'
  }
  $script:validated = $true
  return @{StatusCode = 200; Content = '{"isValid":true}'}
}
function Invoke-TestEnable { $script:enabled = $true; return "native" }
function Invoke-TestProbe($Helper, $OutputPath) {
  $script:probed = $true
  if ($scenario -eq 'failure') { throw 'Probe failed' }
  if ($scenario -eq 'native') { return 'native' }
  [IO.File]::WriteAllText($OutputPath, '{"models":[{"slug":"' + $scenario + '"}]}')
  return 'merged'
}
$expected = $env:MYAUTOAPI_KEY
$scenario = $env:MYAUTOAPI_TEST_SCENARIO
$reject = $scenario -in 'failure','corrupt'
$rollback = $scenario -eq 'rollback'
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
if ($failed -ne ($reject -or $rollback)) { throw 'Unexpected installer result' }
if (-not $script:validated -or [bool]$script:probed -ne ($scenario -ne 'corrupt')) { throw 'Unexpected validation or probe' }
if ([bool]$script:enabled -eq $failed) { throw 'Schedule only after successful commit' }
if ([bool]$script:checkedClients -eq $reject) { throw 'Unexpected process check' }
foreach ($scope in 'User','Process') {
  $want = if ($failed) { 'prior' } else { $expected }
  if ([TestEnvironment]::values[$scope] -cne $want) { throw 'Unexpected credential store state' }
}
`
  function run(scenario) {
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath], {
      cwd: home, timeout: 60000, windowsHide: true,
      env: {
        SystemRoot: process.env.SystemRoot, WINDIR: process.env.SystemRoot, PATH: process.env.PATH,
        TEMP: home, TMP: home, USERPROFILE: home, HOME: home, LOCALAPPDATA: home, APPDATA: home,
        PSModulePath: join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'Modules'),
        PSModuleAnalysisCachePath: join(home, 'module-cache'),
        MYAUTOAPI_KEY: scenario === 'rollback' ? testKey + '-changed' : testKey,
        MYAUTOAPI_TEST_HOME: home, MYAUTOAPI_TEST_SCENARIO: scenario,
        MYAUTOAPI_TEST_INSTALLER: installerPath, MYAUTOAPI_TEST_HELPER: helperPath,
      },
    })
  }
  try {
    await mkdir(codexHome)
    await Promise.all([
      writeFile(installerPath, '\ufeff' + isolated),
      writeFile(scriptPath, harness),
      writeFile(helperPath, helper),
      writeFile(legacyPath, 'legacy'),
      writeFile(configPath, [
        'model_provider = "OpenAI"',
        'model_catalog_json = "myautoapi-five-models.json"',
        '[model_providers.myautoapi]',
        'base_url = "https://api.myautoapi.com"',
        'requires_openai_auth = true',
        '[mcp_servers.example]',
        'command = "example"',
      ].join('\n')),
    ])
    run('merged')
    const config = await readFile(configPath, 'utf8')
    assert.match(config, /^model_provider = "myautoapi"$/m)
    assert.match(config, /^model = "gpt-6\.2-sol"$/m)
    assert.match(config, /^model_reasoning_effort = "xhigh"$/m)
    assert.match(config, /\[model_providers\.myautoapi\]\s+name = "MyAutoAPI"\s+base_url = "https:\/\/api\.myautoapi\.com\/v1"\s+wire_api = "responses"\s+env_key = "MYAUTOAPI_CODEX_KEY"\s+requires_openai_auth = false/)
    assert.match(config, /\[model_providers\.OpenAI\][^\[]*requires_openai_auth = true/)
    assert.match(config, /\[mcp_servers\.example\]\s+command = "example"/)
    assert.equal(JSON.parse(config.match(/^model_catalog_json = (.*)$/m)[1]), catalogPath)
    assert.doesNotMatch(config, /myautoapi-five-models/)
    for (const scenario of ['merged', 'failure', 'corrupt', 'rollback']) {
      run(scenario)
      assert.equal(await readFile(configPath, 'utf8'), config)
      assert.equal(JSON.parse(await readFile(catalogPath, 'utf8')).models[0].slug, 'merged')
      assert.ok(JSON.parse(await readFile(join(codexHome, 'auth.json'), 'utf8')).OPENAI_API_KEY === testKey)
    }
    run('native')
    assert.doesNotMatch(await readFile(configPath, 'utf8'), /model_catalog_json/)
    assert.equal(await readFile(legacyPath, 'utf8'), 'legacy')
    assert.equal(JSON.parse(await readFile(catalogPath, 'utf8')).models[0].slug, 'merged')
  } finally {
    await rm(home, { recursive: true, force: true })
  }
})
