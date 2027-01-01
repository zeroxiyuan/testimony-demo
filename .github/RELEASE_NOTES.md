# 证词 · 试玩版 demo-v2.6（前两天）

> 一九七六年，城关镇。你只有两天，两本案卷，二十个小时。

这是《证词》的 **两天两案试玩版**，对应游戏 **v2.6.0「3D 场景建模升级」**。本轮把五间可环顾的第一人称 3D 房间从程序化白盒升级为“程序化结构 + Poly Haven CC0 写实道具 + 全屋细节”，同时保留 2D 正式立绘、3D 交互实体、鼠标同步准心与 F 键调查。

## 下载

| 版本 | Release 资产 | 说明 |
| --- | --- | --- |
| Windows 便携版 | [Testimony-Demo-Windows.exe](https://github.com/zeroxiyuan/testimony-demo/releases/download/demo-v2.6/Testimony-Demo-Windows.exe) | 约 113MB，双击运行，无需安装 |
| Android 版 | [Testimony-Demo-Android.apk](https://github.com/zeroxiyuan/testimony-demo/releases/download/demo-v2.6/Testimony-Demo-Android.apk) | 约 39MB，Android 7.0+，竖屏，离线 |
| 校验 | [SHA256SUMS.txt](https://github.com/zeroxiyuan/testimony-demo/releases/download/demo-v2.6/SHA256SUMS.txt) | 两个安装包 + 许可说明的 SHA-256 |
| 许可说明 | [THIRD_PARTY_NOTICES.md](https://github.com/zeroxiyuan/testimony-demo/releases/download/demo-v2.6/THIRD_PARTY_NOTICES.md) | Electron / Chromium / FFmpeg 许可 |

## v2.6.0：3D 场景建模升级

![v2.6.0 五间房实拍](https://raw.githubusercontent.com/zeroxiyuan/testimony-demo/demo-v2.6/screenshots/rooms.jpg)

- **11 个 Poly Haven CC0 写实道具**：木桌（客厅/书房/厨房/车库工作台）、白漆椅（客厅/书房/花园）、复古油灯、百科全书、卷宗夹、木桶、木箱、马灯、旧轮胎（卡车四轮/备胎/车库旧胎）、手推车、撬棍。贴图压到 512px，共约 6.8MB。
- **加载与回退**：Electron、Android WebView、本地 http 下由 `GLTFLoader` 加载；加载成功后替换同位置、同尺寸的程序化家具；加载失败或普通浏览器 `file://` 自动保留程序化 fallback、不报错。
- **五间房精修**：
  - **客厅**：布艺扶手椅 + 小圆几（卷宗夹/搪瓷缸）+ 老挂钟 + 窗台盆栽 + 几何纹地毯；边柜油灯与补光。
  - **书房**：写实书桌/白漆椅/书/卷宗夹；左墙手绘《城关镇》地图、废纸篓、卷宗捆、印泥印章、几何纹地毯；前椅左移不挡书桌。
  - **厨房**：灶台后釉面砖挡板、后墙开放搁板（陶罐/碗/酱瓶/白瓷罐）、三屉竹蒸笼、柴火堆、木桶/木箱、窗台草药、手织地垫。
  - **花园**：井亭披檐 + 井沿压石/青苔 + 井台石板 + 辘轳摇把；白漆椅、木桶、木箱、南瓜、长凳马灯、柴垛、大青石板、灌木野花、屋顶炊烟。
  - **车库**：卡车新增前挡风/雨刷/引擎盖饰条/车标/轮眉/踏板/油箱/排气管/车牌/轮毂螺栓；四轮换旧轮胎、车斗放木箱；工具板加撬棍、工作台加马灯/零件盘/抹布；手推车、立放/斜靠轮胎、油渍、高窗。
- **收口与光影**：木/水泥墙裙、顶角线、窗台窗楣；径向接触阴影；曝光/环境光与每房 2–3 盏分区补光；白漆椅/松木桌/木箱做旧调色。
- **顺手修复**：车库“车斗”碰撞盒原先会挡住看向“车库门”标记的射线，已收紧到车身高度/车尾，10 个看/查实体都能正常瞄准。
- **版本**：Windows/完整版 `v2.6.0`；Android `2.2-demo` / versionCode 13。试玩范围仍为两天两案、20 小时。

## 从 demo-v1.6 到 demo-v2.6

- **v2.1.x 现场模式**：2D 现场主页 + 第一人称 3D 房间 + 3D 问话；程序化人物、光影与五间房细节；主灯真实投影、浮尘、蒸汽、挂钟与桌面专属道具。
- **v2.2.0 高精度 GLB 人物**：尝试 5 个基础角色覆盖 18 人；因仍显粗糙，v2.3.0 起全部移除。
- **v2.3.0 2D 立绘内嵌 3D**：18 位人物改为立在 3D 书桌后的 2D 透明平面，参与透视并被桌面遮挡。
- **v2.4.0 正式立绘**：豆包 Seedream 5.0 Flash 生成的 18 张立绘接入，绿幕抠图/去水印/放大 1024×1536。
- **v2.5.0 第一人称交互重做**：每房 2 个 3D 交互实体（碰撞盒 + 金色菱形/圆环标记 + 瞄准括号框）；点击锁定指针、未锁定准心跟鼠标；F 键看/查，Esc 释放；移除屏幕热点。
- **v2.6.0 场景建模升级**：本文上节；保留以上全部交互与立绘。
- **六天六案与完整剧情**：v2.0 起扩展为六天六案、完整版；试玩版固定前两天前两案。更早的 v1.3–v1.6 UI/文本/物证随机/Android 黑屏修复记录见仓库 [DEMO.md](https://github.com/zeroxiyuan/testimony-demo/blob/main/DEMO.md)。

## 验证

- `npm run typecheck`；`npx vitest run` **312/312**。
- `smoke:field`（`file://` 程序化回退）7 组 + `errors: 0`。
- `smoke:field-models`（本地 HTTP）：五间房 22 项模型加载、10 个看/查实体命中、`errors: 0`。
- 打包 Electron：完整版/试玩版 exe 从 asar 读取模型；F 弹层、指针锁定、鼠标环顾、Esc 释放、`errors: 0`。
- APK：`aapt2` 确认 `2.2-demo / versionCode 13`；18 张立绘、11 个模型（62 文件/40 贴图）、无多余 GLB；`apksigner verify` 通过。
- CI 将重新执行 `npm ci`、`npm test` 并从本轮源码构建 Windows/Android 资产。

## 已知限制

- **旧 Android WebView**：Android 9 模拟器（WebView 66 / 软件 GPU）上，v2.5.0 与 v2.6.0 进入 3D 现场都会崩溃（`libwebviewchromium`）；用 v2.5.0 备份 APK 可同样复现，属于旧 WebView/软件 GPU 的既有环境限制。APK 已验证安装、启动到封面、资源与签名；现场模式建议使用支持 WebGL2 的现代 Android System WebView / 真机。**尚未在实体 Android 手机上实测。**
- 普通浏览器 `file://` 不会加载 glTF，自动回退程序化家具与立绘占位卡；请用 exe、APK 或本地 HTTP。
- 2D 立绘为静态平面（轻微呼吸/摇摆），无口型、眨眼、转身动画。

## 安装与存档

- Windows：便携版，双击运行；存档写 exe 同目录 `证词试玩记录.json`。
- Android：安装 APK；存档在 WebView `https://app.local` 的 localStorage；卸载会清空存档；权限 INTERNET 仅用于本地虚拟源，不访问外部网络。
- 许可：Poly Haven 模型/贴图 **CC0**；人物立绘由项目作者用豆包 Seedream 生成并提供（发行前请自行确认图片条款）；音乐见 [MUSIC-CREDITS.md](https://github.com/zeroxiyuan/testimony-demo/blob/main/MUSIC-CREDITS.md)；Windows 版 FFmpeg/Electron/Chromium 许可见随包 [THIRD_PARTY_NOTICES.md](https://github.com/zeroxiyuan/testimony-demo/releases/download/demo-v2.6/THIRD_PARTY_NOTICES.md)。
