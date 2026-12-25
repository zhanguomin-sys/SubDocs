---
title: 安装生图工具
description: 通过接入助手或终端在 Codex 中安装 MyAutoAPI 生图工具，使用 GPT Image 或 Nano Banana 异步生成和修改图片。
---

# 安装生图工具

如果你在接入助手里用过 **Codex → 全自动导入**，并看到生图工具已接入，可以直接[试着生成第一张图](#try)，无需再安装。

## 用接入助手安装 {#assistant}

- **首次接入 Codex**　[下载接入助手](/quick-connect)，选择 **Codex → 全自动导入**。助手会同时配置对话和生图，按浏览器提示登录后，回到助手查看两项结果。
- **只安装生图工具**　打开 **Codex → 生图工具**，粘贴[画图分组密钥](#key)。Windows 点击「一键导入生图工具」，macOS 点击「安装生图工具」。这样可以保留当前的对话配置。

Windows 助手 v1.3.18 和 macOS 助手 v1.3.23 内置生图工具 v0.15.1。之前用过旧版助手的用户，下载新版后点击 **Codex → 全自动导入**，即可将旧版生图工具升级到 v0.15.1。已有相同或更高版本时会保留当前版本。升级后请完全退出并重新打开 Codex。

旧版生图工具留下的 `myautoapi-image-generation` 文件夹无需手动删除。安装器能识别旧版来源、但文件和安装记录不一致时，会把整个旧文件夹备份到 Codex 主目录的 `backups/myautoapi-image-*/` 下。无法确认来源的同名自定义 Skill 会保留在原处并提示冲突。

如果只想更新生图工具、保留当前对话配置，可以用 **Codex → 生图工具** 中的更新按钮或[终端入口](#terminal)。

## 用终端安装或升级 {#terminal}

终端版 **v0.15.1** 支持 Windows x64、macOS（Intel 和 Apple 芯片）以及 Linux x64。普通静态图生成和编辑默认使用 **`gpt-image-2.6-sunburst`**，默认尺寸为 **2K**，由服务器异步处理。你指定的模型和参数优先，其次沿用已有的生图偏好。

**连续修图**　保存成品后，直接告诉 Codex「把上一张图的背景改成浅灰色」。使用同一账号和同一把画图密钥时，工具会优先让服务器读取上一张成品，省去重复上传。每次修图仍是独立的计费任务。

可复用时间以服务器返回的有效期为准。图片在本地被改过、引用过期或没有可用标记时，工具会上传本地文件。蒙版仍需上传。如果服务器拒绝引用，工具会提示错误，避免自动重复提交。

只需选择一种安装方式。若 Codex 还不能正常对话，请先看[快速开始](/quick-start)。

<span id="_1-创建专门画图分组的-api-key"></span>

### 1. 准备画图密钥 {#key}

打开[网站密钥页](https://myautoapi.com/keys)，复制已有的画图分组密钥。没有时再点击 **创建密钥**，选择专门画图分组。GPT 对话密钥不能代替画图密钥。

<details>
<summary>查看分组截图</summary>

<a class="doc-image-link" href="/images/画图/画图专用分组.jpg" target="_blank" rel="noopener">
  <img src="/images/画图/画图专用分组.jpg" alt="在 API 密钥页面核对专门画图分组并复制画图专用 API Key">
</a>

</details>

<span id="_2-安装生图工具"></span>

### 2. 运行对应系统的安装命令

Windows 按 `Win + X` 打开 PowerShell，macOS 和 Linux 打开终端。

::: code-group

```powershell [Windows]
irm https://docs.myautoapi.com/install/myautoapi-imagines-tool/install.ps1 | iex
```

```bash [macOS / Linux]
curl -fsSL https://docs.myautoapi.com/install/myautoapi-imagines-tool/install.sh | bash
```

:::

首次安装时，看到「请输入专门画图分组 Key」后粘贴画图密钥并按回车。输入时不会显示密钥。**从 v0.13.0 或 v0.9.11 升级也用同一个入口**。看到「直接回车保留原 Key」时可直接回车，只有需要更换时才粘贴新密钥。

<span id="_3-打开-codex-开始生图"></span>

## 生成第一张图 {#try}

安装或更新后完全退出 Codex 再重新打开（放行规则在启动时加载），新建任务，发送 `画一张白底红苹果`。图片会直接显示在对话中。

想试试 Nano Banana 3，可以说 `用 Banana 3 画一张白底红苹果`。每次新生成都可能产生费用。GPT Image 和 Nano Banana 默认由服务器异步处理，工具会保存任务号并取回结果。等待中断时，在原对话里说 **继续查询刚才的任务，不要重新生成**，避免重复扣费。

生成动图时发送 `画一个红色立方体旋转的循环 GIF 动图`。默认使用 2.6 Flare、自动尺寸和 `low` 质量，每次一张；指定 `用 gpt-image-2.6-sunburst` 可换 Sunburst。GIF 只支持文字生成，不接参考图或修图，不批量生成。当前接口不能保证精确帧数、时长或固定像素，工具会报告文件的实际动画信息，详细参数见 [GIF 动图](/images/params#gif)。

<details>
<summary>查看常用说法</summary>

```text
画一张雨后城市街道的人物照片，电影感，自然光影，不要文字和水印。
```

```text
参考当前文件夹里的产品照片，生成一张白底电商主图。
```

```text
把这张图片的背景改成浅灰色，保留主体不变。
```

```text
用 nano-banana-2 按同一个要求生成 3 张图片。
```

</details>

<details>
<summary>查看支持的模型</summary>

| 模型 | 什么时候用 |
| --- | --- |
| `gpt-image-2.6-sunburst` | 终端版默认静态图模型，适用于普通生图、参考图、修图和批量生成，默认 2K |
| `gpt-image-2.6-flare` | 静态图可指定此模型，默认 2K。普通 GIF 默认使用此模型和自动尺寸 |
| `gpt-image-2.5-flare`、`gpt-image-2.5-sunburst` | 上一代静态图模型，明确指定时使用 |
| `grok-imagine-image-2.0` | 按模型指定分辨率与比例。实际尺寸以返回图片为准 |
| `nano-banana-2`、`nano-banana-2.1` | 可传特殊比例，例如 4:1、1:8 |
| `nano-banana-3` | 使用 Gemini 原生异步接口，支持按提示生成图片和编辑参考图 |
| `nano-banana-pro` | 明确指定时使用；上游工具实测为 1024x1024 |

表中列出常用示例，实际可用模型取决于画图分组。要指定模型，请在对话中写明模型名。尺寸和参数看 [生图参数汇总](/images/params)，价格看 [模型价格](/models)。

</details>

<details>
<summary>更新、卸载和文件位置</summary>

终端用户可使用上面的[升级入口](#terminal)。助手用户可在「Codex → 生图工具」中查看内置版本，有新版时点击「一键更新」或「更新生图工具」。如果只需更换密钥，可直接在生图工具页重新接入。

卸载时，使用原生工具的 `uninstall` 子命令。

生成的图片保存在当前项目的 `images` 文件夹；没有打开项目时保存在桌面的 `images` 文件夹。

安装器写入 `$CODEX_HOME` 下这四处；未设置时，Windows 使用 `C:\Users\你的用户名\.codex\`，Mac 和 Linux 使用 `~/.codex/`：

| 位置 | 内容 |
| --- | --- |
| `tools/myautoapi-imagines-tool/` | 工具程序和专门画图 Key |
| `skills/myautoapi-image-video/` | 生图与视频 Skill（从旧版升级时自动迁移） |
| `AGENTS.md` | 追加生图规则，不改动原有内容 |
| `rules/myautoapi-imagines-tool.rules` | 原生工具命令放行规则，在 Codex 启动时加载 |

</details>

<span id="gpt-image-2-6"></span>
<span id="gpt-image-2-5"></span>
<span id="gpt-image-2"></span>

完整模型参数已移至[生图参数汇总](/images/params)。

## 安装或生图失败

| 遇到的问题 | 处理方法 |
| --- | --- |
| 安装器提示 Key 无效，或生图返回鉴权错误 | 核对[画图密钥](#key)，在助手的生图工具页或终端安装入口重新配置 |
| 生图时弹出权限申请，或提示无法联网 | 完全退出 Codex 再重新打开，新建任务后再试 |
| Codex 只回复图片路径，没有显示图片 | 对 Codex 说“把图片直接显示在对话里” |
| 等待中断，无法确定是否生成 | 请先在原对话中继续查询原任务，确认状态后再决定是否重新生成 |
| Banana 3 返回 404，提示缺少 Gemini 路由 | 核对密钥是否属于支持 Gemini 生图的画图分组。仍然报错时将请求编号发给[客服](/contact)，请勿发送密钥 |
| 图片无法保存 | 在 Codex 里打开一个有写入权限的项目文件夹后再试 |

<details>
<summary>不用一键安装：让 Codex 创建 Python 脚本</summary>

脚本和规则只放在当前项目，只对当前项目生效，不安装全局 Skill。把下面整段发给 Codex：

```text
请完整阅读下面两个页面，严格按照操作：
https://docs.myautoapi.com/image-video-group-image.html （“自建脚本规则”）
https://docs.myautoapi.com/images/params.html （各模型接口和参数）

完成以下任务：
1. 在当前文件夹创建一个可运行的单文件生图脚本，文件名为“生成图片.py”。
2. 创建或更新当前项目根目录的 AGENTS.md，保留原有内容，写入“自建脚本规则”中的“项目生图规则”。
3. 除“生成图片.py”和 AGENTS.md 外，不创建其它文件，不自动安装依赖。
4. 为 MyAutoAPI API Key 保留一个明显的配置项，创建完成后只让我填写这个值。
5. 脚本由 Codex 调用，每次接收完整图片描述、模型、数量、规格和可选原图文件，不把图片描述写死。
6. 优先使用用户明确指定的模型和参数，其次沿用已有生图偏好。普通静态图默认使用 gpt-image-2.6-sunburst 和 2K 尺寸。普通 GIF 默认使用 gpt-image-2.6-flare。
7. 多图按张拆成独立的单张请求，每张只发送一次，禁止自动重试或静默更换模型。
   GIF 仅使用两个 2.6 模型，按生图参数汇总的 GIF 请求体发送；使用 output_format=gif、size=auto、quality=low、n=1，不接参考图、不批量生成。帧数与时长不能保证精确生效，以解码后的文件为准。
8. 成功后最终回复用绝对路径 Markdown 图片语法嵌入每张图片，例如 `![生成结果](/absolute/path/image.png)`，不得只回复文件路径或普通链接。失败时显示脱敏错误，不创建空图片。
```

以后在这个项目里直接对 Codex 说“画一张……”即可。

#### 自建脚本规则

1. API Key 填 **专门画图分组** 的 Key。不读取或覆盖 Codex 的 `auth.json`，Key 不写进记录、错误信息或图片目录。
2. 接口、参数和返回图片的读取方法按 [生图参数汇总](/images/params)。
3. 图片保存到当前项目的 `images` 文件夹；没有项目时保存到桌面的 `images` 文件夹。只保留最终图片，不保存请求、响应或摘要文件。
4. 单图向 Codex 返回 `output_file`，多图返回 `output_files`。
5. HTTP 非 2xx、解码失败或保存失败时立即停止，不自动重试、不换模型。

项目生图规则（写入当前项目 `AGENTS.md`）：固定使用本项目的 `生成图片.py`；模型只能从生图参数汇总里选择；每次调用前说明使用的模型；不读取或显示 Key；失败不重试；成功后直接用绝对路径 Markdown 图片语法嵌入所有成功图片，不再调用 `view_image` 重新读取。

</details>
