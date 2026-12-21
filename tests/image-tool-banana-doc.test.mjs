import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const imageToolDocSource = readFileSync(
  new URL('../docs/image-video-group-image.md', import.meta.url),
  'utf8',
)
const paramsSource = readFileSync(new URL('../docs/images/params.md', import.meta.url), 'utf8')
const quickStartSource = readFileSync(new URL('../docs/quick-start.md', import.meta.url), 'utf8')
const configSource = readFileSync(new URL('../docs/.vitepress/config.mts', import.meta.url), 'utf8')
const customCssSource = readFileSync(new URL('../docs/.vitepress/theme/custom.css', import.meta.url), 'utf8')
const ccSwitchSource = readFileSync(new URL('../docs/codex-cc-switch.md', import.meta.url), 'utf8')

test('offers assistant and terminal alternatives before the common first image check', () => {
  const assistant = imageToolDocSource.indexOf('## 用接入助手安装')
  const stepOne = imageToolDocSource.indexOf('### 1. 准备画图密钥')
  const stepTwo = imageToolDocSource.indexOf('### 2. 运行对应系统的安装命令')
  const stepThree = imageToolDocSource.indexOf('## 生成第一张图')

  assert.ok(assistant > 0 && stepOne > assistant)
  assert.ok(stepTwo > stepOne)
  assert.ok(stepThree > stepTwo)
  assert.match(imageToolDocSource, /专门画图分组/)
  assert.match(imageToolDocSource, /\/images\/画图\/画图专用分组\.jpg/)
  assert.match(imageToolDocSource, /irm https:\/\/docs\.myautoapi\.com\/install\/myautoapi-imagines-tool\/install\.ps1 \| iex/)
  assert.match(imageToolDocSource, /curl -fsSL https:\/\/docs\.myautoapi\.com\/install\/myautoapi-imagines-tool\/install\.sh \| bash/)
  assert.match(imageToolDocSource, /完全退出 Codex 再重新打开（放行规则在启动时加载），新建任务/)
  assert.match(imageToolDocSource, /图片会直接显示在对话中/)
})

test('keeps secondary information collapsed and retains the DIY Python path at the end', () => {
  const diySection = imageToolDocSource.indexOf('不用一键安装：让 Codex 创建 Python 脚本')
  const troubleshootingSection = imageToolDocSource.indexOf('## 安装或生图失败')
  const customerPath = imageToolDocSource.slice(0, diySection)

  assert.match(imageToolDocSource, /查看常用说法/)
  assert.match(imageToolDocSource, /查看支持的模型/)
  assert.match(imageToolDocSource, /更新、卸载和文件位置/)
  assert.ok(troubleshootingSection > 0)
  assert.ok(diySection > troubleshootingSection)
  assert.match(imageToolDocSource, /在当前文件夹创建一个可运行的单文件生图脚本/)
  assert.match(imageToolDocSource, /#### 自建脚本规则/)
  assert.match(imageToolDocSource, /创建或更新当前项目根目录的 AGENTS\.md/)
  assert.match(imageToolDocSource, /https:\/\/docs\.myautoapi\.com\/images\/params\.html/)
  assert.doesNotMatch(customerPath, /POST https:\/\/api\.myautoapi\.com/)
})

test('documents the verified Nano Banana Responses request contract on the params page', () => {
  assert.match(paramsSource, /`POST \/v1\/responses`/)
  assert.match(paramsSource, /Authorization: Bearer <API_KEY>/)
  assert.match(paramsSource, /"stream": false/)
  assert.match(paramsSource, /"type": "input_text"/)
  assert.match(paramsSource, /"type": "input_image"/)
  assert.match(paramsSource, /data:image\/png;base64/)
  assert.match(paramsSource, /`response_format\.image_size`/)
  assert.match(paramsSource, /`response_format\.aspect_ratio`/)
  assert.match(paramsSource, /不使用 `quality`、`size` 和 `output_format`/)
  assert.match(paramsSource, /每张图单独发一次请求/)
  assert.match(paramsSource, /只在 `output` 里找/)
})

test('keeps image install instructions scoped to MyAutoAPI image tooling', () => {
  const release = JSON.parse(readFileSync(new URL('../docs/public/install/myautoapi-imagines-tool/latest.json', import.meta.url), 'utf8'))
  assert.ok(imageToolDocSource.includes(`终端版 **v${release.version}**`))
  assert.ok(imageToolDocSource.includes('skills/myautoapi-image-video/'))
  assert.ok(imageToolDocSource.includes('](/quick-connect)'))
  assert.match(imageToolDocSource, /\$CODEX_HOME/)
  assert.match(imageToolDocSource, /rules\/myautoapi-imagines-tool\.rules/)
  assert.match(imageToolDocSource, /安装或更新后完全退出 Codex 再重新打开/)
  assert.match(imageToolDocSource, /nano-banana-3/)
  assert.match(imageToolDocSource, /继续查询刚才的任务，不要重新生成/)
  assert.ok(paramsSource.includes('/v1beta/models/nano-banana-3:generateContent/async'))
  assert.ok(paramsSource.includes('/v1/images/tasks/{task_id}'))
  assert.match(imageToolDocSource, /不再调用 `view_image` 重新读取/)
  assert.doesNotMatch(imageToolDocSource, /工具合集|QuickConnect|\/download\//i)
  assert.doesNotMatch(imageToolDocSource + paramsSource, /usegoodai|本站已验证/i)
})

test('numbers the same five primary links in the sidebar and on the home page', () => {
  const pages = ['quick-connect', 'quick-start', 'codex-cc-switch', 'image-video-group-image', 'codex-models']
  const priority = configSource.match(/manualSortFileNameByPriority:\s*\[([^\]]+)\]/)[1]
  const order = Array.from(priority.matchAll(/'([^']+)'/g), match => match[1])
  assert.deepEqual(order.slice(0, pages.length), pages.map(page => page + '.md'))
  assert.match(configSource, /frontmatterTitleFieldName:\s*'sidebarTitle'/)
  assert.match(ccSwitchSource, /^sidebarTitle:\s*CC Switch 接入$/m)

  const home = readFileSync(new URL('../docs/index.md', import.meta.url), 'utf8')
  const cards = home.matchAll(/<a class="home-entry\b[^"]*" href="\/([^"]+)"/g)
  assert.deepEqual(Array.from(cards, match => match[1]), pages)
  const numbered = customCssSource.split('}').filter(rule => rule.includes('counter-increment: guide-step'))
  const sidebar = numbered.find(rule => rule.includes('.VPSidebar'))
  const homeCards = numbered.find(rule => rule.includes('.home-entry > span::before'))
  for (const page of pages) assert.ok(sidebar.includes(`.link[href='/${page}.html']::before`))
  for (const rule of [sidebar, homeCards]) assert.match(rule, /content:\s*counter\(guide-step\)/)
  assert.match(customCssSource, /\.VPSidebar \.link\[href='\/quick-connect\.html'\] \{[^}]*background:/)
  assert.match(customCssSource, /white-space:\s*nowrap/)
  assert.match(quickStartSource, /\[安装生图工具\]\(\/image-video-group-image\)/)
})
