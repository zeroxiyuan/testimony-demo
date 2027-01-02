# 第三方组件与 FFmpeg 许可说明 / Third-party notices

本文件说明《证词》试玩版与完整版所分发的第三方组件，重点说明 **FFmpeg** 的许可情况。它是给玩家、分发者和构建者的合规提示，不构成法律意见。

## 1. 本项目自己的内容

- 游戏脚本、UI、源代码、排版与原创文本：本项目作者所有。
- 3D 场景素材：Poly Haven 模型 / HDRI / 贴图，**CC0**；详见 [CREDITS.md](CREDITS.md)。
- 3D 现场写实道具（v2.6.0 起）：11 个 Poly Haven **CC0** 模型（`wooden_table_02`、`painted_wooden_chair_02`、`vintage_oil_lamp`、`book_encyclopedia_set_01`、`binder_notebook`、`wooden_bucket_02`、`wooden_crate_01`、`Lantern_01`、`old_tyre`、`hand_truck`、`crowbar_01`）以 glTF + 压缩贴图随包分发在 `assets/models/`，在 Electron、Android WebView 与本地 http 下由 `GLTFLoader` 读取；普通浏览器 `file://` 自动改用程序化家具，不加载这些文件。原始下载与 `MANIFEST.json` 在 `external/models/`；CC0 允许自由使用/再分发，署名见 [CREDITS.md](CREDITS.md)。
- 3D 渲染引擎（v2.7.0 起）：**Fieldlight 3D v0.7.0**（https://github.com/zeroxiyuan/fieldlight-3d ），**MIT** 许可，© 2027 Fieldlight 3D contributors。以 vendored 依赖放在 `vendor/fieldlight-3d/`（仅构建产物/类型/CSS/许可/README），在构建时打包进 `field.js`，不增加运行时外部文件；许可原文随仓库存放于 `vendor/fieldlight-3d/LICENSE`。两处 host 兼容补丁记录在 `vendor/fieldlight-3d/VENDORED.md`。
- 2D 问话人物（`src/v2/assets/portraits/*.png`）：v2.4.0 起为**用户用豆包 Seedream 5.0 Flash 生成并提供**的 18 张 AI 立绘；本项目只做绿幕抠图、去水印、放大与接入。图片相关许可按生成者与豆包/Seedream 用户条款执行，发行前请自行核对。v2.2.0 的 MakeHuman/MPFB GLB 人物已全部移除，不再随包分发。详见 [CREDITS.md](CREDITS.md)、[docs/CHARACTERS.md](docs/CHARACTERS.md) 与 [docs/CHARACTER_BIBLE.md](docs/CHARACTER_BIBLE.md)。
- 音乐：见 [MUSIC-CREDITS.md](MUSIC-CREDITS.md) 与游戏内“音乐”页的署名。
- 字体与 Three.js 等 npm 依赖：遵循各自包的许可，构建产物中保留相关声明。

## 2. Windows 版中的 Electron、Chromium 与 FFmpeg

Windows 版（`Testimony-Demo-Windows.exe` / `证词.exe`）使用 **Electron** 打包。Electron 运行时自带 Chromium 的 `ffmpeg.dll`；它是浏览器内核的媒体组件，**不是**本项目编写的程序，也不是本项目另行下载、调用或转码的独立 FFmpeg 工具。

- Electron 本身：MIT 许可；随包保留 `LICENSE.electron.txt`。
- Chromium 及其第三方组件：BSD 风格等许可；随包保留 `LICENSES.chromium.html`。
- 其中 **FFmpeg**：按 Electron 随附 `LICENSES.chromium.html` 的说明，多数文件采用 **GNU Lesser General Public License v2.1 or later (LGPL-2.1+)**，部分文件为 MIT/BSD 风格；Electron 默认构建未启用需要 GPL 的部分。FFmpeg 主页：<https://ffmpeg.org/>；源码：<https://github.com/FFmpeg/FFmpeg>。
- 本项目**没有修改** Chromium/Electron 随附的 FFmpeg，也没有把它静态链接进本项目代码；它作为 Electron/Chromium 运行时的一部分原样随包分发。希望替换该库的接收者，可按 Electron/Chromium 的构建说明替换 `ffmpeg.dll`（本项目未提供修改版）。
- 因此，Windows 发行包内同时提供：`LICENSE.electron.txt`、`LICENSES.chromium.html`（含 FFmpeg 的许可原文与源码获取说明）、以及本说明文件。再分发时请保留这些文件，不要只提取 exe 后删除运行时随附的许可文本。
- **构建管线没有使用 ffmpeg / ffprobe**：没有音视频转码、切片或封装步骤；游戏音乐是仓库中已备好的 MP3，插画是 Three.js 渲染的 PNG。`package.json` 没有 `ffmpeg-static`、`@ffmpeg/*` 等依赖，也没有把独立 ffmpeg 二进制放进安装包。

## 3. Android 版

Android 版是原生 WebView 壳（`android-demo/`），页面与音频来自 APK 的 assets，使用设备系统 WebView。**APK 内没有打包 FFmpeg 二进制或 `ffmpeg.dll`**；媒体解码由系统 WebView/系统媒体栈负责，服从设备系统组件的许可。

## 4. 发布前检查

- Windows 包解包目录中应同时存在 `ffmpeg.dll`、`LICENSE.electron.txt`、`LICENSES.chromium.html`；GitHub Release 另附本说明。
- 不把 `ffmpeg.exe` / `ffprobe.exe` 等独立可执行文件加入 Release；不把 `ffmpeg-static` 加入依赖。
- 若将来修改 Electron/Chromium 构建或自编译 FFmpeg，需要重新评估 LGPL 的替换/源码提供义务，并更新本文件。

## 5. 相关链接

- Electron 许可与源码：<https://github.com/electron/electron>
- Chromium 第三方许可：见随包 `LICENSES.chromium.html`
- FFmpeg 许可与源码：<https://ffmpeg.org/legal.html>、<https://github.com/FFmpeg/FFmpeg>
- Poly Haven CC0 素材：<https://polyhaven.com>
- Fieldlight 3D（MIT）：<https://github.com/zeroxiyuan/fieldlight-3d>
