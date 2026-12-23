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
- `docs/public/install/myautoapi-codex-installer/catalog/v1/` 下的五个模型检查程序
- `docs/public/install/codex-models.ps1`
- `docs/public/install/codex-models.sh`
- `docs/public/install/myautoapi-imagines-tool/install.ps1`
- `docs/public/install/myautoapi-imagines-tool/install.sh`
- `docs/public/install/myautoapi-imagines-tool/releases/v0.13.1/` 及旧版归档
- `docs/public/install/myautoapi-imagines-tool/current/`
- `docs/public/install/myautoapi-imagines-tool/latest.json`
- `docs/public/download/myautoapi-quick-connect-windows-x64.json`
- `docs/public/download/myautoapi-quick-connect-macos-universal2.json`
- 两份清单的 `path` 指向的 EXE 和 ZIP 文件

### 快速开始的模型检查工具

在 `myautoapi-codex-installer` 目录使用 Go 1.25.0，运行 `go test ./...` 和 `python3 catalog/build.py`。构建脚本将五个可执行文件写入站点的版本目录，并同步安装脚本及其 SHA-256。恢复脚本需另行同步。构建输入包括 `install/models.json` 中的补充模型定义。

版本目录使用永久缓存。更改工具时，先递增 `catalog/build.py` 的 `VERSION`，同步 `docs/public/_headers` 和测试中的版本路径，保留已发布目录。在仓库根目录运行 `node --test tests/install-codex-native.test.mjs` 可用模拟客户端和真实检查程序验证当前 Unix 平台的安装、升级与回滚。发布后核对四个脚本内容和五个下载文件的 SHA-256。回滚时恢复之前的脚本与文档，保留已发布的版本目录供仍持有旧脚本的客户端使用。

### 最近一次快速开始更新交接

截至 2026-12-21，快速开始与 Codex 命令安装脚本的生产部署提交为 [78a465e](https://github.com/zhanguomin-sys/SubDocs/commit/78a465e4cdccc162229fb78927440ed199ec9398)，原生模型合并功能见其父提交 [3243bba](https://github.com/zhanguomin-sys/SubDocs/commit/3243bba550891f1c10ea4ed7f75f30c9e2ef4284)。

模型检查工具固定在 `catalog/v1/`。安装脚本校验下表中的 SHA-256。该目录使用永久缓存，发布后保留。

| 文件 | SHA-256 |
| --- | --- |
| `catalog-darwin-amd64` | `e5c9e635de2453e8ba3c1a4bbb5413394193f1a58f28630173d479eff51adb20` |
| `catalog-darwin-arm64` | `4b77109e8ea31f4431de81af336fc9bec3ef30da1e6a64b8908b331d0dffe0fd` |
| `catalog-linux-amd64` | `8e103dba5bbab446fdfcd95fa928bde125ed112872e8c353b5d948379f978799` |
| `catalog-linux-arm64` | `dda066b3eed3356e2b47690d3b5a59f77e65b921c5d26633831e19d1a7e2d27d` |
| `catalog-windows-amd64.exe` | `c9045a33db1ec07a6539516094acc66770b4edc8ef9196e94511f7395889c49a` |

本次验证覆盖了 `npm run docs:build`、根目录 Node 测试（122 项通过、4 项按平台条件跳过）、WSL 安装器集成测试（113 项通过、0 项失败，1 项因缺少 PowerShell 跳过），以及 Windows PowerShell 的 4 项定向测试。Windows 实机上的 Codex 原生模型检查返回 15 条。Intel Mac 的 macOS 15 和 Apple 芯片的 macOS 26 都使用实际发布的 Unix 安装脚本和模型检查程序，在隔离的模拟客户端中完成安装逻辑与 Go 测试。验证记录见 [macOS 15](https://github.com/zhanguomin-sys/SubDocs/actions/runs/50799958972)、[macOS 26](https://github.com/zhanguomin-sys/SubDocs/actions/runs/50800879231) 和 [官网文件比对](https://github.com/zhanguomin-sys/SubDocs/actions/runs/50802385344)。

官网快速开始页、四个安装与恢复脚本及五个检查程序都已核对。慢速下载情况下脚本允许最长 10 分钟，并在检查工具下载或校验失败时保持 Codex 配置不变。macOS 自动化测试使用模拟客户端，涵盖脚本和模型合并行为，不能替代用户 Mac 上用真实 API Key 完成首次安装和请求的验收。

### 本地构建来源和验证范围

Windows 助手 v1.3.12 使用已验证的 x64 EXE，内置生图工具 v0.12.1。

macOS 助手 v1.3.18 对应本地提交 `80f3094`，内置生图工具 v0.13.1，已通过 [Intel 与 Apple 芯片启动验证](https://github.com/zhanguomin-sys/myautoapi-quick-connect-macos/actions/runs/50722920653)。站点提供含首次打开说明的通用 ZIP。DMG 超出 [Cloudflare Pages 的 25 MiB 单文件上限](https://developers.cloudflare.com/pages/platform/limits/)，不放入站点。内测版使用临时签名，尚未通过 Apple 公证。本条说的是独立生图工具命令行的 Mac 实测范围。不要把接入助手的启动验证当作生图工具终端入口的验收。

终端 v0.13.1 使用与 Mac 助手 v1.3.18 相同的独立 Go 源码。构建入口为 `myautoapi-imagines-tool/release/build_async.py`。两个位置参数分别是已验证的 Mac 助手源码目录，以及带同名 JSON 的应用 ZIP。源码对应本地提交 `80f3094`，源码归档 `MyAutoAPI-macOS-v1.3.18-source.zip` 的 SHA-256 为 `96f6cd717b262ae28b5d488de14861c194366bac1ef5af3b9b53d1e198b42d16`。源码归档单独保留，不放入站点下载目录。

v0.13.1 的原生程序、安装规则和 Skill 统一将普通静态图默认模型改为 `gpt-image-2.6-sunburst`，默认 2K，保留异步提交、显式模型和普通 GIF 的原有行为。从 v0.13.0 升级时，检查旧版托管规则已替换，用户偏好仍保留。不要覆盖 v0.13.0 的版本目录。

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
