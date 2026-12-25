---
title: 接入助手
description: 下载 MyAutoAPI 接入助手，使用 Windows 或 macOS 配置 Codex、生图工具、Claude 和 Antigravity。
---

<script setup>
import AssistantDownloads from './.vitepress/theme/components/AssistantDownloads.vue'
</script>

# 接入助手

选择电脑系统，下载 MyAutoAPI 接入助手。一个助手就能配置 Codex、生图工具、Claude 和 Antigravity。

<AssistantDownloads />

**Windows** 直接打开 EXE，无需安装。若窗口无法显示，请检查 Microsoft Edge WebView2 是否可用。

**macOS** 在 Mac 上用访达双击解压 ZIP，将 `MyAutoAPI中转快速接入助手.app` 拖到「应用程序」文件夹，再从那里打开。Intel 和 Apple 芯片共用同一个安装包。

macOS 内测版使用临时签名，尚未通过 Apple 公证。若双击后打不开，请看[首次打开说明](#mac-open)，或直接阅读解压后应用旁的 `如无法双击打开，请查看《使用说明》.txt`。

<span id="codex-和-claude"></span>
<span id="claude-桌面版"></span>

## 全自动导入 {#auto}

1. 先安装要接入的客户端并保存工作。接入时助手可能会关闭客户端。
2. 在助手顶部选择对应页签，点击 **全自动导入**。点击后立即开始，只需操作一次。
3. 如果浏览器提示登录，请登录自己的 MyAutoAPI 账号。保持助手开启，等它显示每一项的结果。
4. 完全退出并重新打开客户端，新建对话发送 `测试`。收到回复就可以使用了。

**生图工具更新**　两款助手都内置[生图工具 v0.15.1](/image-video-group-image)，连续修图时可复用服务器上的有效成品。用过旧版助手的用户，下载新版后点击 **Codex → 全自动导入**，助手会把旧版生图工具升级到内置版本，保留个人偏好和任务记录。已有相同或更高版本时会跳过安装。若只有生图工具升级失败，可单独重试这一项。

若旧版生图工具留下了修改过的文件，助手会在确认来源后[自动备份旧文件夹](/image-video-group-image)，无需手动删除。

**Codex 模型更新**　使用 Windows v1.3.18 或 macOS v1.3.23 接入后，模型列表由 Codex 自行管理和刷新。助手不创建系统定时任务，也不写入固定模型列表。以后升级客户端通常无需再次打开助手。

| 所选页签 | 本次导入的内容 |
| --- | --- |
| **Codex** | 同时接入 Codex 和生图工具。已经配置过的项目也会重新导入 |
| **Claude** | Windows 支持 Claude Code 和 Claude 桌面版。macOS 自动配置 Claude Code，桌面版请看[配置指引](./claude/desktop#claude-desktop-gateway) |
| **Antigravity** | 仅接入 Antigravity，完成后重新打开应用 |

<details>
<summary>查看 Windows 助手界面</summary>

![Windows 接入助手的 Codex 页签、全自动导入按钮与生图工具入口](/images/quick-start/assistant-windows.png)

</details>

网站会优先复用对应分组的可用密钥，找不到可用密钥时才会尝试创建。想自己指定分组，可在[网站密钥页](https://myautoapi.com/keys)复制相应的密钥，再回到对应页签粘贴并点击 **一键接入**。只接入 Codex 对话时，请使用 GPT 分组密钥。

<span id="安装绘图模型和导入国产模型"></span>

## 单独安装生图工具 {#image}

已有 Codex 配置且只想添加生图功能，可以在 **Codex → 生图工具** 中粘贴画图分组密钥。Windows 点击 **一键导入生图工具**，macOS 点击 **安装生图工具**。完成后重启 Codex 并新建任务。详见[安装生图工具](./image-video-group-image)。

## macOS 首次打开 {#mac-open}

如果系统提示「无法验证开发者」或「无法检查应用」，请先点「完成」。仅在确认下载来源可信且文件未被篡改后，按以下步骤操作。

1. 打开苹果菜单，选择「系统设置 → 隐私与安全性」。macOS 12 请选「系统偏好设置 → 安全性与隐私 → 通用」。
2. 找到与本助手对应的提示，点「仍要打开」，按系统提示确认。
3. 如果助手没有自动启动，回到「应用程序」再次双击打开。

如果系统提示应用「已损坏」或「会损坏电脑」，请停止安装，核对下载来源并查看 [Apple 的安全说明](https://support.apple.com/zh-cn/102445)。也可以改用[终端接入](./quick-start#terminal)或 [CC Switch](./codex-cc-switch)，无需关闭系统安全保护。

<span id="简体中文与更新"></span>

## 常见问题 {#help}

- **未检测到客户端**　点击「官网下载」，也可以点「QQ群下载」后在群文件中查找。先确认目标客户端支持你的系统和芯片。
- **只成功了一项**　使用助手里的重试入口处理未完成的项目。Codex 已能对话时，也可以只打开「生图工具」处理画图密钥。
- **模型无法使用**　请检查余额和密钥分组，再查看[常见报错](./errors/)。
- **切换中文**　在 Codex 页点击「一键中文化」。操作会关闭客户端，不需要 API 密钥。macOS 需要 Python 3.9 或更高版本。详见[语言设置](./codex-chinese)。
- **更新助手**　Windows 可点击右上角「检查更新」。macOS 请退出旧助手，在本页下载新版，解压后替换「应用程序」里的旧版。若迁移到 Intel Mac 后旧生图工具显示「需修复」，请在「生图工具」里点击「修复生图工具」。
- **Codex 只显示几个模型**　先更新并完全退出客户端，再重新打开。可见模型取决于客户端版本和服务端。之前使用固定或自定义列表的用户可用新版重新接入一次，解除列表引用并保留原文件。
- **恢复官方登录**　在 Codex 页点击「恢复官方登录」，完成后重新打开 Codex 并登录官方账号。
