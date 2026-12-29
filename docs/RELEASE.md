# 构建与发布

[返回项目首页](../README.md)

## 目录与运行方式

| 路径 | 内容 |
| --- | --- |
| `src/` | React 界面、命令与快捷键、CodeMirror 编辑器、即时排版、表格和导出渲染 |
| `desktop/` | Electron 主进程、预加载接口、本地文件、恢复草稿和图片管理 |
| `assets/` | 图标和示例文档。示例插画由 `scripts/art.mjs` 在构建时生成 |
| `tests/` | 文档、附件、目录和 Markdown 的单元测试 |
| `scripts/` | 构建、打包、桌面测试和界面截图 |
| `.github/workflows/build.yml` | Windows 和 Ubuntu 构建任务 |

在新的源码目录中，使用 Node.js 24 和 npm。依赖版本由 `package-lock.json` 固定。首次构建时需要获取 npm 软件包和对应平台的 Electron 运行时。正式程序可以离线使用。

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
npm run build
npm start
```

在有图形会话的环境运行 `npm run check` 可一次完成类型检查、单元测试和两组桌面测试。无显示器的 Linux 构建机可安装 Xvfb、xauth、中文字体和所需 GTK 运行库，在普通用户下运行 `xvfb-run -a npm run check`。依赖列表可参考[构建工作流](../.github/workflows/build.yml)。

## 生成发行包

| 命令 | 输出到 `release/` |
| --- | --- |
| `npm run pack -- win32` | Windows x64 免安装 ZIP |
| `npm run pack -- linux` | Ubuntu amd64 DEB |
| `npm run pack` | 两种包 |
| `npm run installer` | Windows x64 免安装 ZIP 和 NSIS 安装程序 |

打包时根据锁定的 Electron 版本校验运行时摘要，并为每个发行文件写出同名 `.sha256`。`release/.stage/` 是临时目录，每次打包会重建。不要把手工维护的文件放到其中。

Windows 安装程序需要 NSIS 3。可以把 `makensis` 加入 PATH，或在 PowerShell 中指定实际路径。

```powershell
$env:MAKENSIS = 'C:\Program Files (x86)\NSIS\makensis.exe'
npm run installer
```

Windows 安装向导面向当前用户，程序位于 `%LOCALAPPDATA%\Programs\OpenLilt`。安装向导会在 Markdown 文件的“打开方式”中添加 OpenLilt。可从系统的已安装应用中卸载。

Ubuntu 包把程序安装到 `/opt/OpenLilt`，并提供 `/usr/bin/openlilt` 和桌面入口。用 `sudo apt remove openlilt` 可卸载程序。两个平台的卸载流程都保留用户文档和配置目录。

## 测试成品

桌面脚本默认启动开发目录中的 Electron。设置 `OPENLILT_EXE` 后就会使用指定的成品。每次测试都在 `.artifacts/` 下创建独立配置目录，使用测试数据和模拟的文件选择结果。

Windows 在工程根目录中解压生成的 ZIP，再运行下列命令。若目录已存在，可换一个空目录。

```powershell
Expand-Archive -LiteralPath release/OpenLilt-0.2.0-windows-x64.zip -DestinationPath .artifacts/windows-test
$env:OPENLILT_EXE = (Resolve-Path .artifacts/windows-test/OpenLilt/OpenLilt.exe).Path
node scripts/smoke.mjs
node scripts/extended.mjs
node scripts/preview.mjs
Remove-Item Env:OPENLILT_EXE
```

Ubuntu 安装后用普通用户运行。自动化环境也可先用 `dpkg-deb -x` 解包，再把 `OPENLILT_EXE` 指向解包出的 `opt/OpenLilt/openlilt`。测试机需要可用的 Chromium 沙箱。

```sh
export OPENLILT_EXE=/opt/OpenLilt/openlilt
node scripts/smoke.mjs
node scripts/extended.mjs
node scripts/preview.mjs
unset OPENLILT_EXE
```

- `smoke.mjs` 检查即时排版和源码往返、Ctrl 加滚轮缩放、普通滚动、字号上下限与重启记忆、表格、任务、图片另存、中文组合输入、主题、导出、外部写入冲突和重启恢复。
- `extended.mjs` 检查命令行打开带空格文件名、富文本和 TSV 粘贴、连续组合输入、自动保存、替换、同名标题导航、多标签退出，以及 790 个标题和 1,580 个任务项的文档。
- `preview.mjs` 生成界面截图，检查应用名称、离线 GPLv3 和第三方许可声明、源码横向溢出、730 × 570 窗口中的菜单边界和“完成”按钮是否可点击。

## 验证记录

OpenLilt 0.2.0 在 Windows 11 上通过了 14 项单元测试。以下为 x64 成品验证结果。

| 环境 | 测试对象 | 结果 |
| --- | --- | --- |
| Windows 11 | 0.2.0 免安装版 | 两组桌面测试和窗口布局检查通过 |
| Ubuntu 22.04，WSL 2 | 0.2.0 DEB | 两组桌面测试和窗口布局检查通过 |
| Windows NSIS 安装程序 | 0.2.0 解包和文件比对 | 75 个程序文件与免安装版一致。三个发行包的应用资源 `app.asar` 摘要相同 |

Windows 10 和 Ubuntu 20.04 为兼容目标，本版尚缺这两个版本的实机验证。Linux 测试使用 WSL 2 内核。以上检查不覆盖原生系统安装和卸载、所有输入法及桌面环境。桌面脚本通过合成输入事件验证中文组合输入，发布前建议在目标电脑上再检查实际输入法、中文路径及高分屏缩放。

## 构建与分发

推送代码或创建拉取请求会触发 [GitHub Actions](../.github/workflows/build.yml)，也可以在 Actions 中手动运行。工作流使用 Node.js 24，在 Windows Server 2022 和 Ubuntu 22.04 上构建、测试并保存产物。每份产物包含对应提交的源码压缩包。工作流只读取仓库内容，不会自动创建 GitHub Release。`package.json` 中的 `private: true` 用于避免误发到 npm。

1. 确认版本号和锁文件一致，在待发布的提交上完成测试。检查安装、升级和卸载。Windows 产物默认未签名，如另行签名，需重新计算最终文件的校验值。
2. 发布二进制文件时，在同一下载位置提供对应版本的完整项目源码、锁文件、构建脚本和许可声明。请遵循 [GPLv3](../LICENSE) 及第三方组件的许可要求。源代码 ZIP 可用 `git archive --format=zip --prefix=OpenLilt/ --output=release/OpenLilt-source.zip HEAD` 从对应提交生成。
3. 为该提交创建版本标签，按需将安装程序、免安装 ZIP、DEB、对应源码包和校验值一起附在 GitHub Release 中。不要提交构建缓存、用户配置或测试产生的草稿。

Linux 下可以在文件所在目录运行 `sha256sum -c 文件名.sha256`。Windows 下可用 `Get-FileHash -Algorithm SHA256 -LiteralPath 文件名`，将输出与同名校验文件中的值比较。
