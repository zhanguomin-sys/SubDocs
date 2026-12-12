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

test('published catalog and installer checksums contain exactly the requested models', async () => {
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
  for (const [, path] of installers) {
    const installer = await readFile(path, 'utf8')
    assert.ok(installer.includes(name))
    assert.ok(installer.includes(hash))
    assert.ok(installer.includes('model_catalog_json'))
  }
})

test('Windows installer shares the assistant credential and keeps both provider IDs', {
  skip: process.platform !== 'win32',
}, async () => {
  const home = await mkdtemp(join(tmpdir(), 'myautoapi-install-test-'))
  const installer = await readFile(installers[1][1], 'utf8')
  const catalog = await readFile(new URL('../myautoapi-codex-installer/install/models.json', import.meta.url))
  const installerPath = join(home, 'install.ps1')
  const scriptPath = join(home, 'test.ps1')
  const catalogPath = join(home, 'models.json')
  const testKeyVariable = 'MYAUTOAPI_INSTALL_TEST_' + createHash('sha256').update(home).digest('hex')
  const testKey = 'sk-synthetic-windows-test'

  assert.match(installer, /\$AssistantKeyVariable = "MYAUTOAPI_CODEX_KEY"/)
  const harness = String.raw`
$ErrorActionPreference = 'Stop'
function Start-Sleep { }
function Get-Process { }
function Invoke-WebRequest {
  [CmdletBinding()] param($Uri, $Headers, $TimeoutSec, [switch]$UseBasicParsing, $OutFile)
  if ($OutFile) {
    Copy-Item -LiteralPath $env:MYAUTOAPI_TEST_CATALOG -Destination $OutFile
    return
  }
  if ($Uri -ne 'https://api.myautoapi.com/v1/usage' -or $Headers.Authorization -ne "Bearer $expected") {
    throw 'Unexpected gateway request'
  }
  $script:validated = $true
  return @{StatusCode = 200; Content = '{"isValid":true}'}
}
$keyName = $env:MYAUTOAPI_TEST_KEY_NAME
$expected = $env:MYAUTOAPI_KEY
try {
  . $env:MYAUTOAPI_TEST_INSTALLER
  if (-not $script:validated) { throw 'Gateway validation was not called with the test key' }
  if ([Environment]::GetEnvironmentVariable($keyName, 'User') -cne $expected) { throw 'Assistant key was not persisted' }
  if ([Environment]::GetEnvironmentVariable($keyName, 'Process') -cne $expected) { throw 'Current terminal key was not updated' }
} finally {
  [Environment]::SetEnvironmentVariable($keyName, $null, 'User')
}
`
  try {
    const codexHome = join(home, '.codex')
    await mkdir(codexHome)
    await Promise.all([
      writeFile(installerPath, '\ufeff' + installer.replace('MYAUTOAPI_CODEX_KEY', testKeyVariable)),
      writeFile(scriptPath, harness),
      writeFile(catalogPath, catalog),
      writeFile(join(codexHome, 'config.toml'), [
        'model_provider = "OpenAI"',
        '[model_providers.myautoapi]',
        'base_url = "https://api.myautoapi.com"',
        'requires_openai_auth = true',
        '[mcp_servers.example]',
        'command = "example"',
      ].join('\n')),
    ])
    execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath], {
      timeout: 60000,
      env: {
        ...process.env,
        USERPROFILE: home,
        PSModulePath: join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'Modules'),
        MYAUTOAPI_KEY: testKey,
        MYAUTOAPI_TEST_KEY_NAME: testKeyVariable,
        MYAUTOAPI_TEST_INSTALLER: installerPath,
        MYAUTOAPI_TEST_CATALOG: catalogPath,
      },
    })
    const config = await readFile(join(codexHome, 'config.toml'), 'utf8')
    assert.match(config, /^model_provider = "myautoapi"$/m)
    assert.match(config, /^model = "gpt-6\.2-sol"$/m)
    assert.match(config, /^model_reasoning_effort = "xhigh"$/m)
    assert.match(config, new RegExp(
      `\\[model_providers\\.myautoapi\\]\\s+name = "MyAutoAPI"\\s+base_url = "https://api\\.myautoapi\\.com/v1"\\s+wire_api = "responses"\\s+env_key = "${testKeyVariable}"\\s+requires_openai_auth = false`,
    ))
    assert.match(config, /\[model_providers\.OpenAI\][^\[]*requires_openai_auth = true/)
    assert.match(config, /\[mcp_servers\.example\]\s+command = "example"/)
    assert.equal(JSON.parse(await readFile(join(codexHome, 'auth.json'), 'utf8')).OPENAI_API_KEY, testKey)
    assert.deepEqual(await readFile(join(codexHome, 'myautoapi-five-models.json')), catalog)
  } finally {
    await rm(home, { recursive: true, force: true })
  }
})
