---
title: 快速开始
description: 在 Windows、macOS 或 Linux 上把 Codex 接入 MyAutoAPI。可用助手同时接入对话和生图，也可单独配置。
---

# 快速开始

Windows 和 macOS 用户可以用接入助手一次配好对话和生图。Linux、WSL 或习惯使用命令行的用户，请跳到[终端接入](#terminal)。

## 用接入助手配置 Codex {#assistant}

1. [安装并打开 Codex](/codex/#安装-codex)，确认 MyAutoAPI 账号有可用余额。接入时可能会关闭 Codex 或 ChatGPT，请先保存工作。
2. [下载接入助手](/quick-connect)，选 **Codex → 全自动导入**。浏览器提示登录时，登录 MyAutoAPI 并保持助手开启。
3. 等助手显示 Codex 和生图工具的结果。重新打开 Codex，新建任务，发送 `测试`，能收到回复就完成了。

已导入生图工具的用户可以直接[试着生成第一张图](/image-video-group-image#try)。如果只有生图工具接入失败，按[安装生图工具](/image-video-group-image)单独处理即可。

- Mac 上双击助手打不开？请看[首次打开说明](/quick-connect#mac-open)。
- 只需要对话、想指定 GPT 分组，或想接入 Claude 和 Antigravity？请看[接入助手的使用说明](/quick-connect#auto)。

## 终端接入 {#terminal}

这条路径只配置 Codex 对话。已用助手完成接入的用户可以跳过。

<span id="_1-创建本中转站的-api-密钥"></span>

### 1. 准备 API 密钥 {#key}

打开[网站密钥页](https://myautoapi.com/keys)，复制可用的 GPT 分组密钥。如果还没有，点击 **创建密钥**，填写名称，选择对应 GPT 分组后创建。其他客户端请按各自教程选择分组。只在本机提示输入时粘贴密钥，勿发到对话或群聊。

<details>
<summary>查看创建和复制截图</summary>

<a class="doc-image-link" href="/images/quick-start/create-api-key-1.jpg" target="_blank" rel="noopener">
  <img src="/images/quick-start/create-api-key-1.jpg" alt="进入 API 密钥页面并点击创建密钥">
</a>

<a class="doc-image-link" href="/images/quick-start/create-api-key-2.jpg" target="_blank" rel="noopener">
  <img src="/images/quick-start/create-api-key-2.jpg" alt="填写密钥名称并选择正确分组">
</a>

<a class="doc-image-link" href="/images/quick-start/create-api-key-3.jpg" target="_blank" rel="noopener">
  <img src="/images/quick-start/create-api-key-3.jpg" alt="在 API 密钥列表中复制 API Key">
</a>

</details>

<span id="_2-打开-powershell-运行脚本"></span>

### 2. 运行对应系统的安装脚本

先安装 Codex，并保存正在进行的工作。Windows 按 `Win + X` 打开 PowerShell，macOS 和 Linux 打开终端。选择对应系统后复制命令，看到提示时粘贴 GPT 分组密钥并按回车。

::: code-group

```powershell [Windows]
irm https://docs.myautoapi.com/install/myautoapi-codex-installer/install.ps1 | iex
```

```bash [macOS / Linux]
curl -fsSL https://docs.myautoapi.com/install/myautoapi-codex-installer/install.sh | bash
```

:::

**升级客户端后还要再接入吗？** Windows 和 macOS 用户通过新版助手或上方命令接入后，确认已启用模型自动检查，以后升级客户端就无需再运行命令或打开助手。旧版用户需用新版重新接入一次。

- 登录系统后，每 15 分钟检查一次本机客户端。发现更新时，保留新版自带的模型，只补齐缺失项。目标模型齐全后，直接使用原生列表。
- 如果客户端已经打开，检查完成后可能需要重启才能看到新模型。客户端展示的模型能否调用，还取决于密钥分组。
- 电脑休眠、系统禁用定时任务或使用自定义模型列表时，自动刷新可能暂停。Linux 用户升级后如需刷新合并列表，请重新运行命令。

<details>
<summary>脚本会修改什么？</summary>

脚本会下载并校验约 3 MB 的模型检查工具，在隔离目录读取本机 Codex 的内置模型。工具提供 Windows x64、macOS 12 及以上（Apple 芯片和 Intel）、Linux x64 和 ARM64 版本。读取失败时会停止，保留原配置。检查通过后，脚本会尝试关闭客户端，备份原配置，再写入 MyAutoAPI 接口、模型和登录设置。Windows 还会保存当前用户的 `MYAUTOAPI_CODEX_KEY`，供助手读取。

Windows 使用当前用户的任务计划程序，macOS 使用当前用户的 LaunchAgent。检查程序保存在 `~/.codex/myautoapi-model-refresh`，检查结束后退出。定时检查不读取登录文件，也不会关闭客户端。使用新版助手或还原脚本恢复官方登录时会移除该任务。

默认模型为 `gpt-6.2-sol`，推理强度为 `xhigh`。脚本只检查并补齐 `gpt-6.1-terra`、`gpt-6.1-sol`、`gpt-6.2-sol`、`gpt-6.2-astra` 和 `gpt-6.3-astra`。补入的 GPT-6.3-Astra 排在列表首位，客户端支持时会包含 Persistent 选项。已内置的模型保留原有顺序和设置。

重新接入会解除旧版固定列表和自定义列表的引用，原列表文件保留。之前导入过国产模型的用户如需继续使用，可在接入后[重新导入国产模型](/codex-models)。

</details>

<span id="_3-重新打开-codex"></span>

### 3. 重新打开 Codex

新建任务并发送 `测试`。需要在对话中生成或修改图片时，再[单独安装生图工具](/image-video-group-image#terminal)。

<span id="_4-查看模型价格"></span>

## 接入后

<span id="安装生图工具"></span>
<span id="不用脚本的方式"></span>

查看[模型价格](/models)了解费率和分组，扣费以后台使用记录为准。也可以选择 [CC Switch 接入](/codex-cc-switch)或[手动配置](/codex/manual-config)。

<span id="运行脚本时遇到问题"></span>

| 遇到的问题 | 怎么处理 |
| --- | --- |
| 无法下载脚本或检测不到 Codex | 先确认网络和[客户端安装](/codex/)，也可用[接入助手](/quick-connect) |
| 旧会话提示 `Model provider unavailable`，提到 `myautoapi` | 使用原接入方式重新导入，完全退出 Codex 后再打开旧会话 |
| 提示 `INSUFFICIENT_BALANCE` 或 `Insufficient account balance` | 检查账号余额和使用的密钥分组 |
| 没有自动退出，或接入后仍不能回复 | 完全退出客户端再新建任务。仍有错误时查看[报错与踩坑](/errors/) |

<details>
<summary>移除中转配置，恢复官方账号登录</summary>

Windows 打开 PowerShell，运行：

```powershell
irm https://docs.myautoapi.com/install/myautoapi-codex-installer/restore.ps1 | iex
```

macOS / Linux 打开终端，运行：

```bash
curl -fsSL https://docs.myautoapi.com/install/myautoapi-codex-installer/restore.sh | bash
```

这会清空登录凭据并移除 `config.toml` 中的模型端点配置，保留 MCP 和其他配置。完成后彻底退出 Codex，重新打开并使用官方账号登录。

</details>
