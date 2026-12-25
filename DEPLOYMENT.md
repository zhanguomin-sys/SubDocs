# 部署到 GitHub 和 Cloudflare Pages

本站使用 VitePress 构建。GitHub 保存源码，Cloudflare Pages 连接仓库并在每次推送到 `main` 后自动发布。

## 1. 本地检查

在仓库根目录运行：

```powershell
npm ci
npm run docs:build
node --test tests/*.test.mjs
```

构建产物位于 `docs/.vitepress/dist`。发布前还要确认以下地址对应的源文件存在：

- `docs/public/install/myautoapi-codex-installer/install.ps1`
- `docs/public/install/myautoapi-codex-installer/install.sh`
- `docs/public/install/myautoapi-codex-installer/restore.ps1` 和 `restore.sh`
- `docs/public/install/myautoapi-codex-installer/catalog/v2/` 下的历史文件（仅用于旧版兼容）
- `docs/public/install/codex-models.ps1`
- `docs/public/install/codex-models.sh`
- `docs/public/install/myautoapi-imagines-tool/install.ps1`
- `docs/public/install/myautoapi-imagines-tool/install.sh`
- `docs/public/install/myautoapi-imagines-tool/releases/v0.15.1/` 及旧版归档
- `docs/public/install/myautoapi-imagines-tool/current/`
- `docs/public/install/myautoapi-imagines-tool/latest.json`
- `docs/public/download/myautoapi-quick-connect-windows-x64.json`
- `docs/public/download/myautoapi-quick-connect-macos-universal2.json`
- 两份清单的 `path` 指向的 EXE 和 ZIP 文件

### 快速开始与接入助手

Windows v1.3.18、macOS v1.3.23 和两条终端命令均由 Codex 自行管理模型发现、缓存和刷新。接入时移除旧的根级 `model_catalog_json` 引用，保留旧文件，不另建模型目录、系统定时任务或后台服务。旧版恢复脚本和已发布的检查程序归档继续保留。

将 `myautoapi-codex-installer/install/` 下的两份安装脚本同步到站点目录。发布时无需构建旧版检查程序。Windows 上用 Windows PowerShell 5.1 和 PowerShell 7 执行 `tests/install-codex-config.test.mjs` 的隔离测试。macOS 和 Linux 上用 `tests/install-codex-native.test.mjs` 检查实际分发的 Shell 脚本。覆盖首次接入、旧列表引用解除、保留缓存和 MCP、重复运行及失败回滚。使用模拟接口和临时用户目录，未使用真实账号请求模型。

发布后核对两个助手的清单、下载文件及以下脚本的 SHA-256。回退时恢复上一版清单、脚本和文档，保留所有历史版本下载。

| 文件 | SHA-256 |
| --- | --- |
| Windows v1.3.18 EXE | `e3e600358b11af963d9fd1a2cd2faf1e22ac1b83e3d294b72bcd179ff7cb714b` |
| macOS v1.3.23 ZIP | `dca4738f00592a1a4512e925959eaea00aa175be4ecec4486884c2f6d1ddd0c5` |
| install.ps1（CRLF） | `26e14ff050c35ea55fccd665306a8d8ee8edd238215ed4af01e1fc0c2c66b8d7` |
| install.ps1（Git 中的 LF） | `01cf6830703b31ece42d5d559dc94d0afdc998efa55175d800392ec3b2698579` |
| install.sh | `efb91733db780a752433dcda86468a8897e8940d5f5eaa47d19fbc0c1e55ba68` |

### 历史模型检查工具（v1 和 v2）

以下记录仅供回退和历史复现使用。已发布的 `catalog/v2/` 文件使用永久缓存，继续保留。

2026-12-21 的历史版本见 [78a465e](https://github.com/zhanguomin-sys/SubDocs/commit/78a465e4cdccc162229fb78927440ed199ec9398)，原生模型合并功能见其父提交 [3243bba](https://github.com/zhanguomin-sys/SubDocs/commit/3243bba550891f1c10ea4ed7f75f30c9e2ef4284)。

| 文件 | SHA-256 |
| --- | --- |
| `catalog-darwin-amd64` | `67ef635f55523e6f25c62c50e9d0b30df48a9b2d59247f01de7274001ee1c529` |
| `catalog-darwin-arm64` | `8faeb59d55e349a88b2a3bee13ecfe40d195eb3658e953347608562c70b4b09b` |
| `catalog-linux-amd64` | `985fee451f6ce693b121b78888108a3be824a8c72620d7469ec337050361671a` |
| `catalog-linux-arm64` | `9f2a71c9daa823ce2e173bc06ec3c5eb6ff2b3988741f76b592e640d7e422df2` |
| `catalog-windows-amd64.exe` | `ff6ad73c910ccc62d5e83c18e8e5dc2c0b10cb0fb87a3986cdcb30e62d698969` |

v2 验证使用模拟升级和本地服务。Windows 两台隔离主机验证了助手接入、命令行接入、重复注册、计划任务执行和恢复。Apple 芯片与 Intel 分别完成了助手和命令行验收。Windows 实机隔离探测返回 15 条原生模型，已包含五个目标模型。站点 Node 测试通过 123 项，按平台跳过 4 项。Windows 专项测试通过 11 项，WSL 安装器通过 113 项。

此前的 v1 验证覆盖了 `npm run docs:build`、根目录 Node 测试（122 项通过、4 项按平台条件跳过）、WSL 安装器集成测试（113 项通过、0 项失败，1 项因缺少 PowerShell 跳过），以及 Windows PowerShell 的 4 项定向测试。Windows 实机上的 Codex 原生模型检查返回 15 条。Intel Mac 的 macOS 15 和 Apple 芯片的 macOS 26 都使用实际发布的 Unix 安装脚本和模型检查程序，在隔离的模拟客户端中完成安装逻辑与 Go 测试。验证记录见 [macOS 15](https://github.com/zhanguomin-sys/SubDocs/actions/runs/50799958972)、[macOS 26](https://github.com/zhanguomin-sys/SubDocs/actions/runs/50800879231) 和 [官网文件比对](https://github.com/zhanguomin-sys/SubDocs/actions/runs/50802385344)。

此前版本的官网快速开始页、四个安装与恢复脚本及五个检查程序都已核对。慢速下载情况下脚本允许最长 10 分钟，并在检查工具下载或校验失败时保持 Codex 配置不变。macOS 自动化测试使用模拟客户端，涵盖脚本和模型合并行为，不能替代用户 Mac 上用真实 API Key 完成首次安装和请求的验收。

### 本地构建来源和验证范围

Windows 助手 v1.3.18 使用已验证的 x64 EXE，内置生图工具 v0.15.1。Windows 原生隔离测试先使用 v0.9.11 的安装目录和 v0.15.0 复现冲突，再升级到 v0.15.1，模拟网站回传，检查全自动导入、再次导入、程序和 Skill、测试密钥、偏好和任务记录。两端都按内置版本判断是否升级，并覆盖不降级、失败重试和升级后版本核实。

macOS 助手 v1.3.23 对应本地提交 `0eb4631`，内置生图工具 v0.15.1，私有仓库 Actions 运行 `51738042172` 在 Apple 芯片和 Intel Mac 上分别验证了同一份 ZIP 和 DMG，含原生启动、窗口、WebKit、签名、内置工具安装修复和快速开始 Shell 测试。分发的 ZIP 直接取自该次运行产物。站点提供含首次打开说明的通用 ZIP。DMG 超出 [Cloudflare Pages 的 25 MiB 单文件上限](https://developers.cloudflare.com/pages/platform/limits/)，不放入站点。内测版使用临时签名，尚未通过 Apple 公证。本条说的是接入助手的 Mac 构建范围。不要把接入助手的启动验证当作生图工具终端入口的验收。

macOS 接入助手必须使用仓库工作流指定的 Go 1.25.0 构建。`.github/workflows/mac-quick-connect.yml` 和通用版工作流均通过 `actions/setup-go@v6` 固定 `go-version: '1.25.0'`。本地复现时也要使用 Go 1.25.0，并设置 `GOTOOLCHAIN=local`、`GOENV=off` 和 `GOWORK=off`。不要用其他 Go 版本生成 Universal 2 包，否则可能产生不同的 Mach-O 系统版本标记、签名输入或校验摘要。

终端 v0.15.1 和两款助手共用 Mac 助手提交 `0eb4631` 的 `image-source/`。构建脚本 `myautoapi-imagines-tool/release/build_async.py` 接收对应的 Mac 助手源码目录和带同名 JSON 的应用 ZIP。不要覆盖 v0.15.0 或更早的版本目录。

旧版 Skill 迁移应覆盖清单完整、仅剩旧目录、内容修改、新旧目录并存、拒绝迁移链接或不明来源、备份失败回滚，以及重复运行只备份一次。

先核验主站的异步修图接口，再发布工具和助手。连续修图时只引用同一用户和密钥下的有效成品。验证时应覆盖三轮连续编辑、文件变动、过期、密钥变动、蒙版、多图顺序及服务端拒绝后不自动重试。普通静态图默认使用 `gpt-image-2.6-sunburst` 和 2K，普通 GIF 和用户偏好保持原样。

Windows 和 Linux x64 使用 Go 1.25.0 构建。两个 Mac 程序直接提取已经签名的 Mach-O 架构分片，校验应用包、内嵌程序和各分片签名。构建入口输出版本归档、`current/`、摘要和 `latest.json`。安装脚本需另行核对版本和所有平台的摘要，同步维护 `release/` 和 `docs/public/install/myautoapi-imagines-tool/` 两处脚本。现存 v0.9.11 源码和旧版应用构建工具只用于历史复现。

Node 测试核对命令、更新清单、旧版归档和安装交互。Windows 与 Linux 应分别执行两份 `image-tool-bootstrap-*.test.mjs`。Linux 另有 `tests/image-tool-native-update-local.test.py` 和 `tests/image-tool-async-local.test.py`，前者检查升级、重装和迁移，后者用本地 HTTPS 模拟 GPT Image 和 Gemini 的受理、查询中断和原任务恢复。两者均使用临时目录与模拟数据。

若需退回旧版，恢复原来的入口、对应清单、页面和 `current/`，保留已发布的版本归档，避免已缓存的安装器失去下载目标。已安装客户端不会因此自动降级。

## 2. 上传 GitHub

使用仓库：<https://github.com/zhanguomin-sys/SubDocs>。首次上传使用清理后的发布副本，保留原项目和备份，避免把旧提交历史中的过期安装包、旧品牌截图一起上传。

后续在发布副本目录更新并推送：

```powershell
Set-Location D:\Downloads\subdocs-publish
git add -A
git commit -m "更新 MyAutoAPI 文档"
git push origin main
```

在另一台电脑编辑时，先克隆仓库：

```powershell
git clone https://github.com/zhanguomin-sys/SubDocs.git
Set-Location SubDocs
npm ci
npm run docs:build
```

## 3. 创建 Cloudflare Pages 项目

1. 登录 Cloudflare，进入 **Workers & Pages**。
2. 点击 **Create application**，选择 **Pages** 和 **Import an existing Git repository**。
3. 连接 GitHub，选择 `zhanguomin-sys/SubDocs` 仓库。
4. 生产分支填写 `main`。
5. Framework preset 选择 `VitePress`；没有该选项时选择 `None`。
6. Build command 填写 `npm run docs:build`。
7. Build output directory 填写 `docs/.vitepress/dist`。
8. Root directory 留空。
9. 添加环境变量 `NODE_VERSION=22`。
10. 点击 **Save and Deploy**，等待首次构建完成。

## 4. 绑定文档域名

1. 打开 Pages 项目的 **Custom domains**。
2. 点击 **Set up a custom domain**。
3. 输入 `docs.myautoapi.com` 并确认。
4. 当前 `docs` 已有指向服务器的 A 记录。删除这条 `docs` A 记录，再让 Pages 自动创建并接管 `docs.myautoapi.com` 的 DNS 记录。
5. 等待证书状态变为 Active，再打开 `https://docs.myautoapi.com`。

`canvas.myautoapi.com` 是独立的无限画布服务，继续保留当前指向服务器的 A 记录。本次 Pages 项目只绑定 `docs.myautoapi.com`，不要删除或修改 `canvas` 记录。

## 5. 上线后验证

依次检查：

```text
https://docs.myautoapi.com/
https://docs.myautoapi.com/install/myautoapi-codex-installer/install.ps1
https://docs.myautoapi.com/install/myautoapi-codex-installer/install.sh
https://docs.myautoapi.com/install/codex-models.ps1
https://docs.myautoapi.com/install/codex-models.sh
https://docs.myautoapi.com/install/myautoapi-imagines-tool/install.ps1
https://docs.myautoapi.com/install/myautoapi-imagines-tool/install.sh
https://docs.myautoapi.com/install/myautoapi-imagines-tool/latest.json
https://docs.myautoapi.com/quick-connect
https://docs.myautoapi.com/download/myautoapi-quick-connect-windows-x64.json
https://docs.myautoapi.com/download/myautoapi-quick-connect-macos-universal2.json
```

安装脚本必须直接显示纯文本，`latest.json` 必须返回有效 JSON，四个平台的 `current/` 制品必须可以下载且与公开清单的大小和 SHA-256 一致。安装入口和更新清单应及时获取新内容，避免缓存旧哈希与新程序不一致；安装脚本、清单、`current/` 文件及对应校验文件必须作为同一次发布上线。之后每次推送到 `main`，Cloudflare Pages 会自动重新构建并发布。

官方操作参考：[VitePress 部署](https://developers.cloudflare.com/pages/framework-guides/deploy-a-vitepress-site/)、[自定义域名](https://developers.cloudflare.com/pages/configuration/custom-domains/)。
