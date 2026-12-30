<p align="center">
  <img src="assets/icon.svg" width="92" height="92" alt="OpenLilt" />
</p>

<h1 align="center">OpenLilt</h1>

<p align="center">
  A local-first Markdown editor for Windows and Linux.<br />
  Write and preview in one pane. The interface is in Simplified Chinese.
</p>

OpenLilt 直接打开本地 Markdown 文件。在同一页里写作、看排版、改表格。把光标移进一段文字就能编辑标记，移开后就能看到效果。按 `Ctrl+/` 随时切换到源码。

**[v0.2.0](https://github.com/Mach1ne333/OpenLilt/releases/tag/v0.2.0)** · Windows 10 及以上 x64 · Ubuntu 20.04 及以上 amd64 · [GPL-3.0-only](LICENSE)

**直接下载**　[Windows 安装版](https://github.com/Mach1ne333/OpenLilt/releases/download/v0.2.0/OpenLilt-0.2.0-setup-x64.exe) · [Windows 免安装版](https://github.com/Mach1ne333/OpenLilt/releases/download/v0.2.0/OpenLilt-0.2.0-windows-x64.zip) · [Ubuntu 安装包](https://github.com/Mach1ne333/OpenLilt/releases/download/v0.2.0/openlilt_0.2.0_amd64.deb)

![OpenLilt 的即时编辑视图，左侧为大纲，正文包含插图、引用和表格](docs/windows.png)

[墨夜主题](docs/night.png) · [源码模式](docs/source.png) · [Ubuntu 截图](docs/ubuntu.png) · [构建、测试与发布](docs/RELEASE.md)

## 开始使用

从下表选择一个适合你系统的文件即可。所有版本都可以在 [GitHub Releases](https://github.com/Mach1ne333/OpenLilt/releases) 查看，也可以[从源码运行](#从源码运行)。

| 系统 | 下载 v0.2.0 | 使用方式 |
| --- | --- | --- |
| Windows x64 | [安装版 · EXE](https://github.com/Mach1ne333/OpenLilt/releases/download/v0.2.0/OpenLilt-0.2.0-setup-x64.exe) | 退出运行中的 OpenLilt，打开安装向导。安装到当前用户目录，添加开始菜单快捷方式，保留原有的默认打开方式。 |
| Windows x64 | [免安装版 · ZIP](https://github.com/Mach1ne333/OpenLilt/releases/download/v0.2.0/OpenLilt-0.2.0-windows-x64.zip) | 解压整个压缩包，双击 `OpenLilt` 文件夹里的 `OpenLilt.exe`。请保留旁边的资源文件。 |
| Ubuntu amd64 | [安装包 · DEB](https://github.com/Mach1ne333/OpenLilt/releases/download/v0.2.0/openlilt_0.2.0_amd64.deb) | 在下载目录运行下面的命令，随后可从应用列表打开 OpenLilt。 |

```sh
sudo apt install ./openlilt_0.2.0_amd64.deb
openlilt
```

Windows 程序尚未签名。可下载 [SHA-256 校验清单](https://github.com/Mach1ne333/OpenLilt/releases/download/v0.2.0/SHA256SUMS) 核对文件，也可查看[对应版本的源码 ZIP](https://github.com/Mach1ne333/OpenLilt/releases/download/v0.2.0/OpenLilt-0.2.0-source.zip) 和[测试记录](docs/RELEASE.md#验证记录)。Ubuntu 若缺少中文字体，可安装 `fonts-noto-cjk`。

首次打开会看到可编辑的《山间手记》。试试点一下表格、在大纲中切换章节，或按 `Ctrl+N` 新建自己的笔记。也可以把已有的 `.md` 拖进窗口，无需导入或注册账号。

想要白底、蓝色链接和居中的宽版正文，可以选择“主题 → GitHub 浅色”，按 `Ctrl+Shift+L` 收起侧栏，再用 `Ctrl+,` 调整正文宽度。

**调整字号**　把鼠标移到正文上，按住 `Ctrl` 向上滚动放大，向下滚动缩小。即时编辑和源码模式共用 12–32 px 的字号设置，重启后仍然保留。点击底栏的字号数字即可恢复默认 17 px。

## 写作

- **排版与导航**　支持标题、引用、嵌套列表、任务复选框、链接、行内代码、代码块高亮、KaTeX 公式和 `[TOC]` 目录。可在多标签、文件树和大纲间切换。
- **表格**　点击单元格输入内容，按 `Tab` 或 `Shift+Tab` 移动。用表格工具栏增删行列、修改对齐方式。可直接粘贴电子表格选区或常见网页格式。
- **图片**　粘贴截图、拖入图片或从“格式”菜单选择图片。新文档会先提示保存。例如在 `笔记.md` 中插入图片，副本会放在同级的 `笔记.assets/`，正文只写相对路径。移动笔记时请一起带上图片目录。
- **阅读与导出**　可选松绿、GitHub 浅色、墨夜或跟随系统，字体、行高和正文宽度均可调整。“文件”菜单能导出 A4 PDF 和单文件 HTML，嵌入可读取的本地插图和公式字体。
- **专注写作**　隐藏侧栏、淡化当前段落以外的内容，或让当前输入行尽量停在页面中央。

| 按键 | 动作 |
| --- | --- |
| `Ctrl+O` / `Ctrl+Shift+O` / `Ctrl+P` | 打开文档、打开文件夹、最近打开 |
| `Ctrl+S` / `Ctrl+Shift+S` | 保存、另存为 |
| `Ctrl+/` / `Ctrl+Shift+L` | 切换源码、收起或显示侧栏 |
| `Ctrl+滚轮` / `Ctrl+Shift+0` | 调整正文字号、还原字号 |
| `Ctrl+1` 至 `Ctrl+6` / `Ctrl+0` | 设置标题级别、恢复正文 |
| `Ctrl+B` / `Ctrl+I` / `Ctrl+K` | 粗体、斜体、链接 |
| `Ctrl+T` / `Ctrl+Shift+K` / `Ctrl+Shift+M` | 表格、代码块、公式块 |
| `Enter` / `Shift+Enter` | 即时编辑正文时另起一段、只换一行 |
| `Ctrl+Shift+V` | 粘贴为纯文本 |
| `Ctrl+F` / `Ctrl+G` | 查找与替换、跳转行号 |
| `F8` / `F9` / `F11` | 专注、打字机、全屏 |
| `Ctrl+Shift+E` | 导出 PDF |
| `Ctrl+,` / `Ctrl+Shift+P` / `F1` | 偏好设置、命令面板、完整快捷键表 |

## 文件与隐私

直接读写本地 UTF-8 文本。保存时保留 BOM 状态和原换行格式。混合换行文件在内容未改动时原样保留，编辑后按第一处换行统一。OpenLilt 先写同目录临时文件，再检查磁盘版本并替换。发现其他程序改动了文档时，可以另存一份。

默认关闭自动保存。在偏好设置中开启后，已有文件会在停止输入约 1.4 秒后保存。未保存的改动会在停止输入约 0.65 秒后写入本地恢复草稿。意外退出后重新打开 OpenLilt 即可检查恢复结果。主动选择“不保存”会丢弃对应的改动。处理重要文件时仍建议保留备份。

设置、最近文件路径、示例和恢复草稿保存在当前用户的应用数据目录中。草稿为明文。Windows 免安装版与安装版共用配置。

- Windows 默认目录为 `%APPDATA%\OpenLilt`。
- Linux 默认目录为 `~/.config/OpenLilt`，会遵循系统配置目录设置。

## 当前边界

- 每份文档上限为 16 MiB，单张本地图片上限为 32 MiB。超过 150 万个字符的文档默认进入源码模式，超过 1,500 个单元格的表格保留原文编辑。
- 图片支持文档所在目录及其子目录中的相对路径，以及部分内嵌图片。不会自动下载网络图片。打开外部网页链接前会询问。
- 原始 HTML 作为文本处理。`.mdx` 和 `.qmd` 可以按文本编辑，OpenLilt 不会执行其中的组件或代码。遇到扩展语法时，可用 `Ctrl+/` 直接编辑原文。

## 从源码运行

推荐用 Node.js 24 和 npm，如果已有源码，请在项目根目录从第三条命令开始。首次安装依赖和获取 Electron 运行时需要联网。

```sh
git clone https://github.com/Mach1ne333/OpenLilt.git
cd OpenLilt
npm ci --ignore-scripts
npm start
```

`npm run check` 会执行类型检查、单元测试和两组桌面测试。`npm run pack` 会在 `release/` 生成 Windows 免安装包和 Ubuntu 安装包。Windows 安装向导还需 NSIS。详见[维护指南](docs/RELEASE.md)。

## 项目贡献

[Mach1ne333](https://github.com/Mach1ne333) 负责产品设计与项目维护。[OpenAI Codex](https://github.com/codex)（GPT）协助编写代码、测试和文档。

## 许可证

Copyright © 2026 OpenLilt contributors

OpenLilt 按 [GNU 通用公共许可证第 3 版](LICENSE)（`GPL-3.0-only`）发布，不提供担保。你可以使用、修改和再分发本项目。分发修改版时请遵守 GPLv3，保留相应声明并按许可要求提供对应源码。

Electron、Chromium、React、CodeMirror、KaTeX 等第三方组件保留各自的许可证。应用目录内附有 `LICENSE.electron.txt`、`LICENSES.chromium.html` 和 `THIRD-PARTY-NOTICES.txt`。在「帮助 → 关于 OpenLilt」中可以离线查看 GPLv3 及前端依赖的许可声明。
