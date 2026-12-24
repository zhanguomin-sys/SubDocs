# MyAutoAPI 文档站

MyAutoAPI 中转站的接入教程与工具下载站，使用 VitePress 构建。

当前工作树包含 [Windows 和 macOS 接入助手](docs/quick-connect.md)与[异步生图工具](docs/image-video-group-image.md)。线上版本以公开清单为准。历史同步见[同步记录](UPSTREAM-SYNC.md)。

- 文档：<https://docs.myautoapi.com>
- 中转站：<https://myautoapi.com>
- API：<https://api.myautoapi.com>
- 无限画布：<https://canvas.myautoapi.com>

## 本地预览

```bash
npm ci
npm run docs:dev
```

## 构建发布

```bash
npm run docs:build
```

Cloudflare Pages 的构建命令为 `npm run docs:build`，产物目录为 `docs/.vitepress/dist`，Node.js 使用 22。

完整操作见 [DEPLOYMENT.md](DEPLOYMENT.md)。

## 子项目与下载文件

| 子项目 | 维护目录 | 随文档站发布的文件 |
| --- | --- | --- |
| Codex 一键配置 | `myautoapi-codex-installer/` | `docs/public/install/myautoapi-codex-installer/` |
| Codex 国产模型导入 | `myautoapi-codex-installer/codex-domestic-models/` | `docs/public/install/codex-models.ps1`、`codex-models.sh` |
| 终端生图工具 v0.15.0 | `myautoapi-imagines-tool/release/` | `docs/public/install/myautoapi-imagines-tool/` |
| 接入助手 | Windows x64 v1.3.16、macOS Universal 2 v1.3.21 内测 | `docs/public/download/` |

终端版覆盖 Windows x64、Linux x64 和两种 Mac 架构。稳定安装入口、版本清单和 `current/` 需与新版本归档一起更新。助手下载卡片从各自 JSON 清单读取版本、文件名和大小。具体来源、验证和回退见[发布说明](DEPLOYMENT.md)。
