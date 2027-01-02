# 《证词》试玩版（前两天）

> 当前试玩 Windows：**v2.7.0 接入本地 Fieldlight 3D 渲染引擎**（源码与完整版同步；`release-demo/Testimony-Demo-2.7.0-portable.exe`）。Android 最新 APK：**2.3-demo / versionCode 14**（现代 WebView 支持 WebGL2 时进入现场模式；无 WebGL2 的旧 WebView 自动退回经典界面）。引擎接管画布/循环/三档画质/Bloom 与 UE4 调色/上下文恢复；五间房、11 个写实模型、18 张 2D 立绘与 F 键交互保留。完整版为六天六案；试玩版仍为两天两案、20 小时。第一轮 12 条测试报告修复见 [README.md](README.md) 的 v2.0.1 小节；第二轮（盘查名单/物证文案、被判人物不再出现、跨天延后跳转、每案对白不同、随机物证、成就同步）见 v2.0.2 小节；第三轮**七张主视觉插图重做**见 v2.0.3 小节；第四轮 **Android APK 黑屏修复**（Windows aapt2 反斜杠资源路径 → Android AssetManager 找不到 www；改由 JDK jar 跨平台打资源并加构建断言；JS 降到 Chrome 51 兼容旧 WebView；原生/网页启动错误遮罩与重试；渲染进程重建；WebView 缺失提示；禁用缓存）见 v2.0.4 小节；v2.1.0 现场模式、v2.1.1 建模优化、v2.1.2 光影动态、v2.2.0 高精度 GLB 人物、v2.3.0 2D 立绘内嵌 3D、v2.4.0 豆包 Seedream 18 张正式立绘接入、v2.5.0 第一人称交互重做、v2.6.0 场景建模升级、v2.7.0 接入本地 Fieldlight 3D 渲染引擎（详见 README 开头）见 README 开头。

> **v2.1 现场模式（2026-12-24）**：正常游玩默认先进入 **2D 主页**（当前案卷插画 + 五个可点地方 + 底部五个人物 + 左侧六案按钮）。点地方 → **第一人称 3D 现场**（拖动环顾、WASD/方向键/屏幕方向键移动、场景热点“看门窗/盘查”）；点人物 → **3D 问话**（人物坐在书桌后，对话卷纸停靠右侧；手机端底部弹层）。原“卷宗 / 写判决书 / 归档”仍在，可从“卷宗”进入并从经典案卷的“3D 现场”按钮返回。`?classic=1` 保留经典界面；无 WebGL2 的旧 WebView 自动退回经典。详见 README 的 v2.1 小节。试玩版与完整版共用源码，界面上仍只开放前两天、前两案。

## 范围

- 开放 **第 1 天、第 2 天**，共 20 个游戏小时。
- 只开放前两案：**井台**、**被搬动的人**。
- 第 1 天案限时到第 2 天 08:00；第 2 天案限时到第 2 天 18:00。
- 第 2 天 18:00 或点“结束试玩”后进入试玩结局。
- 保留：调查抽屉、问人、盘查、看现场物证、事件时间线、定案推演（含特殊判断）、一次性敲定与判决、超时重开、判决后回看/人物对话、手动存档、设置、成就、人物支线、结局复盘与完整剧情。
- 隐藏：第 3–6 天、后四案，以及它们对应的插画资源。
- 完整 exe 为六天六案，与试玩版共用本次修复源码。

## 两个版本

### Windows

- 文件：`证词-试玩版-Windows.exe`
- 便携版，不需要安装；双击运行
- 窗口标题：证词 · 试玩版（前两天）
- 存档：exe 同目录 `证词试玩记录.json`
- 原桌面 UI；与完整版共用代码，启动参数内置 `demo=1`
- 构建：`electron-builder.demo.yml` + `electron/main-demo.cjs`；GitHub Actions 工作流 `build-demo.yml` 自动打包

### Android

- 文件：`证词-试玩版-Android.apk`
- 包名：`com.testimony.demo`
- 应用名：证词：试玩版
- 版本：`2.3-demo` / versionCode 14
- minSdk：24（Android 7.0）
- targetSdk：35（Android 15）
- 方向：**竖屏**
- 体积：约 40.8 MB（40,777,927 字节）
- 离线：HTML/CSS/JS、3D 插画、写实场景模型（11 个 Poly Haven CC0 glTF 道具）、两首音乐均在 APK 内
- 存储：WebView `https://app.local` 的 localStorage；卸载应用会清空存档
- 签名：demo 自签证书，APK Signature Scheme v2 + v3
- 权限：INTERNET（仅用于 WebView 本地虚拟源 `https://app.local`，不访问外部网络）

## 手机端 UI（重新设计）

手机端不是桌面版的等比缩放，而是独立的竖屏阅读布局：

- **底部动作栏**：案件页固定“调查 · 人 / 地方”“写判决书”两个大按钮；判决后为“人物 · 对话”
- **顶部信息卡**：日期、时间、试玩剩余小时、限时和进度条合并成一张卡片；不再显示桌面小按钮
- **16:9 完整插画**：不再裁切井台主体
- **全屏调查抽屉**：人物 / 地方 / 镇上的人全屏纵向卡片，底部固定判决与等待按钮，大触控区域
- **底部抽屉式弹窗**：对话、盘查、推演、设置、存档、人物支线等统一从底部升起，圆角、半屏以上高度、独立滚动
- **推演**：选项改为 2 列大按钮，时间线单列；错误提示置顶
- **推演（整改后）**：特殊判断/事件顺序在调查到位前锁定；提示不泄露未调查内容；只能敲定一次；判后深究对话按还原程度减价（最低 30 分钟）
- **超时重开**：案后第一天 5 小时、第二天 3 小时可重开；重开后不再限时；重开期间当前案暂停且不会超时
- **侧滑与存档**：Android 侧滑返回先关弹窗/抽屉；`onPause`、`onStop`、退出前与 `pagehide` 强制保存；后台暂停音乐
- **结局**：单案归档不剧透；全部结束后在结局页给出“完整剧情”（案件原貌 + 人物支线，关键处标红）
- **第二轮整改**：盘查结果叫“盘查名单”，不再说“物证里有某人”；被判的人从后续案件、判决后对话与镇民名册消失；跨天/下一案时间先看完当前对话，关闭后再跳；每案人物对白独立；物证线索随机分布在“看门窗”与“盘查”里；成就在结局/菜单/面板/记录中同步，试玩版按“两日/两案”显示 14 项。
- **插图优化**：七张 1600×600 主视觉全部重做构图与叙事道具，统一晨昏时间线与旧案卷宗色调；桌面/手机裁切、封面背景可读性与四视口版式经审计无横向溢出。
- **Android 修复**：修复本地 Windows 构建 APK 的 `assets/www\...` 反斜杠路径导致的黑屏；JS 目标降为 Chrome 51 兼容旧 WebView；加入原生/网页错误遮罩与重试、WebView 渲染进程重建、WebView 缺失提示、禁止旧缓存；Android 9 / WebView 66 模拟器实测通过。
- **封面**：印章、标题、试玩标签、大号主按钮 + 2 列功能按钮；音乐按钮通栏
- **归档**：16:9 插画、单列正文、2 列底部操作栏
- **结局**：全宽按钮
- 修复了关闭弹窗后残留 `modal-open` 导致页面无法滚动的问题
- 修复了 fixed 底部栏被页面进入动画的 transform 改变定位容器的问题
- 默认字体缩放 100%，禁用系统字体缩放

## 构建

### Windows 试玩版

```powershell
cd E:\workplace\game1
npm run v2:build
npx electron-builder --win portable --config electron-builder.demo.yml
# 输出 release-demo/Testimony-Demo-2.0.0-portable.exe
```

### Android APK

依赖：Node.js 24、Android SDK platform 35、build-tools 35.0.0、JDK 17+。

GitHub Actions 使用 `node tools/build-android-demo.mjs` 在 Ubuntu runner 上构建 APK；本地 Windows 可用 `android-demo/build-android.ps1`。

```powershell
cd E:\workplace\game1
$env:ANDROID_SDK_ROOT = 'E:\workplace\android-sdk'
.\android-demo\build-android.ps1
```

脚本输出 `android-demo/build/testimony-demo.apk`；复制为 `证词-试玩版-Android.apk`。

脚本步骤：

1. `node tools/build-v2.mjs`
2. 只复制 demo 需要的资源：两案 3D 图 + 封面 + 两首音乐
3. `aapt2 compile/link`
4. JDK 8 `javac` 编译 `MainActivity.java`
5. `d8`
6. `jar` 添加 `classes.dex`
7. `zipalign`
8. `apksigner` 签名
9. `apksigner verify` + `aapt2 dump badging`

### 签名

`android-demo/testimony-demo.keystore`

- alias：`testimony`
- storepass / keypass：`testimony`
- 证书：`CN=Testimony Demo, OU=Demo, O=Testimony, L=Chengguan, ST=Demo, C=CN`
- 证书 SHA-256：`04407fdf771dc89cacf007ae608e15ae6886d3cc2e0ece3c26bbb70bbe1d9882`

试玩版自签名，不是应用商店发布证书。

## Android 实现

- 原生单 Activity + WebView
- `shouldInterceptRequest` 把 `https://app.local/...` 映射到 `assets/www/...`
  - HTTPS 虚拟源保证 localStorage 稳定持久
  - 不依赖本地文件访问权限
  - 音频支持 Range 请求（206）
- 全屏沉浸式；保持常亮；竖屏；禁用系统字体缩放
- 返回键弹出“退出试玩 / 继续”
- 启动 URL：`https://app.local/index.html?demo=1`
- WebView 侧判定 `demo=1` 后：
  - 只用前两案
  - 总天数改为 2
  - 第 2 天 18:00 为试玩截止
  - 封面显示“试玩版 · 前两天 · 前两案”
  - 结局页改为“试玩结束”，统计 `/ 2`
- 移动端默认缩放 100%；竖屏布局见 `src/v2/style.css` 末尾 `mobile portrait redesign`

## 验证

- `npm run smoke:demo`：桌面 1200×900、横屏 844×390、竖屏 390×844，两案全流程 + 结局通过
  - 案 1 → 归档 → 等到明天 → 案 2 → 归档 → 结束试玩
  - 结局：完成 2 / 2；归档索引仅 2 张卡
- `npm run audit:ui`：1200×900 / 960×640 / 390×844 的菜单、设置、存档、成就、人物支线、玩法说明、序章、新案、卷宗、抽屉、对话、盘查、推演、报错：无横向溢出、无文字裁切
- 720×360、844×390、915×412 横屏与 390×844、412×915、360×800 竖屏：无横向溢出
- 非测试模式：刷新后“继续上次”恢复进度；手动存档可用
- Windows 试玩版：Electron 窗口启动，菜单显示试玩标签、8 个按钮、无横向溢出；`scrollHeight=1000` 与窗口同高
- APK：`apksigner verify` 通过（v2/v3）；`zipalign -c 4` 通过；`aapt2 dump badging` 包名/版本/竖屏正常
- 尚未在实体 Android 手机上安装验证；WebView 侧逻辑与移动端页面在浏览器移动视口下测试
