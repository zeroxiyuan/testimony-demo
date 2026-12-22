# 证词 · 前两天试玩版

> 一九七六年，城关镇。你只有两天，两本案卷，二十个小时。

《证词》是一款时间驱动的法庭推理游戏：问人、盘查、取证、按事件时间线还原案发，再写下判决。这是**前两天、前两案**的试玩版；Windows 与 Android 两个版本由 **GitHub Actions 自动构建并发布到 Releases**。当前 Release 为 **[demo-v1.6](https://github.com/zeroxiyuan/testimony-demo/releases/latest)**，在插图重做基础上完成 Android APK 黑屏修复与旧 WebView/启动失败兼容加固。

[![Build demo release](https://github.com/zeroxiyuan/testimony-demo/actions/workflows/build-demo.yml/badge.svg)](https://github.com/zeroxiyuan/testimony-demo/actions/workflows/build-demo.yml)

## 下载（GitHub Release）

| 版本 | Release 资产 | 说明 |
| --- | --- | --- |
| Windows 便携版 | [Testimony-Demo-Windows.exe](https://github.com/zeroxiyuan/testimony-demo/releases/latest/download/Testimony-Demo-Windows.exe) | 约 96MB，双击运行，无需安装 |
| Android 版 | [Testimony-Demo-Android.apk](https://github.com/zeroxiyuan/testimony-demo/releases/latest/download/Testimony-Demo-Android.apk) | 约 14MB，Android 7.0+，竖屏，离线 |
| 校验 | [SHA256SUMS.txt](https://github.com/zeroxiyuan/testimony-demo/releases/latest/download/SHA256SUMS.txt) | 两个安装包的 SHA-256 |
| 许可说明 | [THIRD_PARTY_NOTICES.md](https://github.com/zeroxiyuan/testimony-demo/releases/latest/download/THIRD_PARTY_NOTICES.md) | **FFmpeg / Electron / Chromium 许可（再分发前请读）** |

> 旧版本曾把 exe / apk 直接放在仓库里；现在已移除，**只保留工作流构建产物在 Releases 中**。当前 Release：见 [所有 Releases](https://github.com/zeroxiyuan/testimony-demo/releases)。

## 试玩范围

- **第 1 天 · 井台**：贾文渊死在井台边。限时到第 2 天 08:00。
- **第 2 天 · 被搬动的人**：陈敬和死在车库里。限时到第 2 天 18:00。
- 共 **20 个游戏小时**；第 2 天 18:00 或点“结束试玩”后进入试玩结局。
- 保留完整玩法：调查抽屉、问人、盘查、现场物证、事件时间线、定案推演、三级提示、一次性敲定与判决、超时重开、判决后回看与人物对话、手动存档、设置、成就、人物支线、结案复盘与完整剧情。
- 第 3–6 天与后四案不在试玩范围内；完整版源码在 `source/` 中，可构建六天六案完整版。

## Android 黑屏修复（demo-v1.6）

- **根因**：Windows 上 `aapt2 -A assets` 写入反斜杠资源名（`assets/www\app.js`）；Android `AssetManager` 的 `list("www")` 为空，`open("www/index.html")` 失败，本地 `https://app.local` 404 → 黑屏。Android 9 / WebView 66 模拟器复现（`assets www=[]`、`asset missing: www/index.html`）。
- **打包修复**：`aapt2 link` 不再带 `-A assets`；改用 JDK `jar uf0` 把 `assets/` 加入 APK（各平台正斜杠）。构建末尾用 `jar tf` 断言 `assets/` 条目无反斜杠且必需文件齐全；Windows 本地与 Linux CI 共用同一路径，回归即构建失败。
- **旧 WebView 兼容**：JS 目标 `chrome120` → `chrome51`（展开 `?.`、`??`、async/await）；ES5 补齐 `padStart` / `Object.entries` / `toggleAttribute`。WebView 66 实测可运行。
- **启动兜底**：ES5 网页启动守卫（异常/超时 → 可读错误页 + 错误摘要 + 重新加载，正常启动自动消失）；原生启动/错误遮罩与重试；`onReceivedError` / HTTP / SSL / 超时；`onRenderProcessGone` 重建 WebView；WebView 缺失/禁用时提示更新 Android System WebView/Chrome；禁用旧缓存；`largeHeap`。
- **实测**：Android 9 模拟器（WebView 66.0.3359.158）原包稳定黑屏；修复后封面、序章、第一案、调查抽屉、问话正常；音频取得 AudioFocus；禁用 WebView 显示错误页而非崩溃。截图在 `source/docs/screenshots/android-*.png`。
- 版本：Android `1.6-demo` / versionCode 7。

## 插图优化（demo-v1.5）

- **井台**：清晨六点蓝灰曙光；双坡瓦顶井架、辘轳摇柄、井沿药碗与“安神”药包、石阶青苔、水洼倒影与涟漪、低雾萤火、篱笆晾衣绳、长凳竹篮；远屋、树线、晨烟；去掉黑剪影。
- **被搬动的人**：半开木板滑门与暖光门缝、“城关供销社 · 车库”木牌、吊灯、货架、梯子、油壶水桶铁桶、拖痕与湿脚印、细雨和带倒影的浅水洼。
- **两个人**：两把椅子、两只茶、两套纸笔；墙面“明察秋毫”、奖状、11:05 挂钟；案卷台账、钢笔、墨水瓶、放大镜、卷宗箱；粗绞索打结带投影。
- **第七个名字**：有肩有颈的麻布粮袋码上木托盘，塌袋麦粒铁勺散落；“城关粮站 · 一号仓”木牌、“颗粒归仓”红横幅、值班通知、高窗冷光、粮账算盘样粮罐、板凳帽子靴子；去掉黑剪影。
- **柜子第三层**：铁火盆炭块与卷曲燃纸、烟与火星；烧焦纸、档案盒、断锁、木桶；清正廉明书法、奖状、6:05 挂钟与晨窗。
- **最后一页**：清晨教师客厅——晨窗暖光、亮灯、课本与地球仪、优秀教师奖状、全家福、孩子的“妈妈和我”“好好学习 天天向上”、作业本红笔苹果、热茶暖壶、缝纫篮毛线与旧书包。
- **封面**：补足月色、暖窗、晾衣绳、长凳竹篮与更深的院子；菜单封面区域加高、提亮并调整裁切，让井灯与院落在标题后可见。
- 七个 1600×600 画面仍由本地 Three.js 场景渲染 + 本地后处理产出；新增 `tools/3d/art-props.js` 负责程序化纸张、书法、奖状、横幅、地毯、雾/草/水洼、算盘、作业本等叙事道具。Android `1.5-demo` / versionCode 6。

## 第二轮整改（demo-v1.4）

- **盘查名单 ≠ 物证**：“物证里有沈玉兰”等文本全部改正；推演/人物卡/对质/结局真相统一写“某地的盘查名单里有/没有某人”，物证一词只用于真正取得的物证。
- **被判处的人不再出现**：从所有后续案件撤下并换同性别镇民顶替，案情/事件/证物/对白同步替换；同时从判决后对话、后续调查抽屉/镇上闲人、人物支线/镇民名册、街坊与不见的人候选中移除。后续死者祝小满、韩素梅不再列入前案嫌疑人名单。
- **跨天不再当场跳页**：问话/盘查/判后追问刚好跨到下一案时间时，先保留当前对话或盘查结果，关闭弹窗后再归档并进入下一案；超时案跨天不再生成新事件。
- **每案对白全不同**：重复出场的 13 位镇民按“本案+站位”有独立问候/闲聊/行踪回答/追问/细节/动机/对质/判后补充；被判替补沿用该案该位置的本案对白。
- **物证线索随机分布**：每件物证随机分配到“看门窗和地面”（免费）或“盘查”（1 小时）并随机落到不同地点；每案两种方式各至少 2 条、至少覆盖 4 个地点。两处取得都显示“取得物证”；询问只给口供，不再直接给物证。
- **成就/操作记录同步**：`finish` 纳入成就；封面/结局/面板统一按试玩 14 项可见成就（两日/两案）计数；成就与结局历史跨局合并；新局继承成就、`loop2` 立即落盘；`lastRun` 记录提示数、还原度、重开、判后追问等操作数据；`witness`/`missing`/`order` 只按真实行为解锁。
- **人物表/案情对齐**：第二/三/四案“五个人”旧名单修正；群像与职业按当前 cast 动态生成；Android `1.4-demo` / versionCode 5。

## 第一轮整改（demo-v1.3）

- **手机调查抽屉**：固定为视口上下沿（`max-height:100dvh`、flex、底部安全区）；滚到卷宗底部也能打开，不再需要先滑到顶。
- **对话**：问话、追问、对质、盘查后自动滚到最新一行，不再回到顶部。
- **推演与提示**：“发现地”不再误称“第一现场”；未调查时特殊判断/事件顺序锁定、关键物证不出现；提示先检查调查进度，没查到的部分不点名、不给答案。
- **物证**：没查到人时不再凭空给物证；明确“看门窗和地面”、查到人或问出物证时才取得，并在弹窗即时显示“取得物证”；推演只列已获得物证。
- **超时重开**：因超时归档的案件，案后第一天花 5 小时、第二天花 3 小时可重开；重开后不再限时，继续查案照常花时间；当前案暂停且不会因这段时间超时。
- **侧滑返回 / 强制存档 / 后台静音**：Android 侧滑先关弹窗或抽屉；`onPause`、`onStop`、退出前、`pagehide`、`beforeunload` 强制保存；切后台暂停音乐。Windows/Electron 关闭前同步落盘，最小化暂停音乐。
- **一次性推演与判后奖励**：推演只能敲定一次，敲定即锁定并进入判决；还原程度越高，判后深究用时越短（最多原价，最少 30 分钟，支持半小时）。
- **结局**：单案归档不再展示“全案还原 / 当天真实去向”；全部结束后在结局页“完整剧情”统一给出两天（完整版六天）的案件原貌、判决、余波与人物支线，关键人名与事实标红。
- **FFmpeg 许可**：Windows 版随 Electron 的 `ffmpeg.dll` 按 Chromium 随附说明主要为 LGPL-2.1+，原样随包并保留 `LICENSE.electron.txt`、`LICENSES.chromium.html`；另有 `THIRD_PARTY_NOTICES.md`。本项目不调用独立 ffmpeg，Android 不打包 FFmpeg。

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
- 推演卡住时三级提示：指回卷宗 → 排除 → 核对（不花时间）；未调查内容不会出现
- 推演只能敲定一次；判后深究对话按还原程度减价（最低 30 分钟）
- 超时归档案可在案后第一天花 5 小时、第二天花 3 小时重开，重开后不再限时
- 滚到卷宗底部也能开抽屉；对话自动停在最新一行；切后台暂停音乐；`pagehide`/`onPause`/退出前强制保存
- 单案归档不剧透；全部结束后的结局页给出“完整剧情”（案件原貌 + 人物支线，关键处标红）
- 高危操作二次确认：放弃当前案等到明天、提前交卷
- 手机端完整竖屏流程已自动巡检

### Windows

<img src="screenshots/windows-menu.png" width="620" alt="Windows 封面">

<img src="screenshots/windows-case.png" width="620" alt="Windows 案件页">

## 自动构建与发布

工作流：**[`.github/workflows/build-demo.yml`](.github/workflows/build-demo.yml)**

触发方式：

1. **推送 `demo-v*` 标签**（如 `demo-v1.6`）
2. 在 Actions 页面手动运行 **Build demo release**，填写 `tag`（默认 `demo-v1.6`）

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
- **Android**：包名 `com.testimony.demo`，版本 `1.6-demo` / versionCode 7，minSdk 24，targetSdk 35，竖屏；原生单 Activity + WebView；`shouldInterceptRequest` 映射 `https://app.local` 到 assets；资源由 `jar uf0` 以正斜杠加入并自动校验；启动/错误遮罩、渲染进程重建、禁用缓存；localStorage 存档；音频 Range 206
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

- 单元测试 301 项通过（含 30 分钟时间粒度、超时重开 5h/3h、暂停恢复、epilogue 存档）
- 试玩两案全流程：1200×900、844×390、390×844
- 试玩结局：完成 2 / 2；归档索引 2 张卡；结局复盘 2 行、完整剧情 2 天且关键标红；提示计数、提前交卷确认
- 12 条整改专项：`source/tools/smoke-bugfix.mjs`（抽屉定位/下限、对话滚底、提示门禁、物证显示、一次性敲定、29%/100% 还原比例判后减价、5h/3h 重开、强制存档、后台静音）
- Android APK：`apksigner verify`（v2/v3）、`zipalign -c 4`、`aapt2 dump badging` 通过
- Windows 试玩版：Electron 启动、菜单 / 案件页 / 推演正常
- 尚未在实体 Android 手机上安装验证；本机无设备或模拟器

## 素材与授权

- 3D 模型 / HDRI / PBR 贴图：**Poly Haven（CC0）**，清单见 [CREDITS.md](CREDITS.md)
- 备用矢量城镇：rejon《Guangzhou Houses》，Public Domain（Openclipart）
- 音乐：Yottabyte1024 / The Cynic Project / Tsorthan Grove（CC BY-SA 3.0 / CC0）
- 原创代码、文案、UI、场景搭建与 3D 成图：zeroxiyuan
- **Electron / Chromium / FFmpeg**：Windows 版随 Electron 运行时包含 `ffmpeg.dll`；按随附 `LICENSES.chromium.html`，FFmpeg 主要为 **LGPL-2.1+**（部分文件 MIT/BSD 风格）。本项目不修改、不单独调用 ffmpeg；随包保留 `LICENSE.electron.txt`、`LICENSES.chromium.html`，并另附 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。Android 不打包 FFmpeg。

本仓库是《证词》试玩版的发布与源码仓库；除第三方 CC0 / CC 素材按其授权使用外，原创内容版权归作者所有。
