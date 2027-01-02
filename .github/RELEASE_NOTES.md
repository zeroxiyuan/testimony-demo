# 证词 · 试玩版 demo-v2.7（前两天）

> 一九七六年，城关镇。你只有两天，两本案卷，二十个小时。

这是《证词》的 **两天两案试玩版**，对应游戏 **v2.7.0「接入本地 Fieldlight 3D 渲染引擎」**：在 v2.6.0 的 Poly Haven 写实场景、五间房精修、18 张 2D 立绘、3D 交互实体与 F 键调查之上，导入本地 **Fieldlight 3D v0.7.0** 通用渲染核心，统一接管画布、循环、三档画质、Bloom/UE4 调色后期与 WebGL 上下文丢失/恢复。

![Fieldlight 3D 接入：画质 / 视觉预设 / 上下文恢复](https://raw.githubusercontent.com/zeroxiyuan/testimony-demo/demo-v2.7/screenshots/engine.jpg)

## 下载

| 版本 | Release 资产 | 说明 |
| --- | --- | --- |
| Windows 便携版 | [Testimony-Demo-Windows.exe](https://github.com/zeroxiyuan/testimony-demo/releases/download/demo-v2.7/Testimony-Demo-Windows.exe) | 约 114MB，双击运行，无需安装 |
| Android 版 | [Testimony-Demo-Android.apk](https://github.com/zeroxiyuan/testimony-demo/releases/download/demo-v2.7/Testimony-Demo-Android.apk) | 约 39MB，Android 7.0+，竖屏，离线 |
| 校验 | [SHA256SUMS.txt](https://github.com/zeroxiyuan/testimony-demo/releases/download/demo-v2.7/SHA256SUMS.txt) | 两个安装包 + 许可说明的 SHA-256 |
| 许可说明 | [THIRD_PARTY_NOTICES.md](https://github.com/zeroxiyuan/testimony-demo/releases/download/demo-v2.7/THIRD_PARTY_NOTICES.md) | Fieldlight MIT / Electron / Chromium / FFmpeg 许可 |

## v2.7.0：本地 Fieldlight 3D 渲染引擎

![v2.7.0 五间房实拍](https://raw.githubusercontent.com/zeroxiyuan/testimony-demo/demo-v2.7/screenshots/rooms.jpg)

- **导入方式**：工作区本地引擎 [fieldlight-3d](https://github.com/zeroxiyuan/fieldlight-3d) **v0.7.0（MIT）** 以 vendored 依赖放入 `source/vendor/fieldlight-3d/`（`file:vendor/fieldlight-3d`）；`npm ci` 通过 lockfile 安装，esbuild 在构建时把它打进 `field.js`，运行包不增加外部文件。
- **接管范围**：`FieldlightRenderer` 负责 `.fl-canvas`、`WebGLRenderer`（ACES Filmic / sRGB / PCFSoft 阴影）、相机尺寸与 `ResizeObserver`、rAF 循环、三档画质、Bloom/OutputPass 4×MSAA HDR 后期、曝光门控、整帧统计与 WebGL 上下文丢失/自动恢复。游戏保留自己的五间房 builder、11 个写实模型、18 张 2D 立绘、3D 实体/F 键/卷宗逻辑。
- **三档画质**：`low`（DPR≤1、阴影 512、无后期）· `medium`（DPR≤1.75、阴影 1024、直渲）· `high`（Bloom + OutputPass HDR 后期）。桌面默认 `high`（Bloom），触屏默认 `medium`；未显式指定 `?quality=` 时，实测帧率过低会自动 `high → medium → low`，指定后锁定。
- **视觉预设**：`fieldlight`（默认：克制 Bloom + 原 CSS 暗角）与 `ue4`（Bloom 0.45/0.6/0.8 + 暗角 0.4 + 轻颗粒 + 饱和 1.05/对比 1.04 + 冷暖分离色调；自动隐藏 CSS 暗角避免双重压暗）。`?visual=ue4` 可切。
- **URL 参数**：`?quality=low|medium|high`（别名 `q`）与 `?visual=fieldlight|ue4`（别名 `v`），例如 `?field=1&test=1&quality=high&visual=ue4`。
- **WebGL 上下文丢失/恢复**：丢失时显示“图形上下文中断，正在恢复…”并释放画布；恢复时引擎重建渲染器/画布/后期，输入（容器事件委托 + 动态 canvas）与 3D 实体瞄准继续可用；画质切换同步 512/1024 阴影预算。
- **1:1 分辨率**：抵消页面 `body zoom:1.2`：1440×900 视口画布缓冲保持 1440×900；手机 390×844 实测缓冲 468×1013（1.2× 超采样）。
- **调试接口**：`window.__v2Render`（version / quality / visual / stats / setQuality / setVisual / loseContext / restoreContext / autoQuality / shadowMaps 等）；`__v2Aim` 追加 renderInfo / quality / visual。
- **边界**：只用通用渲染核心，不引入 `InvestigationEngine` 调查层——游戏已有自己的卷宗/F 键/立绘/2D 回退/存档，避免双份状态。`field.js` 只增约 57KB。
- **兼容**：需要 WebGL2；无 WebGL2 或初始化失败仍走原 2D 现场 fallback；普通浏览器 `file://` 保留程序化家具/立绘占位卡；旧存档可用。
- **版本**：Windows/完整版 `v2.7.0`；Android `2.3-demo` / versionCode 14。试玩范围仍为两天两案、20 小时。

## 保留的 v2.6.0 写实场景

- **11 个 Poly Haven CC0 写实道具**（贴图 ≤512px，6.8MB）：木桌、白漆椅、复古油灯、百科全书、卷宗夹、木桶、木箱、马灯、旧轮胎、手推车、撬棍；模型加载成功后替换同位置程序化家具，失败/`file://` 自动回退。
- **五间房精修**：客厅布艺扶手椅/圆几/挂钟/盆栽/几何纹地毯；书房《城关镇》手绘地图/废纸篓/卷宗捆/印章；厨房釉面砖挡板/开放搁板/三屉竹蒸笼/柴火；花园井亭/井沿压石/井台石板/辘轳/白漆椅/南瓜/柴垛/炊烟；车库真轮胎/卡车细节/工具板/手推车/油渍/高窗；木/水泥墙裙、顶角线、窗台窗楣、接触阴影、分区补光与做旧调色。
- **修复**：车库“车斗”碰撞盒挡住车库门射线的问题已收紧，10 个看/查实体都能命中。

## 验证

- `npm run typecheck`；`npx vitest run` **312/312**。
- `smoke:field`（file:// 回退）7 组、`errors: 0`；`smoke:field-models` 五间房 22 项模型加载 + 10 个实体、`errors: 0`。
- 新增 `smoke:field-engine`：v0.7.0 接管 / high Bloom / ue4 调色+CSS 暗角让位 / low·medium·high 与 512·1024 阴影联动 / 上下文丢失→恢复→继续瞄准，**0 报错**。
- Edge 正常模式与打包 Electron 实测指针锁定/环顾/Esc；SwiftShader 下自动降档 high→medium→low；打包完整版/试玩版 asar 内引擎、写实模型、F 弹层、上下文恢复通过、0 报错。
- APK：`aapt2` 确认 `2.3-demo / versionCode 14`；18 张立绘 + 11 个模型（62 文件/40 贴图）、无多余 GLB；`apksigner verify` 通过。
- CI 将重新执行 `npm ci`、`npm test` 并从本轮源码构建 Windows/Android 资产。

## 已知限制

- **旧 Android WebView**：Android 9 模拟器（WebView 66 / 软件 GPU）上，v2.5.0 / v2.6.0 / v2.7.0 进入 3D 现场都会崩溃（`libwebviewchromium`；旧备份同样可复现），属于旧 WebView/软件 GPU 的既有环境限制。APK 已验证安装、启动到封面、资源与签名；现场模式建议使用支持 WebGL2 的现代 Android System WebView / 真机。**尚未在实体 Android 手机上实测。**
- 软件渲染（SwiftShader）下 high+Bloom 帧率很低，游戏会自动降档；低端真机未逐档做基准。`?quality=high` 可锁定。
- 普通浏览器 `file://` 不会加载 glTF，自动回退程序化家具与立绘占位卡；请用 exe、APK 或本地 HTTP。
- 2D 立绘为静态平面（轻微呼吸/摇摆），无口型、眨眼、转身动画。

## 许可与来源

- **Fieldlight 3D v0.7.0**：**MIT**，© 2027 Fieldlight 3D contributors；来源 https://github.com/zeroxiyuan/fieldlight-3d ；许可原文随源码在 `source/vendor/fieldlight-3d/LICENSE`。两处 host 兼容补丁（类型 `.js` 后缀、关闭生产 shader 日志采集）见 `VENDORED.md`。
- Poly Haven 模型/贴图 **CC0**；人物立绘由项目作者用豆包 Seedream 生成并提供（发行前请自行确认图片条款）；音乐见 [MUSIC-CREDITS.md](https://github.com/zeroxiyuan/testimony-demo/blob/main/MUSIC-CREDITS.md)；Windows 版 FFmpeg/Electron/Chromium 许可见随包 [THIRD_PARTY_NOTICES.md](https://github.com/zeroxiyuan/testimony-demo/releases/download/demo-v2.7/THIRD_PARTY_NOTICES.md)。
