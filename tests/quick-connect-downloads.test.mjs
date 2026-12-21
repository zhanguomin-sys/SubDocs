import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const docs = new URL('../docs/', import.meta.url)
const read = path => readFileSync(new URL(path, docs))
const text = path => read(path).toString('utf8')
const checks = [
  ['windows-x64', 'exe', 'MZ'],
  ['macos-universal2', 'zip', 'PK'],
]

test('the two assistant manifests point to matching versioned downloads', () => {
  const headers = text('public/_headers')
  const page = text('quick-connect.md')
  const loader = text('.vitepress/theme/components/assistants.data.ts')
  assert.match(page, /^# 接入助手$/m)
  assert.match(page, /<AssistantDownloads/)
  assert.match(page, /尚未通过 Apple 公证/)
  for (const [platform, ext, magic] of checks) {
    const manifest = `/download/myautoapi-quick-connect-${platform}.json`
    const item = JSON.parse(text('public' + manifest))
    assert.ok(loader.includes(platform))
    assert.match(item.version, /^\d+\.\d+\.\d+$/)
    assert.equal(item.path, `/download/quick-connect/myautoapi-quick-connect-${item.version}-${platform}.${ext}`)
    assert.ok(headers.includes(manifest + '\n  Content-Type: application/json; charset=utf-8\n  Cache-Control: no-store'))
    const bytes = read('public' + item.path)
    assert.equal(bytes.subarray(0, 2).toString(), magic)
    assert.equal(bytes.length, item.size)
    assert.ok(item.size > 0 && item.size < 25 * 1024 * 1024)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), item.sha256)
    if (ext === 'exe') {
      assert.ok(bytes.includes('https://docs.myautoapi.com/download/'))
      assert.ok(bytes.includes('quick-connect/myautoapi-quick-connect-%s-windows-x64.exe'))
      assert.ok(bytes.includes('myautoapi-quick-connect-windows-x64.json'))
    } else {
      assert.deepEqual(item.architectures, ['x86_64', 'arm64'])
      assert.deepEqual(item.architectures, item.image_tool_architectures)
      assert.equal(item.minimum_macos, '12.0')
      assert.equal(item.notarized, false)
      assert.match(item.guide, /^[^/]+\.txt$/)
      assert.match(item.guide_sha256, /^[a-f0-9]{64}$/)
      assert.ok(bytes.includes(item.guide))
      assert.ok(page.includes(item.guide))
      assert.ok(text('image-video-group-image.md').includes(
        `macOS 助手 v${item.version} 内置生图工具 v${item.image_tool_version}`,
      ))
    }
  }
})

test('assistant scope, CLI alternatives and legacy deep links stay discoverable', () => {
  const quick = text('quick-start.md')
  const image = text('image-video-group-image.md')
  const guide = text('quick-connect.md')
  for (const page of [quick, image, text('index.md'), text('codex-chinese.md')]) {
    assert.ok(page.includes('](/quick-connect)'))
    assert.doesNotMatch(page, /Windows 接入助手|一键连接 Codex|切换至 GPT-6.2/)
  }
  for (const name of ['Codex', 'Claude', 'Antigravity']) assert.ok(guide.includes(`**${name}**`))
  assert.match(guide, /同时接入 Codex 和生图工具/)
  assert.match(guide, /不需要 API 密钥/)
  assert.ok(quick.includes('](/quick-connect#mac-open)'))
  assert.ok(guide.includes('{#mac-open}'))
  assert.ok(quick.includes('id="_1-创建本中转站的-api-密钥"'))
  assert.ok(image.includes('id="_1-创建专门画图分组的-api-key"'))
  for (const [page, tool] of [[quick, 'codex-installer'], [image, 'imagines-tool']]) {
    assert.ok(page.includes('{#terminal}'))
    const url = `https://docs.myautoapi.com/install/myautoapi-${tool}/install.`
    assert.ok(page.includes('irm ' + url + 'ps1 | iex'))
    assert.ok(page.includes('curl -fsSL ' + url + 'sh | bash'))
  }
})
