# 证词 · 前两天试玩版（v2.7.0）

> 一九七六年，城关镇。你只有两天，两本案卷，二十个小时。

《证词》是一款时间驱动的法庭推理游戏：问人、盘查、取证、按事件时间线还原案发，再写下判决。本仓库是**试玩版（前两天、前两案）**的源码与发布仓库；Windows 与 Android 由 **GitHub Actions 自动构建并发布到 Releases**。

当前 Release：**[demo-v2.7](https://github.com/zeroxiyuan/testimony-demo/releases/latest)** —— 接入本地 **Fieldlight 3D v0.7.0 渲染引擎**（Bloom / UE4 调色 / 三档画质 / 自动降档 / WebGL 上下文恢复），保留 v2.6.0 的 11 个 Poly Haven 写实道具、五间房精修、18 张正式 2D 立绘、3D 交互实体与 F 键调查。

[![Build demo release](https://github.com/zeroxiyuan/testimony-demo/actions/workflows/build-demo.yml/badge.svg)](https://github.com/zeroxiyuan/testimony-demo/actions/workflows/build-demo.yml)

## 下载（GitHub Release）

| 版本 | Release 资产 | 说明 |
| --- | --- | --- |
| Windows 便携版 | [Testimony-Demo-Windows.exe](https://github.com/zeroxiyuan/testimony-demo/releases/latest/download/Testimony-Demo-Windows.exe) | 约 114MB，双击运行，无需安装；Electron 33 |
| Android 版 | [Testimony-Demo-Android.apk](https://github.com/zeroxiyuan/testimony-demo/releases/latest/download/Testimony-Demo-Android.apk) | 约 39MB，Android 7.0+，竖屏，离线；含 11 个写实模型 |
| 校验 | [SHA256SUMS.txt](https://github.com/zeroxiyuan/testimony-demo/releases/latest/download/SHA256SUMS.txt) | 两个安装包 + 许可说明的 SHA-256 |
| 许可说明 | [THIRD_PARTY_NOTICES.md](https://github.com/zeroxiyuan/testimony-demo/releases/latest/download/THIRD_PARTY_NOTICES.md) | **Fieldlight MIT / Electron / Chromium / FFmpeg 许可（再分发前请读）** |

> 构建产物只放在 GitHub Releases，不提交进 git。完整版为六天六案（`source/` 可构建）；试玩版固定两天两案、20 小时。
> 详细更新记录见 [.github/RELEASE_NOTES.md](.github/RELEASE_NOTES.md) 与 [DEMO.md](DEMO.md)。

## v2.7.0：接入本地 Fieldlight 3D 渲染引擎

![Fieldlight 3D 接入：画质 / 视觉预设 / 上下文恢复](screenshots/engine.jpg)

- **导入本地引擎**：把工作区里的 [fieldlight-3d](https://github.com/zeroxiyuan/fieldlight-3d) **v0.7.0（MIT）** 以 vendored 依赖放入 `source/vendor/fieldlight-3d/`（`file:vendor/fieldlight-3d`，仅构建产物/类型/CSS/许可，约 257KB），由通用渲染核心 **`FieldlightRenderer`** 接管五间房与问话场景的画布与渲染循环。
- **引擎接管**：`.fl-canvas`（加挂 `fx-canvas` 类）、`WebGLRenderer`（ACES Filmic / sRGB / PCFSoft）、相机尺寸与 `ResizeObserver`、rAF 循环、三档画质、Bloom/调色后期、曝光门控、整帧统计、WebGL 上下文丢失/恢复。
- **三档画质**：`low`（DPR≤1、阴影 512、无后期）· `medium`（DPR≤1.75、阴影 1024、直渲）· `high`（在 medium 上开 **Bloom + OutputPass 4×MSAA HDR 后期**）。
- **视觉预设**：`fieldlight`（默认：克制 Bloom，保留游戏 CSS 暗角）与 `ue4`（Bloom 0.45/0.6/0.8 + 暗角 0.4 + 轻颗粒 + 饱和 1.05/对比 1.04 + 冷暖分离色调；自动隐藏 CSS 暗角，避免双重压暗）。
- **默认与自适应**：桌面默认 `high`（Bloom）；触屏默认 `medium`；未显式指定 `?quality=` 时，若实测帧率持续过低，自动 `high → medium → low` 降档；一旦显式指定则锁定。
- **URL 开关**：`?quality=low|medium|high`（别名 `q`）与 `?visual=fieldlight|ue4`（别名 `v`），可与 `?field=1&test=1` 组合。
- **上下文丢失/恢复**：显示“图形上下文中断，正在恢复…” → 引擎释放并重建渲染器/画布/后期 → 自动继续渲染；输入事件挂在容器上并使用动态 canvas，恢复后鼠标环顾、拖拽、F 键瞄准继续可用；画质切换时阴影预算 512/1024 联动重建。
- **1:1 分辨率**：页面 `body` 有 `zoom:1.2`；舞台反向缩放 `.8333333` 后视觉仍铺满，1440×900 视口画布缓冲保持 1440×900；手机 390×844 实测缓冲 468×1013（1.2× 超采样）。
- **调试接口**：`window.__v2Render = { version, quality(), visual(), qualityProfile(), stats(), setQuality(), setVisual(), loseContext(), restoreContext(), contextLost(), usesShaderVignette(), autoQuality(), shadowMaps() }`；`window.__v2Aim` 追加 `renderInfo() / quality() / visual()`，原有接口不变。
- **边界**：只使用引擎的通用渲染核心，不引入 `InvestigationEngine` 调查层——游戏已有自己的卷宗/F 键/立绘/2D 回退/存档体系，避免双份状态。`vendor/fieldlight-3d` 的另一个调查入口不参与打包；实际只 import 渲染核心及类型/画质/预设常量，`field.js` 仅增约 57KB。
- **兼容**：需要 WebGL2（与现有 3D 现场一致）；Electron / 现代 Android WebView 正常；无 WebGL2 或初始化失败仍走原 2D 现场 fallback；普通浏览器 `file://` 保留程序化家具与立绘占位卡；旧存档可用。
- **许可**：Fieldlight 3D 为 **MIT**（`source/vendor/fieldlight-3d/LICENSE`）。vendored 类型声明补了 `.js` 后缀以适配 `nodenext`，并关闭生产环境 shader 日志采集（避免 Three r170 在上下文恢复瞬间 `gl.getProgramInfoLog()` 返回 null 抛错）；两处 host 补丁记录在 `VENDORED.md`。

## v2.6.0：写实场景（保留）

![v2.7.0 五间房实拍](screenshots/rooms.jpg)

- **11 个 Poly Haven CC0 写实道具**：木桌（客厅/书房/厨房/车库工作台）、白漆椅（客厅/书房/花园）、复古油灯、百科全书、卷宗夹、木桶、木箱、马灯、旧轮胎（卡车四轮/备胎/车库旧胎）、手推车、撬棍。贴图压到 512px，共约 6.8MB。
  - Electron / Android WebView / http 加载 glTF；成功后替换同位置、同尺寸的程序化家具；**失败或普通浏览器 `file://` 自动保留程序化 fallback，零报错**。
- **五间房精修**：客厅布艺扶手椅/圆几/挂钟/窗台盆栽/几何纹地毯；书房手绘《城关镇》地图/废纸篓/卷宗捆/印章；厨房釉面砖挡板/开放搁板/三屉竹蒸笼/柴火堆；花园井亭披檐/井沿压石/井台石板/辘轳/白漆椅/南瓜/柴垛/炊烟；车库真轮胎/卡车细节/工具板/手推车/油渍/高窗；全屋木/水泥墙裙、顶角线、窗台窗楣、接触阴影、分区补光与做旧调色。
- **修复**：车库“车斗”碰撞盒原先会挡住看向“车库门”标记的射线，已收紧到车身高度/车尾，10 个看/查实体都能正常瞄准。

## 现场模式怎么玩

- 正常游玩先进入 **2D 现场主页**：左侧六案、画面中五处地方、底部五个人物。
- 点地方 → **第一人称 3D 现场**：点击画面锁定鼠标，移动鼠标环顾，`W A S D` / 方向键移动，`Esc` 释放。
- 准心移到**金色 3D 标记**上 → 出现 `F · 看 / 查 · 对象` 提示 → 按 `F` 调查；已看/已查后标记与括号转青绿，2D 主页状态同步。
- 点人物 → **3D 问话**：2D 透明立绘立在 3D 书桌后，受桌面透视/遮挡；右侧卷纸对话（手机端底部弹层）。
- 手机端：拖动环顾、屏幕方向键移动、可点提示；`?test=1` 关闭指针锁定，供自动化测试自由准心。普通浏览器直接 `file://` 打开时保留程序化房间与立绘占位卡（WebGL 安全限制）。

## 范围（试玩版）

- **第 1 天 · 井台**：贾文渊死在井台边。限时到第 2 天 08:00。
- **第 2 天 · 被搬动的人**：陈敬和死在车库里。限时到第 2 天 18:00。
- 共 **20 个游戏小时**；第 2 天 18:00 或点“结束试玩”后进入试玩结局。
- 六案完整版保留在 `source/`，试玩/完整版共用同一套源码，区别在启动参数 `demo=1`。

## 截图

### 3D 房间

| 客厅 | 书房 |
| --- | --- |
| <img src="screenshots/living.png" width="480" alt="客厅"> | <img src="screenshots/study.png" width="480" alt="书房"> |
| **厨房** | **花园** |
| <img src="screenshots/kitchen.png" width="480" alt="厨房"> | <img src="screenshots/garden.png" width="480" alt="花园"> |
| **车库** | **瞄准车斗 · F 查** |
| <img src="screenshots/garage.png" width="480" alt="车库"> | <img src="screenshots/garage-aim.png" width="480" alt="车库瞄准车斗"> |

### 2D 现场与问话

<img src="screenshots/hub.png" width="720" alt="2D 现场主页">

<img src="screenshots/talk-lin.png" width="720" alt="3D 问话：林伯川">

<img src="screenshots/talk-zhou.png" width="720" alt="3D 问话：周素云">

### 手机端

<table>
<tr>
<td><img src="screenshots/mobile-room.png" width="230" alt="手机 3D 现场"></td>
<td><img src="screenshots/mobile-talk.png" width="230" alt="手机问话"></td>
<td><img src="screenshots/portraits.jpg" width="230" alt="18 张 2D 立绘总览"></td>
</tr>
</table>

## 自动构建与发布

工作流：**[`.github/workflows/build-demo.yml`](.github/workflows/build-demo.yml)**

触发方式：

1. **推送 `demo-v*` 标签**（如 `demo-v2.7`）
2. 在 Actions 页面手动运行 **Build demo release**，填写 `tag`（默认 `demo-v2.7`）

| Job | 运行环境 | 产出 |
| --- | --- | --- |
| `windows` | `windows-latest` | `npm ci` → `npm test` → `node tools/build-v2.mjs` → `electron-builder --win portable --config electron-builder.demo.yml` → `Testimony-Demo-Windows.exe` |
| `android` | `ubuntu-latest` | JDK 17 + Android platform 35 / build-tools 35.0.0 → `node tools/build-android-demo.mjs` → `Testimony-Demo-Android.apk` |
| `release` | `ubuntu-latest` | 汇总两个 artifact，生成 `SHA256SUMS.txt`，用 `softprops/action-gh-release` 发布到当前 tag 的 GitHub Release |

- `npm ci` 会按 `package-lock.json` 安装本地依赖 `fieldlight-3d@file:vendor/fieldlight-3d`；引擎会在构建时打包进 `field.js`，Windows/Android 运行包不需要额外引擎文件。
- 工作流使用 `GITHUB_TOKEN`（`permissions: contents: write`）；不把 exe/apk 提交进 git。
- Android 构建脚本校验 11 个写实模型与贴图进入 `assets/www/assets/models/`、全部资源路径为正斜杠；Windows 构建检查 FFmpeg/Electron/Chromium 许可文件随包；Release 同时附 `THIRD_PARTY_NOTICES.md`。

### 本地复现

```powershell
cd source
npm ci
npm test
node tools/build-v2.mjs
node tools/smoke-field.mjs
node tools/smoke-field-models.mjs
node tools/smoke-field-engine.mjs
npx electron-builder --win portable --config electron-builder.demo.yml
# 产出 release-demo/Testimony-Demo-2.7.0-portable.exe
```

Android APK（与 CI 同一套 Node 跨平台脚本）：

```powershell
cd source
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-22'      # JDK 17+
$env:ANDROID_SDK_ROOT = 'E:\workplace\android-sdk'    # platform 35 + build-tools 35.0.0
node tools/build-android-demo.mjs
# 产出 android-demo/build/testimony-demo.apk
```

## 试玩版规格

- **Windows**：Electron 33 portable；启动参数内置 `demo=1`；存档写 exe 同目录 `证词试玩记录.json`；完整版/试玩版共用源码。
- **Android**：包名 `com.testimony.demo`，版本 **`2.3-demo` / versionCode 14**，minSdk 24，targetSdk 35，竖屏；原生单 Activity + WebView；`shouldInterceptRequest` 把 `https://app.local` 映射到 assets；资源由 `jar uf0` 以正斜杠加入并自动校验；启动/错误遮罩、渲染进程重建、禁用缓存；localStorage 存档；离线。
- **画面**：Three.js r170 + **Fieldlight 3D v0.7.0 渲染核心**（Bloom/UE4/三档画质）+ Poly Haven CC0 写实道具 + 18 张 1024×1536 正式 2D 立绘。
- **范围**：`?demo=1` → 2 天、2 案、20 小时；第 2 案限时第 2 天 18:00；结局「试玩结束」；归档 2 张卡。

## 源码

`source/` 是游戏源码（已排除 `external/` 的原始 1K 模型/HDRI/贴图、`docs/` 内部截图与构建产物；Web 所需的立绘/成图/压缩模型在 `src/v2/assets/` 中，本地引擎在 `vendor/fieldlight-3d/`）。

```text
source/
  src/                 核心玩法、v2 UI、样式、音乐、18 张立绘、3D 成图、11 个写实模型
  vendor/fieldlight-3d 本地 Fieldlight 3D v0.7.0 构建产物/类型/CSS/许可（MIT）
  electron/            Windows 完整版 / 试玩版入口与 preload
  android-demo/        Android 工程、MainActivity.java、资源、试玩签名
  tools/               构建、跨平台 APK 构建、冒烟测试（field / models / engine）
  tests/               Vitest（312 项）
  build/               应用图标
```

完整版为六天六案；试玩版固定 `demo=1` 读取前两案。试玩版与完整版共用同一套源码，区别仅在启动参数。素材来源与许可见 [CREDITS.md](CREDITS.md)、[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)、[MUSIC-CREDITS.md](MUSIC-CREDITS.md)。

## 验证（v2.7.0 本地实测）

- `npm run typecheck` 通过；`npx vitest run` **312/312**。
- `node tools/smoke-field.mjs`（`file://` 回退）：7 组通过，`errors: 0`。
- `node tools/smoke-field-models.mjs`（本地 HTTP）：五间房 **22 项模型加载**、10 个看/查实体命中、`errors: 0`。
- `node tools/smoke-field-engine.mjs`：Fieldlight v0.7.0 接管画布；high/fieldlight 开 Bloom、ue4 开调色且 CSS 暗角让位；low/medium/high 与 512/1024 阴影预算联动；WebGL 上下文丢失→提示→恢复→新画布→继续瞄准；**0 报错**。
- Edge 正常模式与打包 Electron 实测指针锁定、鼠标环顾、`Esc` 释放；SwiftShader 下实测未指定画质时自动降档 high→medium→low；打包完整版/试玩版 asar 内引擎与模型加载、F 弹层、上下文恢复均通过、0 报错。
- APK：`aapt2` 确认 `2.3-demo / versionCode 14`；18 张立绘 + 11 个模型（62 文件/40 贴图）、无多余 GLB；`apksigner verify` 通过。
- 五间房 clean/aim、16 位问话（Fieldlight high）、手机 medium、引擎预设/上下文截图全部重拍；仓库 `screenshots/` 收录精选。

## 已知限制

- **旧 Android WebView**：Android 9 模拟器（WebView 66 / 软件 GPU）上，v2.5.0 / v2.6.0 / v2.7.0 进入 3D 现场都会崩溃（`libwebviewchromium`）；旧备份可同样复现，属于旧 WebView/软件 GPU 的既有环境限制。APK 已验证安装、启动到封面、资源与签名；现场模式建议使用支持 WebGL2 的现代 Android System WebView / 真机。**尚未在实体 Android 手机上实测。**
- Fieldlight 需要 WebGL2；不支持 WebGL2 的设备仍由游戏自己的 2D 现场 fallback 接管（与引擎通用入口的“宿主自行兜底”边界一致）。
- 普通浏览器直接 `file://` 打开时不会加载 glTF（CORS），自动保留程序化家具与立绘占位卡；请用打包 exe、APK 或本地 HTTP。
- 2D 立绘为静态平面（只做轻微呼吸/摇摆），无口型、眨眼、转身动画。
- 2D 性能：软件渲染（SwiftShader）下 high+Bloom 帧率很低，游戏会自动降档；真实 GPU 上保持 high。`?quality=high` 可锁定，未在低端真机上逐档做真机基准。

## 历史版本

本仓库的 Release 记录从 `demo-v1.2` 开始；v1.3–v1.6 的 UI/文本/玩法整改、插图重做与 Android 黑屏修复保留在 [DEMO.md](DEMO.md) 与 [.github/RELEASE_NOTES.md](.github/RELEASE_NOTES.md)；v2.0 起扩展六天六案，v2.1.x 现场模式，v2.2.0 GLB 人物，v2.3.0–v2.4.0 2D 正式立绘，v2.5.0 3D 实体/F 键，v2.6.0 写实场景，v2.7.0 接入本地 Fieldlight 渲染引擎。

## 素材与授权

- **Fieldlight 3D v0.7.0**（https://github.com/zeroxiyuan/fieldlight-3d ）：**MIT**，© 2027 Fieldlight 3D contributors；许可原文在 `source/vendor/fieldlight-3d/LICENSE`。
- 3D 模型 / HDRI / PBR 贴图：**Poly Haven（CC0）**，清单见 [CREDITS.md](CREDITS.md)；v2.6.0 现场使用的 11 个模型副本在 `source/src/v2/assets/models/`。
- 2D 问话人物（18 张）：由项目作者用豆包 Seedream 5.0 Flash 生成并提供；本项目做绿幕抠图、去水印、放大与接入。版权/许可按生成者与豆包/Seedream 用户条款执行，发行前请自行确认。
- 备用矢量城镇：rejon《Guangzhou Houses》，Public Domain（Openclipart）。
- 音乐：Yottabyte1024 / The Cynic Project / Tsorthan Grove，见 [MUSIC-CREDITS.md](MUSIC-CREDITS.md)。
- 原创代码、文案、UI、场景搭建与 3D 成图：zeroxiyuan。
- **Electron / Chromium / FFmpeg**：Windows 版随 Electron 运行时包含 `ffmpeg.dll`；按随附 `LICENSES.chromium.html`，FFmpeg 主要为 **LGPL-2.1+**（部分文件 MIT/BSD 风格）。本项目不修改、不单独调用 ffmpeg；随包保留 `LICENSE.electron.txt`、`LICENSES.chromium.html`，并另附 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。Android 不打包 FFmpeg。

本仓库是《证词》试玩版的发布与源码仓库；除第三方 CC0 / CC 素材按其授权使用外，原创内容版权归作者所有。
