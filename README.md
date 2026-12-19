# 证词 · 前两天试玩版

> 一九七六年，城关镇。你只有两天，两本案卷，二十个小时。

《证词》是一款时间驱动的法庭推理游戏：问人、盘查、取证、按事件时间线还原案发，再写下判决。这是**前两天、前两案**的试玩版；Windows 与 Android 两个版本由 **GitHub Actions 自动构建并发布到 Releases**。

[![Build demo release](https://github.com/zeroxiyuan/testimony-demo/actions/workflows/build-demo.yml/badge.svg)](https://github.com/zeroxiyuan/testimony-demo/actions/workflows/build-demo.yml)

## 下载（GitHub Release）

| 版本 | Release 资产 | 说明 |
| --- | --- | --- |
| Windows 便携版 | [Testimony-Demo-Windows.exe](https://github.com/zeroxiyuan/testimony-demo/releases/latest/download/Testimony-Demo-Windows.exe) | 约 96MB，双击运行，无需安装 |
| Android 版 | [Testimony-Demo-Android.apk](https://github.com/zeroxiyuan/testimony-demo/releases/latest/download/Testimony-Demo-Android.apk) | 约 14MB，Android 7.0+，竖屏，离线 |
| 校验 | [SHA256SUMS.txt](https://github.com/zeroxiyuan/testimony-demo/releases/latest/download/SHA256SUMS.txt) | 两个安装包的 SHA-256 |

> 旧版本曾把 exe / apk 直接放在仓库里；现在已移除，**只保留工作流构建产物在 Releases 中**。当前 Release：见 [所有 Releases](https://github.com/zeroxiyuan/testimony-demo/releases)。

## 试玩范围

- **第 1 天 · 井台**：贾文渊死在井台边。限时到第 2 天 08:00。
- **第 2 天 · 被搬动的人**：陈敬和死在车库里。限时到第 2 天 18:00。
- 共 **20 个游戏小时**；第 2 天 18:00 或点“结束试玩”后进入试玩结局。
- 保留完整玩法：调查抽屉、问人、盘查、物证、事件时间线、六项定案推演、三级提示、判决、归档、判决后回看与人物对话、手动存档、设置、成就、人物支线、结案复盘。
- 第 3–6 天与后四案不在试玩范围内；完整版源码在 `source/` 中，可构建六天六案完整版。

## 截图

### 手机端（竖屏 UI）

| 封面 | 案件页 | 全屏调查 |
| --- | --- | --- |
| <img src="screenshots/mobile-menu.png" width="230" alt="手机封面"> | <img src="screenshots/mobile-case.png" width="230" alt="手机案件页"> | <img src="screenshots/mobile-drawer.png" width="230" alt="手机调查"> |
| 定案推演 | 归档 | 试玩结局 |
| <img src="screenshots/mobile-deduction.png" width="230" alt="手机推演"> | <img src="screenshots/mobile-archive.png" width="230" alt="手机归档"> | <img src="screenshots/mobile-ending.png" width="230" alt="手机结局"> |

手机端不是桌面版的等比缩小，而是独立竖屏布局：

- 底部固定动作栏：**调查 · 人 / 地方** + **写判决书**；判决后变为 **人物 · 对话**
- 顶部时间卡：日期、时刻、剩余小时、限时与进度条
- 16:9 完整插画；全屏调查抽屉；底部抽屉式弹窗
- 推演选项 2 列大按钮；时间线单列；报错置顶
- 推演卡住时三级提示：指回卷宗 → 排除 → 核对（不花时间）
- 高危操作二次确认：放弃当前案等到明天、提前交卷
- 手机端完整竖屏流程已自动巡检

### Windows

<img src="screenshots/windows-menu.png" width="620" alt="Windows 封面">

<img src="screenshots/windows-case.png" width="620" alt="Windows 案件页">

## 自动构建与发布

工作流：**[`.github/workflows/build-demo.yml`](.github/workflows/build-demo.yml)**

触发方式：

1. **推送 `demo-v*` 标签**（如 `demo-v1.2`）
2. 在 Actions 页面手动运行 **Build demo release**，填写 `tag`（默认 `demo-v1.2`）

流程：

| Job | 运行环境 | 产出 |
| --- | --- | --- |
| `windows` | `windows-latest` | `npm ci` → `node tools/build-v2.mjs` → `electron-builder --win portable --config electron-builder.demo.yml` → `Testimony-Demo-Windows.exe` |
| `android` | `ubuntu-latest` | JDK 17 + Android platform 35 / build-tools 35 → `node tools/build-android-demo.mjs` → `Testimony-Demo-Android.apk` |
| `release` | `ubuntu-latest` | 汇总两个 artifact，生成 `SHA256SUMS.txt`，用 `softprops/action-gh-release` 发布到当前 tag 的 GitHub Release |

工作流使用 `GITHUB_TOKEN`（`permissions: contents: write`）上传 Release，不把二进制提交进 git。

### 本地复现

Windows 试玩版：

```powershell
cd source
npm ci
node tools/build-v2.mjs
npx electron-builder --win portable --config electron-builder.demo.yml
# 产出 release-demo/Testimony-Demo-2.0.0-portable.exe
```

Android APK（跨平台 Node 脚本，CI 用的同一套）：

```powershell
cd source
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-22'      # JDK 17+
$env:ANDROID_SDK_ROOT = 'E:\workplace\android-sdk'    # platform 35 + build-tools 35.0.0
node tools/build-android-demo.mjs
# 产出 android-demo/build/testimony-demo.apk
```

Windows 本地也可用旧的 `android-demo/build-android.ps1`（JDK 8 + JDK 17+ 路径写死在本机）。

## 试玩版规格

- **Windows**：Electron 33 portable；启动参数内置 `demo=1`；存档写 exe 同目录 `证词试玩记录.json`
- **Android**：包名 `com.testimony.demo`，版本 `1.2-demo` / versionCode 3，minSdk 24，targetSdk 35，竖屏；原生单 Activity + WebView；`shouldInterceptRequest` 映射 `https://app.local` 到 assets；localStorage 存档；音频 Range 206
- **范围**：`?demo=1` → 2 天、2 案、20 小时；第 2 案限时第 2 天 18:00；结局「试玩结束」；归档 2 张卡；结局复盘 2 行
- **画面**：Three.js + Poly Haven CC0 模型 / HDRI / PBR 贴图，2K 贴图、2× 超采样渲染为 1600×600

## 源码

`source/` 是游戏源码（已排除 `external/` 的原始 3D 模型/HDRI/贴图与构建产物；Web 所需的成图在 `src/v2/assets/art3d/` 中）。

```text
source/
  src/           核心玩法、v2 UI、样式、音乐、3D 成图
  electron/      Windows 完整版 / 试玩版入口与 preload
  android-demo/  Android 工程、MainActivity.java、试玩签名
  tools/         构建、渲染、跨平台 APK 构建、冒烟测试、UI 巡检
  tests/         Vitest
```

完整版当前为六天六案；试玩版固定 `demo=1` 读取前两案。试玩版与完整版共用同一套源码，区别仅在启动参数。

## 验证

- 试玩两案全流程：1200×900、844×390、390×844
- 试玩结局：完成 2 / 2；归档索引 2 张卡；结局复盘 2 行；提示计数、提前交卷确认
- Android APK：`apksigner verify`（v2/v3）、`zipalign -c 4`、`aapt2 dump badging` 通过
- Windows 试玩版：Electron 启动、菜单 / 案件页 / 推演正常
- 尚未在实体 Android 手机上安装验证；本机无设备或模拟器

## 素材与授权

- 3D 模型 / HDRI / PBR 贴图：**Poly Haven（CC0）**，清单见 [CREDITS.md](CREDITS.md)
- 备用矢量城镇：rejon《Guangzhou Houses》，Public Domain（Openclipart）
- 音乐：Yottabyte1024 / The Cynic Project / Tsorthan Grove（CC BY-SA 3.0 / CC0）
- 原创代码、文案、UI、场景搭建与 3D 成图：zeroxiyuan

本仓库是《证词》试玩版的发布与源码仓库；除第三方 CC0 / CC 素材按其授权使用外，原创内容版权归作者所有。
