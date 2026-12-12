import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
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
