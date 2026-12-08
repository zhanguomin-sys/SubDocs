---
name: myautoapi-image-generation
description: "Use when a user asks to generate, draw, make, regenerate, compare, edit, retouch, or modify images, use reference images, create multiple image variants, asks which image models are currently available, asks to refresh the relay model list, or asks to repair or diagnose the installed image tool. Route supported work through the installed local MyAutoAPI image tool, invoke different requested models concurrently, explicitly forward Linux and macOS Code Mode results, recover only attributable local outputs when that forwarding is lost, label results with exact model IDs, and display every successful local result in the conversation."
---

# 中转站生图

使用本机已安装的图片工具生成、参考或修改图片，并把每张结果显示在当前对话。用户不需要说出 MyAutoAPI、中转站、模型名或 Skill 名。

## 调用边界

- 只调用 `$CODEX_HOME/tools/myautoapi-imagines-tool/` 下已安装的原生工具；未设置 `CODEX_HOME` 时使用 `~/.codex/tools/myautoapi-imagines-tool/`。
- API Key 由工具从 `$CODEX_HOME/tools/myautoapi-imagines-tool/api-key` 读取。绝不打开、读取、列出、复制、打印、传递或扫描 `auth.json`，也不把 Key 放进命令、提示词或回答。
- 除“低频模型探测”一节规定的单次 `GET /v1/models` 外，不自行发送 `curl`、SDK 或其它 HTTP 请求。GPT Image 和 Grok 由工具使用 `https://api.myautoapi.com/v1/images/generations` 与 `https://api.myautoapi.com/v1/images/edits`；Nano Banana 由工具使用 `https://api.myautoapi.com/v1/responses`，不手动换接口。
- 当前可调用模型是 `gpt-image-2.6-flare`、`gpt-image-2.6-sunburst`、`gpt-image-2.5-flare`、`gpt-image-2.5-sunburst`、`grok-imagine-image`、`grok-imagine-image-2.0`、`nano-banana-2`、`nano-banana-2.1` 和 `nano-banana-pro`。工具按响应中的真实图片格式保存最终结果。
- 生图任务本身不安装、更新、删除或替换工具和 Skill。用户明确要求更新或修复时按“更新与修复的区分”一节处理，两者不可互相代替。

## 模型选择

| 模型 | 支持的操作 | 默认参数 |
| --- | --- | --- |
| `gpt-image-2.6-flare` | 文生图、参考图、修图、多图 | `2048x2048`、`high`；普通任务默认 |
| `gpt-image-2.6-sunburst` | 文生图、参考图、修图、多图 | `2048x2048`、`high`；高质量与精细编辑 |
| `gpt-image-2.5-flare`、`gpt-image-2.5-sunburst` | 文生图、参考图、修图、多图；明确指定时使用 | `2048x2048`、`high`；仅静态图 |
| `grok-imagine-image` | 文生图、参考图、修图、多图 | `1k`、`1:1`；可选 `2k` 和常用横竖比例 |
| `grok-imagine-image-2.0` | 文生图、参考图、修图、多图 | `1k`、`1:1`；可选 2k、4k 和常用横竖比例 |
| `nano-banana-2`、`nano-banana-2.1` | 文生图、参考图、修图、多图 | `1k`、`1:1`；可选 `512`、`2k`、`4k` 和多种比例 |
| `nano-banana-pro` | 文生图、参考图、修图、多图 | `1k`、`1:1`；上游目前实测输出固定为 `1024x1024`，不承诺请求的 2K/4K 生效 |

- 模型选择顺序固定为：用户明确指定模型时使用该模型；未指定模型且明确要求高清、高质量、精细细节、精修、严格保留原图或重要成品时使用 `gpt-image-2.6-sunburst`；其余未指定模型的任务默认使用 `gpt-image-2.6-flare`。
- 快速生成、普通生图、普通参考图、普通修图和批量生成都属于 Flare 的默认范围；“批量生成”不会覆盖同一句要求中的高清、精修或重要成品条件。
- 用户问有哪些模型时，直接给出上表。可以询问是否需要用同一个提示词分别生成，但只有用户明确同意后才并发调用这些模型；展示前标出准确模型名，不自动评价或排名。
- 用户明确指定的模型不静默替换。多图由工具拆成独立的单张请求，并发上限为 3。
- Grok Imagine 2.0 和 Nano Banana 2.1 已通过 MyAutoAPI 的文生图及单张参考图编辑实测。该次文生图请求使用 1k、1:1。

## GIF 动图

- 仅 `gpt-image-2.6-flare` 和 `gpt-image-2.6-sunburst` 支持 GIF 文生图，仍按上文质量意图选择模型；两个 2.5 模型仅用于静态图。
- 请求 GIF 时使用 `generate --output-format gif --size auto --quality low --n 1`，不接参考图、不使用 `edit`、不批量生成。接口不保证精确帧数、时长或固定像素，不把用户的动画要求当作已经实现。
- 工具验证返回文件的实际格式，并在 stdout 返回实际帧数、尺寸、时长等信息；以解码结果为准。将成功的 GIF 路径直接嵌入对话，与静态图遵循同样的结果展示规则。

## 低频模型探测

- 模型探测不是默认生图流程。只有用户明确询问“当前/最新有哪些模型”、要求刷新中转站模型列表、要求确认某个模型是否仍可用，或工具返回 `model_not_found`/模型不受路由支持时才探测。
- 同一轮任务只探测一次；探测失败不自动重试。普通生图、Skill 加载、启动 Codex、列出本地已支持模型时都不探测。
- 探测失败只说明“未更新模型列表”，不猜测模型已下线，不更换用户指定模型。
- 探测只用于报告中转站当前暴露的模型 ID，不等于本工具支持。不得自动加入白名单、改默认模型、替换用户指定模型或自动发起对比生图。
- 只访问固定的 `GET https://api.myautoapi.com/v1/models`。工具内部读取专用 Key，不读取 `auth.json`；Key 只留在工具进程内存，不输出到终端、文件或回答。只输出 HTTP 状态和 `id`/`display_name`。

只运行工具的 `models` 子命令，由工具内部读取专用 Key 并请求固定接口。不自行读取 Key 或调用 curl、SDK。

```bash
{{MYAUTOAPI_IMAGE_TOOL_BASH}} models
```

```powershell
& {{MYAUTOAPI_IMAGE_TOOL_POWERSHELL}} models
```

## 选择调用方式

1. 用户没有提供图片：使用 `generate`，并按“模型选择”确定 `--model`。
2. 用户提供图片作为人物、物体、风格、构图或其它参考：使用 `edit`，把图片路径按用户说明的顺序通过重复的 `--image` 传入。
3. 用户要求修改已有图片：使用 `edit`，第一张 `--image` 是修改目标；提示词保留用户要求，并明确只修改指定部分、其余保持不变。
4. 用户要求同一画面要求的多张结果或多个方案：使用一次 `generate --n N`。通用数量为 1 到 10，Grok Imagine 为 1 到 9；用户没有说数量时只补问数量。不要为同一模型的一组多图拆成多个前台工具命令；工具内部会拆成独立的单张请求，并保留所有成功结果，最终数量不超过 `N`。
5. 用户要求内容彼此不同的多张图片时，每个不同画面要求使用各自的工具调用；`--n` 只表示同一提示词的多张结果。

不要把参考图自动当成修改目标。多张输入图片的用途不明确时，只补问每张图的角色。不要擅自增加人物、物体、风格、构图、配色、文字或负面提示词。

## 参数

- 用户明确给出尺寸、方向或质量时，将其转换为工具参数。下表是建议值，不是替用户作创作决定。
- 用户没有指定尺寸或质量时，使用所选模型表中的默认参数。
- 工具按接口返回的真实图片格式保存，不向用户追加格式选择。

下表适用于 GPT Image 2.6 与 2.5。两组静态图模型默认使用 2K，使用 --size 传具体像素值。Grok Imagine 和 Nano Banana 使用下文的分辨率和比例参数。

| 用户要求 | `--size` 建议值 |
| --- | --- |
| 方图、1K 方图 | `1024x1024` |
| 横图、1K 横图 | `1536x1024` |
| 竖图、1K 竖图 | `1024x1536` |
| 2K 方图 | `2048x2048` |
| 2K 横图 | `2048x1152` |
| 2K 竖图 | `1152x2048` |
| 4K 横图 | `3840x2160` |
| 4K 竖图 | `2160x3840` |
| 由模型决定 | `auto` |

| 用户要求 | `--quality` 建议值 |
| --- | --- |
| 草稿、快速预览 | `low` |
| 普通质量 | `medium` |
| 高质量、最终图片 | `high` |
| 更高质量（两个 2.6 模型） | `xhigh` |
| 最高质量（两个 2.6 模型） | `max` |
| 由模型决定 | `auto` |

`xhigh` 和 `max` 只适用于两个 2.6 和两个 2.5 模型。两个 2.6 模型仍默认使用 `high`；只有用户明确要求对应质量档位时才传入 `xhigh` 或 `max`。

其它精确尺寸必须使用 `WIDTHxHEIGHT`：宽高都是 16 的倍数，任一边不超过 3840，长边不超过短边 3 倍，总像素在 655360 到 8294400 之间。

Grok Imagine 使用 `--resolution` 和 `--aspect-ratio`，不使用 `--size`：

| 用户要求 | 参数 |
| --- | --- |
| 1K | `--resolution 1k` |
| 2K | `--resolution 2k` |
| 方图 | `--aspect-ratio 1:1` |
| 横图 | `--aspect-ratio 16:9`、`4:3` 或 `3:2` |
| 竖图 | `--aspect-ratio 9:16`、`3:4` 或 `2:3` |

Grok Imagine 2.0 还接受 4k。Grok Imagine 的质量可以使用 `--quality low`、`--quality medium` 或 `--quality high`；用户没有指定时不传质量参数。参考图和修图直接使用原图规格，只传原图和修改要求。

Grok Imagine 和 Nano Banana Pro 的分辨率、比例是请求参数；上游当前实测结果不能保证按请求规格输出（Pro 固定为 `1024x1024`），以返回文件实际尺寸为准。不要承诺工具会补图或放大。

Nano Banana 使用 `--resolution` 和 `--aspect-ratio`，不使用 `--size` 或 `--quality`：

| 用户要求 | 参数 |
| --- | --- |
| 512 图（仅 `nano-banana-2`、`nano-banana-2.1`） | `--resolution 512` |
| 1K、2K、4K | `--resolution 1k`、`--resolution 2k`、`--resolution 4k` |
| 方图 | `--aspect-ratio 1:1` |
| 常用横图 | `--aspect-ratio 16:9`、`4:3`、`3:2`、`5:4` 或 `21:9` |
| 常用竖图 | `--aspect-ratio 9:16`、`3:4`、`2:3`、`4:5` 或 `9:21` |
| 超长图 | `--aspect-ratio 1:4`、`4:1`、`1:8` 或 `8:1` |

Nano Banana 2.1 使用与 Nano Banana 2 相同的分辨率、比例和参考图参数。Nano Banana 的参考图和修图使用重复的 `--image` 说明人物、物体、风格、构图或修改目标。本轮真实上游已验证 PNG、JPEG、WebP 各 1 张参考图，以及 2 张和 4 张不同参考图。参考图数量验证来自 Nano Banana 2，Nano Banana 2.1 本次实测使用单张参考图。输出规格仍由 `--resolution` 和 `--aspect-ratio` 决定。

## 输出位置和文件名

- 已打开项目或工作区：保存到项目根目录的 `images`。
- 没有项目或工作区：保存到桌面的 `images`。
- 用户指定其它目录或文件名时使用用户给出的值。
- 用户没有指定文件名时，根据画面主体给出简短、准确的中文名；不要使用时间戳、模型名或泛化的 `result`。
- 工具只在 `images` 下保存最终图片，不创建图片专属子目录。单图重名时自动追加数字；多图使用 `名称-1`、`名称-2`、`名称-3`，均不覆盖旧图。
- 修改图片始终另存为新图片，不覆盖输入图片。

直接根据当前会话选择输出目录，不预检、创建或列出目录：

| 当前会话 | macOS Bash | Windows PowerShell |
| --- | --- | --- |
| 已打开项目或工作区 | `output_dir="$PWD/images"` | `$OutputDir = Join-Path $PWD.Path "images"` |
| 没有打开项目或工作区 | `output_dir="$HOME/Desktop/images"` | `$OutputDir = Join-Path ([Environment]::GetFolderPath([Environment+SpecialFolder]::Desktop)) "images"` |

## 调用流程

1. 先用中文说明本次使用的模型、操作和数量。按模型记录模型 ID、输出目录、输出名称、数量和开始时间。同一目录内并发时使用不同的输出名称，以便恢复结果。
2. 每个模型提交一次前台原生命令。使用安装器写入的原生工具前缀规则和程序绝对路径。多模型用宿主并发调用。同一模型的多张结果由工具按并发上限 3 分批处理。
3. Windows 下，短而单行的提示词直接用 `--prompt` 包在英文单引号内，提示词内的英文单引号写成两个。长或多行提示词单独写入 UTF-8 临时文件，用 `--prompt-file` 传入绝对路径，命令结束后单独清理。输出目录、文件名和输入图路径也直接传值。
4. 工具把真实阶段和等待状态写到 stderr。Code Mode 等待同一会话退出，按模型保存每次收到的输出，转发新进度，最后显式转发退出码和结果 JSON。宿主提供合并输出时，将最后一行结果 JSON 与以 `[生图` 开头的进度行分别处理。
5. 生图和修图共享一次调用的 10 分钟网络等待预算。发出请求前，工具检查输出目录是否可写。每张结果通过完整性校验后立即保存，并报告已保存数量。到达预算时，取消在途请求和下载，跳过尚未提交的子请求。

Windows PowerShell 示例，按本次要求替换模型和参数：

```powershell
& {{MYAUTOAPI_IMAGE_TOOL_POWERSHELL}} generate --model 'gpt-image-2.6-sunburst' --prompt '用户的完整要求' --size '2048x2048' --quality 'high' --output-dir 'C:\项目\images' --output-name '图片名称'
```

修图用 `edit`，按顺序重复 `--image`。Grok 文生图使用分辨率和比例，Grok 修图只传原图和要求。Nano Banana 文生图与修图使用分辨率和比例。

Linux 或 macOS 示例：

```bash
{{MYAUTOAPI_IMAGE_TOOL_BASH}} generate --model 'gpt-image-2.6-sunburst' --prompt '用户的完整要求' --size '2048x2048' --quality 'high' --output-dir '/项目/images' --output-name '图片名称'
```

## 结果处理

- 工具在保存前已经验证图片格式。正常取得 stdout 时不扫描 `images` 目录，也不调用 `view_image` 或其它工具重新读取图片。
- `output_count` 是实际成功数量，`requested_count` 是用户请求数量。单张成功使用 `output_file`，多张成功使用 `output_files`；按照 stdout 路径顺序处理，最终展示数量不得超过 `requested_count`。
- 取得路径后立即使用绝对路径 Markdown 图片语法直接展示，例如 `![生成结果](/absolute/path/image.png)`。不得只回复普通路径，也不得只提供 `[查看图片](/absolute/path/image.png)` 这类普通文件链接。
- 同一模型有多张图时写明 `模型：<准确模型 ID>` 和 `第 i/output_count 张`。多模型任务必须沿用调用阶段保存的模型与 stdout 对应关系，不能根据文件名或完成顺序猜模型。
- `output_count` 小于 `requested_count` 时，展示全部成功图片，只补充一句 `已生成 x/N 张。`，不展开上游数据异常。一个模型完全失败时仍展示其它成功模型的全部图片，不自动重试或换模型。
- 最终回复必须再次使用绝对路径 Markdown 图片语法嵌入 stdout 返回的全部成功图片。最终回复中的嵌入数量与 `output_count` 一致后才能报告完成。
- Windows、Linux 和 macOS 的调用已结束，但宿主没有返回可解析的最终 JSON 时，使用原生 `recover` 只读核对本次输出目录一次。传入原调用的目录、输出名称、Unix 毫秒开始时间和请求数量。已有明确错误 JSON 时按其字段处理。
- `recover` 按文件名、文件完整性、开始时间和数量核对候选。同一目录有同名并发任务时，结合调用记录核实归属。超过请求数量或归属仍不明确时，报告无法确认。
- 部分结果保存失败时，先展示已保存的图片，再说明 `save_failed_count` 对应的数量和 `save_error`。GIF 警告按 `warnings` 报告。
- 失败结果优先转述 `error`。`stage` 表示出错环节，`request_sent` 为 true 代表已写入中转站请求或收到响应，为 false 代表未进入发送，为 null 代表无法确认。已发出或无法确认时先核对后台记录，避免重复付费。

Windows 恢复示例，把时间和其他参数换成本次调用实际记录：

```powershell
& {{MYAUTOAPI_IMAGE_TOOL_POWERSHELL}} recover --output-dir 'C:\项目\images' --output-name '图片名称' --since '1796659200000' --n '1'
```

## 更新与修复的区分

用户说“更新生图工具”“升级生图工具”时是**更新**：按项目既定的一键安装入口取得新版本并安装，本 Skill 不描述该流程，也不把更新当成排错手段。

用户说“修复生图工具”“生图工具有问题”“调试一下生图工具”，或本次生图没有拿到 `output_file` 时是**修复**：在本机定位真实故障并说明，不重新安装、不换模型、不重复同一条失败命令，也不把“已是最新版”当成修复结论。已确认工具文件缺失或损坏时才提出重新安装，并说明这是重新安装而不是修复。

## 修复流程

按顺序推进，每步都用中文说明这一步在查什么、看到了什么；不要跳到结论。

1. 先保留当前这次调用的完整证据，不自动重复付费生图：收下宿主实际提供的 stdout、stderr、退出码和 `session_id`；缺少哪些字段就准确说明哪些字段未被宿主转发。
2. 按已取得的退出码、输出和本次目录恢复结果分流故障层：
   - 工具打印了 `ok` 为 false 的 JSON 或非零退出：普通生成只显示 `error`；修复任务读取宿主已经返回的 `diagnostic`，据此定位读取 Key、请求接口、下载图片或保存图片环节。
   - 工具无输出且非零退出：多为程序无法执行，检查工具文件是否存在、在 macOS 或 Linux 上是否有可执行属性、架构是否匹配当前机器。
   - 工具打印了 `output_file` 或 `output_files` 而对话没有图片：故障在绝对路径 Markdown 嵌入或宿主回传，不是生成失败；核对最终回复是否直接嵌入了 stdout 返回的全部路径。
   - 调用结束后宿主没有 JSON，但本次已知输出目录存在符合时间、名称和数量条件的新图片：按嵌套命令结果未转发处理，恢复并展示图片，不把工具说成静默退出。
   - 外层没有 JSON且恢复核查也没有匹配文件：证据不足，报告缺失的调用通道和核查结果，不猜测保存失败。
3. 只针对定位到的环节做最小验证，不做无关检查：保存失败就验证输出目录能否创建和写入；Key 环节失败就确认 `api-key` 是否存在且非空（不打印内容）；接口失败就按返回的 HTTP 状态判断是凭据问题还是服务端问题。
4. 向用户完整展示定位结果：说明失败发生在哪一层、依据是哪条输出、是否可在本机修复。脱敏错误原文要给出，不要改写成猜测。
5. 提出并执行最小修复：可在本机解决的（补上可执行属性、改用可写的输出目录）先征得用户同意再执行。不可在本机解决的（服务端错误、Key 无效、宿主吞掉输出）明确说明归属和下一步建议；没有用户确认不再次产生付费请求。

修复期间不打印、不转述 Key，不读取 `auth.json`，诊断产生的临时文件用完即删，不留在用户的 `images` 目录。
