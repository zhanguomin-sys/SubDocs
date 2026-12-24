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

**升级客户端后还要再接入吗？** 通常不用。通过新版助手或上面的命令接入一次后，Codex 会自行管理和刷新模型列表。接入工具不创建系统定时任务，也不会下载额外的模型检查工具。

升级后如果没看到新模型，先完全退出并重新打开 Codex。客户端版本和服务端决定显示哪些模型，能否调用还取决于密钥分组。

<details>
<summary>脚本会修改什么？</summary>

脚本会检查密钥，尝试关闭客户端，备份原配置，再写入 MyAutoAPI 接口和登录设置。默认模型为 `gpt-6.2-sol`，推理强度为 `xhigh`。Windows 还会保存当前用户的 `MYAUTOAPI_CODEX_KEY`，供助手和旧会话使用。

如果之前使用旧版固定列表或自定义列表，用新版重新接入一次即可解除列表引用。脚本保留原列表文件和 Codex 的模型缓存。需要国产模型时，可在接入后[重新导入国产模型](/codex-models)。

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
