# Fieldlight 3D

[![CI](https://github.com/zeroxiyuan/fieldlight-3d/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/zeroxiyuan/fieldlight-3d/actions/workflows/ci.yml)
[![Deploy demo to GitHub Pages](https://github.com/zeroxiyuan/fieldlight-3d/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/zeroxiyuan/fieldlight-3d/actions/workflows/pages.yml)

**在线示例（GitHub Pages）**：调查层示例 https://zeroxiyuan.github.io/fieldlight-3d/ · 通用渲染 Studio https://zeroxiyuan.github.io/fieldlight-3d/studio.html · **仓库**：https://github.com/zeroxiyuan/fieldlight-3d

> **通用 Three.js WebGL2 渲染引擎 + 可选第一人称调查层。** 渲染核心（`FieldlightRenderer` + `FieldlightStage`）不依赖任何玩法：它管理画布、相机、渲染循环、画质分档、Bloom / 调色后期、曝光、整帧统计、场景资源生命周期与 WebGL 上下文丢失/恢复；场景内容由宿主用自己的 Three.js 代码或引擎提供的场景助手搭建。第一人称调查玩法（卷宗弹层、准心、F 键、2D 回退）只是建在核心之上的**可选层**，从 `fieldlight-3d/investigation` 引入。
> 当前版本 **v0.7.0**（2027-01-02）· 通用核心 / 可选调查层分层 · 双入口 ESM + 共享 chunks + 类型声明 · 两个示例：无调查逻辑的 Studio 与调查层示例《夜航档案馆》· 三档画质与 Bloom 后期 · `fieldlight` / `ue4` 视觉预设 · 上下文丢失自动恢复 · 键盘焦点循环与辅助技术播报 · 触屏环顾与方向移动。

| 通用渲染 Studio（只用 `FieldlightRenderer` + `FieldlightStage`） | 可选调查层示例《夜航档案馆》 |
| --- | --- |
| ![Fieldlight Studio 通用渲染示例](docs/screenshots/studio.png) | ![Fieldlight 3D 调查层示例：登记室](docs/screenshots/registry.png) |

## 30 秒了解

- **通用渲染核心（入口 `fieldlight-3d`）**：`FieldlightRenderer` 负责 `.fl-canvas` / `WebGLRenderer` / 相机 / rAF 循环 / 画质档 / 后期（Bloom + 按需调色）/ 曝光门控 / 整帧统计 / 上下文丢失与恢复；`FieldlightStage` 是可选场景容器（`Scene` + 贴图/材质库 + 灯光 + `StageKit` + 动画 ticks + 统一 `dispose`）。用你自己的 Three.js 场景也可以，直接 `renderer.setView(scene, camera?)`。
- **可选调查层（入口 `fieldlight-3d/investigation`）**：`InvestigationEngine` 组合核心，增加 `RoomDefinition` 房间装配、`InvestigationStore` 唯一状态源、`InteractableField` 碰撞盒/标记/括号、`AimController` 指针锁定/自由准心/移动/触屏、卷宗弹层、2D 回退、HUD 与无障碍契约。通用入口不包含、也不会导出这些代码。
- **两个示例**：`examples/studio` 是**不经过 `InvestigationEngine`** 的通用渲染示例（没有 `.fl-root`、卷宗、准心、F 键；相机环绕由宿主自己驱动）；`examples/night-archive` 是调查层的第一个消费者（2 间房、4 条调查、原创 2D 立绘）。两者都不进入引擎库产物。
- **3D 能力**：程序化房间外壳、Canvas 材质、暖主光（阴影）+ 冷光 + 补光、台灯/挂钟/浮尘/蒸汽、桌面与书架道具；可选的 2D 透明立绘内嵌 3D（参与透视、被桌面遮挡、缺图自动占位）；可选的碰撞实体 + 金色标记 + 瞄准括号（调查层）。
- **怎么交互（调查层示例）**：点击画面锁定鼠标；未锁定时准心即鼠标（画布内百分比 + NDC 射线）；WASD / 方向键移动；准星对准金色标记按 **F**；**Esc** 释放鼠标或关闭弹层；触屏短按瞄准、单指拖动环顾、按住方向按钮移动，提示变为可点的“点 · 看/查 · …”。
- **怎么兜底**：无 WebGL2、房间构建失败或运行中 WebGL 上下文丢失时，调查层自动进入 **2D 卷宗**（顶栏可手动切换，2D 与 3D 共用同一份“已看/已查”状态）。通用核心本身不含 2D 回退：`start()` 返回 `false` 时由宿主展示静态内容（Studio 会显示状态提示）；上下文丢失后核心会在浏览器恢复时自动重建，宿主可通过回调更新状态。
- **验证**：`tsc` 0 错误；Vitest **61/61**（8 文件）；`npm run verify:lib` **30/30**；Playwright + Edge（SwiftShader）**12/12 组**（11 组调查层行为 + 第 12 组 Studio 通用渲染）；所有场景控制台 error 为 0。真 GPU 采样见 [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md)。

## 分层：通用核心与可选调查层

```text
你的应用 / 本仓示例
  ├─ examples/studio ─────────────────┐  只用通用渲染核心
  └─ examples/night-archive ───────┐  │
                                   ▼  ▼
              可选调查层  fieldlight-3d/investigation
              InvestigationEngine · InvestigationStore · AimController
              InteractableField · prompt · ui.css（HUD / 弹层 / 2D 回退）
                                   │ 组合（不直接持有 WebGLRenderer / PostPipeline / ContextGuard）
                                   ▼
              通用渲染核心  fieldlight-3d
              FieldlightRenderer：画布 / 相机 / 循环 / 画质 / 后期 / 曝光 / 统计 / 上下文
              FieldlightStage：Scene / 贴图库 / 材质库 / 灯光 / StageKit / ticks / dispose
              通用辅助：quality · visual · PostPipeline · TextureLibrary · MaterialLibrary
                        LightingRig · Portrait · movement · capabilities · context
```

**边界规则**：`dist/fieldlight-3d.js` 静态可达代码中不包含 `InvestigationEngine`、`InvestigationStore`、`AimController`、`InteractableField`、`buildPromptText`、`fl-modal` 或卷宗逻辑；`src/engine/investigation.ts` 重新导出通用入口并追加调查层 API；`examples/**` 永不进入库产物。这三条由 `npm run verify:lib` 守护。

## 作为库使用

引擎以 **ESM** 发布到 `dist/`，`three` 与 `three/examples/jsm/*` 保持 external；使用方需要安装 `three@^0.170.0`，并用支持 ESM 的打包器（Vite / esbuild / webpack 等）或 import map 接入。库有两个入口：

| 入口 | 产物 | 内容 |
| --- | --- | --- |
| `fieldlight-3d` | `dist/fieldlight-3d.js` + `dist/types/index.d.ts` | 通用核心与辅助；29 项运行时导出；**不含调查层代码** |
| `fieldlight-3d/investigation` | `dist/fieldlight-3d-investigation.js` + `dist/types/investigation.d.ts` | re-export 通用入口 + 调查层（运行时合计 **37 项** = 通用 29 + 额外 8 项调查 API） |
| `fieldlight-3d/style.css` | `dist/fieldlight-3d.css` | 调查层的 HUD / 弹层 / 2D 回退样式；**只用通用渲染核心时不需要它** |
| 共享产物 | `dist/chunks/*`、`dist/types/**` | 两个入口共享同一份 `FieldlightRenderer`（不重复打包）；内部模块声明齐全 |

### 通用渲染：把场景交给 `FieldlightRenderer`

```ts
import * as THREE from "three";
import { FieldlightRenderer, FieldlightStage } from "fieldlight-3d";

const container = document.getElementById("stage")!; // 需要明确宽高，建议 position: relative/absolute

function buildStage(renderer: FieldlightRenderer): FieldlightStage {
  const world = new FieldlightStage({
    shadowMapSize: renderer.qualityProfile.shadowMapSize, // 画质档的阴影预算
    background: 0x05070a,
    fogColor: 0x06090e,
    fogDensity: 0.018,
    exposure: 1.12,
  });
  const { stage, textures: tx, materials: mats, lighting } = world;
  const wall = mats.standard("wall", { color: 0x2b3038, map: tx.get("plaster", { rx: 3, ry: 2 }) });
  const floor = mats.standard("floor", { color: 0x3d4249, map: tx.get("linoleum", { rx: 5, ry: 5 }) });
  const ceiling = mats.standard("ceiling", { color: 0x13161b, map: tx.get("plaster", { rx: 2, ry: 2 }) });
  const trim = mats.standard("trim", { color: 0x6f532b, metalness: 0.72, roughness: 0.38 });
  stage.shell({ width: 11, depth: 11, height: 5.2, wall, floor, ceiling, skirting: trim });

  const hero = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.5, 2),
    mats.standard("hero", { color: 0xffc57c, metalness: 0.8, roughness: 0.25, emissive: 0xff9d42, emissiveIntensity: 1.2 }),
  );
  hero.position.y = 1.6;
  world.add(hero);

  lighting.addWarmSpot({ position: [3.2, 4.5, 3.4], target: [0, 1.45, 0], intensity: 105, angle: 0.58, penumbra: 0.8 });
  lighting.addCoolDirectional({ position: [-4.2, 3.6, -3.8], target: [0, 1.4, 0], color: 0x7ea6ff, intensity: 1.55 });
  return world;
}

const renderer = new FieldlightRenderer({
  container,
  quality: "high", // low / medium / high（默认 high）
  visual: "fieldlight", // fieldlight（默认）/ ue4
  fov: 42,
  canvasLabel: "产品展示场景",
  callbacks: {
    // 阴影预算变化时由宿主重建场景；像素比/后期/调色切换由核心即时生效
    onQualityChange: (change) => { if (change.shadowMapSizeChanged) rebuild(); },
  },
});

let world = buildStage(renderer);
renderer.addFrameTask((frame) => {
  world.update(frame.elapsed, frame.delta); // 先 ticks，再灯光闪烁
  // 相机由宿主驱动：渲染核心不内置控制器
  const angle = frame.elapsed * 0.2;
  renderer.camera.position.set(Math.sin(angle) * 4.4, 2.25, Math.cos(angle) * 4.4);
  renderer.camera.lookAt(0, 1.5, 0);
});
renderer.setView(world.scene);
if (!renderer.start()) container.textContent = "当前环境不支持 WebGL2，可在这里展示静态内容。";

function rebuild(): void {
  const previous = world;
  world = buildStage(renderer);
  renderer.setView(world.scene);
  previous.dispose();
}
```

工作方式：

- **只用一个渲染器**：`FieldlightRenderer` 在容器内创建并管理 `.fl-canvas`（内联铺满容器）、`WebGLRenderer`、默认 `PerspectiveCamera`、ResizeObserver、窗口 resize 监听、rAF 循环与上下文监听。宿主不再 `new WebGLRenderer`；需要自定义相机时传 `camera` 或 `setView(scene, camera)`。
- **`FieldlightStage` 是可选的场景生命周期工具**：它把 `THREE.Scene`、`TextureLibrary`、`MaterialLibrary`、`LightingRig`、`StageKit`、动画 ticks 与 disposers 打包在一起，`update(elapsed, dt)` 先跑 ticks 再更新灯光；`dispose()` 幂等释放几何/材质/贴图/材质库并清空场景（Sprite 的共享内部几何不释放）。不用它时，把任意 `THREE.Scene` 交给 `setView()`，资源由宿主自行释放。
- **画质/预设**：`renderer.setQuality("low" | "medium" | "high")` 即时调整像素比与后期，并在 `onQualityChange({ shadowMapSizeChanged, ... })` 告知是否需要按新阴影预算重建场景；`renderer.setVisual("fieldlight" | "ue4")` 按需插入/移除调色通道，不重建场景。`renderer.getStats()` 返回与 `RenderStats` 相同的整帧统计（calls/triangles/fps/frameMs/pixelRatio/exposure/quality/post/visual/grade）。
- **上下文与失败**：`start()` 在无法创建 WebGL2 渲染器时返回 `false`（不抛异常），宿主自行展示静态内容或替代视图；`initialize()` 可预检。运行中 `webglcontextlost` 时核心停止循环、释放后期/渲染器/画布并触发 `onContextLost`；浏览器恢复后核心自动重建渲染器与画布、重新接管视图并继续循环，同时触发 `onContextRestored`。通用核心**不做 2D 回退**。
- **帧任务与生命周期**：`addFrameTask` 返回取消函数；每帧 `frame = { elapsed, delta, renderer, scene, camera }`，`delta ≤ 0.05s`，`elapsed` 在 `setView()` 时重置。`renderer.stop()` 停循环但保留视图与资源；`dispose()` 移除画布、监听与全部内部资源（不会自动 dispose 宿主场景）。
- **无障碍**：`canvasLabel` 设置画布 `aria-label`；`canvasFocusable: true` 让画布可 Tab 聚焦（调查层使用；纯展示可保持默认 `false`）。

不用 `FieldlightStage` 的最小形态：

```ts
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
camera.position.set(0, 1.6, 4);
const renderer = new FieldlightRenderer({ container, scene, camera, canvasFocusable: true });
renderer.addFrameTask(({ elapsed, delta }) => { /* 更新你自己的场景 */ });
if (!renderer.start()) { /* 展示静态回退 */ }
// 切换场景：renderer.setView(nextScene)；资源生命周期由宿主自己管理。
```

### 可选调查层：第一人称调查

```ts
import { InvestigationEngine, createPortrait, type RoomDefinition } from "fieldlight-3d/investigation";
import "fieldlight-3d/style.css"; // 调查层 HUD / 弹层 / 2D 回退样式

const engine = new InvestigationEngine({
  container: document.getElementById("stage")!,
  rooms: [room],
  // 可选：initialRoom, fov, testMode, forceFallback, assetBase, storageKey,
  //       quality: "high", visual: "fieldlight",
  //       callbacks: { onSnapshot, onOpenEntry, onCloseEntry, onContextLost, onContextRestored }
});
```

`InvestigationEngine` 组合 `FieldlightRenderer` 与 `FieldlightStage`，自身只负责调查层：状态仓库、房间内容装配、准心/射线/F 键、提示/弹层 HUD、2D 卷宗回退、DOM 无障碍与调试接口。公开方法：`switchRoom`、`setMode`、`setQuality`、`setVisual`、`openEntry`、`closeModal`、`resetProgress`、`getSnapshot`、`getDebugApi`、`dispose`。房间定义与完整字段见下方“调查层用法速览”；`examples/night-archive/` 是可直接运行的消费者。

### 包结构、构建与校验

- `package.json`：`main/module → ./dist/fieldlight-3d.js`、`types → ./dist/types/index.d.ts`、`exports["."]`、`exports["./investigation"]`、`exports["./style.css"]`；`files` 列出两个 JS 入口及其 source map、`dist/chunks`、CSS、`dist/types`、README/LICENSE/CREDITS。
- `npm run build` 一次生成：示例站点（`dist/index.html` + `dist/assets/app.*`、`dist/studio.html` + `dist/assets/studio.*`）与引擎库（通用入口、调查层入口、共享 chunks、类型声明、库 CSS）；`three` 在示例站点里被打包以便离线打开，在库产物中保持 external。
- `npm run verify:lib`（已含在 `npm run check`）在 Node 中直接导入两个入口，核对 30 项：双入口文件/类型/CSS 存在；通用入口 **29 项导出**且不导出调查层 API；investigation 入口 **10 项代表导出**抽检齐全（8 项调查层 API + 复用的 `FieldlightRenderer`/`ENGINE_VERSION`；运行时合计 37 项 = 通用 29 + 额外 8 项调查 API）；两入口 `ENGINE_VERSION` 与 `package.json` 一致（0.7.0）；`FieldlightRenderer` 为同一引用（共享 chunks，不重复打包）；通用入口静态可达代码不含调查/卷宗/弹层逻辑；库内不含示例内容（含 Studio）；`three` external；chunks 存在；类型入口与核心声明齐全；`exports`/`files`/dependencies 正确；旧来源资产与引用不存在。
- 当前包保留 `private: true` 以防误发布；准备发布到 registry 时移除该字段并确认包名可用，可先用 `npm pack --dry-run` 检查包内容。
- 库只包含 `src/engine/**`；示例的 `index.html`、Studio 页面/CSS、房间 builder、示例故事与演示立绘不进入发布包。`examples/night-archive` 与 `examples/studio` 都只通过公共入口消费引擎。

## 两个示例

### 通用渲染 Studio（`examples/studio`）

- **只用通用核心**：`FieldlightRenderer` + `FieldlightStage` + 宿主自己的 Three.js 场景（11×11×5.2m 摄影棚、底座、黄铜/琥珀色悬浮二十面体+环+球、暖主光 105、冷方向光、补光、浮尘、glow、立体说明 HUD）。没有 `InvestigationEngine`、`.fl-root`、卷宗、准心或 F 键；页面加载后 `.fl-root` / `.fl-modal` / `.fl-prompt` 数量均为 0（E2E 第 12 组断言）。
- **宿主自己管相机与交互**：相机缓慢环绕与装置旋转都在 `addFrameTask` 中完成；顶栏按钮切换 `[data-quality]` 与 `[data-visual]`；`onQualityChange` 在阴影预算变化时重建场景，`onVisualChange` 同步按钮/状态；统计 HUD 由宿主用 `renderer.getStats()` 定时刷新。
- **上下文丢失/恢复**：`onContextLost` 显示“WebGL 上下文中断”；恢复后核心自动重建画布与渲染器并继续渲染，`onContextRestored` 更新状态；`window.__studio.loseContext()/restoreContext()` 与调查层一样走 `WEBGL_lose_context`。
- **URL 参数**：`/studio.html?quality=low|medium|high&visual=fieldlight|ue4`（别名 `q`/`v`；非法值回退 high/fieldlight）。
- **在线**：https://zeroxiyuan.github.io/fieldlight-3d/studio.html ；本地 `npm run dev` 后访问 `http://127.0.0.1:4173/studio.html`。
- 调试接口（页面始终暴露，供 E2E 与排查）：`window.__studio = { ready, renderer(), quality(), visual(), setQuality(tier), setVisual(preset), loseContext(), restoreContext(), camera() }`。

### 可选调查层示例《夜航档案馆》（`examples/night-archive`）

- 2 间房、4 个可调查条目：登记室（窗边 / 桌面卷宗）+ 档案库（丙字档案柜 / 封存木箱）；程序化书脊、档案盒、铜牌、封条、纸堆、茶杯、蒸汽、浮尘、挂钟、台灯、吊灯；原创 2:3 矢量插画立绘 `archivist.png`（角色“陆观澜”）。
- 通过 `fieldlight-3d/investigation` 接入；宿主负责顶栏、房间标签、进度、2D 切换、URL 参数、`window.__fieldlight`、`sessionStorage` 进度与重置。
- **在线**：https://zeroxiyuan.github.io/fieldlight-3d/ 。

| 示例·登记室 | 示例·档案库 | 2D 回退 | Studio · ue4 |
| --- | --- | --- | --- |
| ![登记室](docs/screenshots/registry.png) | ![档案库](docs/screenshots/archive.png) | ![2D 回退](docs/screenshots/fallback.png) | ![Studio ue4](docs/screenshots/studio-ue4.png) |

## 适用边界：先确认它是不是你要的“3D 引擎”

**适合**

- 任何需要 WebGL2 / Three.js 场景的项目：程序化室内、展台、产品/数据可视化、互动叙事现场——只要把场景交给 `FieldlightRenderer`，就能统一获得画布/循环/画质分档/Bloom+调色后期/上下文恢复/统计/场景资源释放；配合 `FieldlightStage` 与 `StageKit` 可直接搭程序化房间与灯光。
- 需要“无 WebGL2 也能读完内容”的第一人称调查/叙事现场：使用可选调查层，得到房间切换、准心/射线/F 键、卷宗弹层、2D 回退、焦点循环与播报。
- 团队没有 3D 角色美术，但愿意用 2D 透明立绘承担人物精度（立绘是通用辅助 `createPortrait`，调查层示例中有完整用法）。
- 想把“程序化房间 + 光影 + 画质/后期 + 可选调查交互 + 自动化验证”作为可拆分的模块复用到其他项目。

**不适合（当前版本的非目标）**

- 不是完整 PBR / 游戏引擎或场景编辑器：没有 GLTF/GLB 资产管线、骨骼动画、物理引擎、地形/开放世界流式加载、全局光照；不内置相机控制器、资产加载器或 UI 框架——这些由宿主或路线图任务补齐。后期只有 Bloom 与可选的调色通道（暗角/颗粒/分离色调），没有 SSAO、景深或光线追踪；也没有 WebGL1 支持。
- 不是对话/角色扮演/任务系统：没有立绘表情切换、口型、对话栈或任务状态；调查层只有交互条目与卷宗弹层。
- 不是完整打包工程：当前只交付静态 Web 示例站点与 ESM 库；Electron / Android WebView 打包尚未接入（见路线图）。
- 调查层的默认文案与美术是中文调查场景（如“看/查/卷宗”）；需要其他领域语言时请替换 UI 文案或按路线图做可定制化（通用核心本身没有文案）。

## 当前已实现（v0.7.0）

| 层 | 已实现 | 关键文件 |
| --- | --- | --- |
| 通用渲染核心 | `FieldlightRenderer`：容器内创建/管理画布与 `WebGLRenderer`（antialias、ACESFilmic、sRGB、PCFSoft 阴影）；`PerspectiveCamera`（fov 可配）；rAF 循环 + `addFrameTask`；ResizeObserver + window resize；像素比按画质档夹取；整帧统计（`renderer.info.autoReset=false`，每帧手动 reset）；运行时 `setQuality` / `setVisual`；曝光门控 `scaledExposure(base, exposureScaleFor(post, style))`；WebGL 上下文丢失释放与恢复自动重建；`loseContext()/restoreContext()`、`initialize()`、`renderOnce()`、`stop()`、`dispose()` | [`FieldlightRenderer.ts`](src/engine/core/FieldlightRenderer.ts) |
| 通用场景容器 | `FieldlightStage`：`Scene` + `TextureLibrary` + `MaterialLibrary` + `LightingRig` + `StageKit` + ticks/disposers；可配 `background`（`null` 不设）、`fogColor/fogDensity`（0 关闭）、`exposure`、`shadowMapSize`、`lighting`；`add/animate/onDispose/setExposure/update/dispose`；幂等 `dispose` 释放 disposers、Mesh/Points/Line 几何、材质、贴图/材质库并清空场景；实现 `RoomBuildContext` | [`FieldlightStage.ts`](src/engine/core/FieldlightStage.ts) |
| 渲染管线与画质 | 三档画质 `low/medium/high`（像素比上限 1/1.75/1.75、阴影 512/1024/1024、后期 关/关/开）；high 档 `EffectComposer`：RenderPass → UnrealBloom（半分辨率 mip 链）→ 调色通道（按需）→ OutputPass，HDR 半浮点目标 + 4×MSAA；后期创建失败自动降级直渲；`setQuality()` 运行时切换，阴影变化通过 `onQualityChange.shadowMapSizeChanged` 通知宿主重建场景（保留进度）；统计字段见 `RenderStats`（含 exposure/quality/post/visual/grade） | [`quality.ts`](src/engine/core/quality.ts) · [`PostPipeline.ts`](src/engine/core/PostPipeline.ts) |
| 视觉预设 | `fieldlight`（默认，无调色通道，画面等价 v0.2.0 直渲+Bloom）与 `ue4`（风格化电影感：曝光 ×1.06、Bloom 0.45/0.6/0.8、暗角 0.4、轻颗粒、饱和 1.05/对比 1.04、冷暖分离色调）；调色作用于线性 HDR（ACES 之前）；**曝光倍率只在后期激活时生效**，直渲/后期失败/2D 回退保持场景基准曝光；`setVisual()` 运行时切换，按需插入 **或移除** 调色通道、不残留中性全屏 pass；`?visual=`/`?v=` 直达，非法值回退 fieldlight | [`visual.ts`](src/engine/core/visual.ts) · [`PostPipeline.ts`](src/engine/core/PostPipeline.ts) |
| 上下文健壮性 | **通用核心**：`ContextGuard` 监听画布 `webglcontextlost/restored`（lost 时 `preventDefault` 保留恢复机会）；丢失自动停循环、回调 `onContextLost`、释放 post/renderer/canvas；恢复时回调 `onContextRestored`，若此前处于运行且仍有视图则自动新建渲染器/后期/画布并恢复循环。**调查层**：丢失时退 2D 卷宗（保留进度），恢复后自动回 3D 并重建房间；调试接口 `loseContext()/restoreContext()` | [`context.ts`](src/engine/core/context.ts) · [`FieldlightRenderer.ts`](src/engine/core/FieldlightRenderer.ts) · [`InvestigationEngine.ts`](src/engine/core/InvestigationEngine.ts) |
| 可选调查层 | `InvestigationEngine`：组合 `FieldlightRenderer` + `FieldlightStage` 的可选调查层（不再直接持有 WebGLRenderer/PostPipeline/ContextGuard）；`ActiveRoom = { room, world: FieldlightStage, field: InteractableField }`；负责房间切换、模式切换、准心/F 键、HUD/弹层、2D 回退、无障碍、`getDebugApi()` 与资源释放；`buildCurrentRoom` 中 `renderer.initialize → build Stage → room.build(stage) → InteractableField → setView → AimController → start`；失败 `failToFallback()` | [`InvestigationEngine.ts`](src/engine/core/InvestigationEngine.ts) · [`investigation.ts`](src/engine/investigation.ts) |
| 状态（调查层） | 唯一事实来源：当前房间、已阅集合、聚焦、弹层、指针锁定、模式；`openEntry` 立即写“已看/已查”；`EngineOptions.storageKey` 可选启用 `sessionStorage`，示例默认开启并支持顶栏重置；只保存已阅集合 | [`InvestigationStore.ts`](src/engine/state/InvestigationStore.ts) |
| 程序化世界（通用辅助） | 11 种 CanvasTexture（灰泥/木纹/深木/地板/砖/纸/布/亚麻油毡/夜空/钟面/光晕）；固定种子 PRNG；`StageKit` 提供 box/cylinder/sphere/plane/group/glow/shell/windowAt/clock/dust/steam | [`textures.ts`](src/engine/world/textures.ts) · [`stage.ts`](src/engine/world/stage.ts) · [`materials.ts`](src/engine/world/materials.ts) |
| 灯光（通用辅助） | 暖主光 `SpotLight`（默认 1024 阴影、bias/normalBias 已调；由 Stage 注入画质档阴影预算）+ 冷色 `DirectionalLight`（可开阴影）+ 低强度补光 `PointLight`；灯丝轻微闪烁；示例房间只放 1 盏投影灯 | [`rig.ts`](src/engine/lighting/rig.ts) |
| 2D 立绘内嵌 3D（通用辅助） | `PlaneGeometry` + `MeshBasicMaterial`（transparent、alphaTest 0.03、depthWrite:false、toneMapped:false、DoubleSide）；原生 `Image` → `new THREE.Texture(img)`，不走 `TextureLoader`；缺图/`file://`/异常 → Canvas“立绘待补”卡；±2.8mm、±0.16° 轻呼吸；占位贴图与成品贴图都经由幂等 cleanup 释放 | [`Portrait.ts`](src/engine/portraits/Portrait.ts) · [`placeholder.ts`](src/engine/portraits/placeholder.ts) |
| 3D 交互实体（调查层） | 每条约三件套：不可见材质碰撞盒（`MeshBasicMaterial({ visible:false })`，**不是** `mesh.visible=false`）、八面体+圆环金色标记（完成后转青绿、缩小到 0.86、转速 0.75→0.28）、8 角 3D 括号（`LineSegments`、`depthTest:false`） | [`Interactables.ts`](src/engine/interaction/Interactables.ts) |
| 输入与瞄准（调查层） | 指针锁定 / Esc 释放；未锁定时准心按画布百分比定位并用 NDC 做射线；鼠标拖拽环顾（`?test=1` 或指针锁定不可用时）；触屏短按瞄准、单指超阈值拖动环顾、四方向按钮按住移动（支持多指组合）；WASD/方向键与触屏移动共用碰撞解算（矩形边界 + AABB 障碍贴边停止/滑移）；每帧最多一次射线，仅聚焦变化才通知 | [`AimController.ts`](src/engine/interaction/AimController.ts) · [`movement.ts`](src/engine/interaction/movement.ts) |
| 提示与弹层（调查层） | 提示 `F · 看/再看/查/再查 · 标签`（触屏 `点`）；提示与顶栏进度使用原子化 `aria-live="polite"`，仅文案变化时重写；弹层两段式正文 + meta 标签，标题/正文通过 `aria-labelledby/aria-describedby` 关联；打开即退出指针锁定并清空聚焦；打开后焦点到关闭按钮，Tab/Shift+Tab 在卡片内正反向循环；关闭时 Store 清空聚焦、恢复画布或回退条目焦点并刷新自由准心，随后按真实鼠标位置重新射线；底部抽屉在 ≤640px 生效 | [`InvestigationEngine.ts`](src/engine/core/InvestigationEngine.ts) · [`ui.css`](src/engine/ui.css) · [`prompt.ts`](src/engine/interaction/prompt.ts) |
| 2D 回退（调查层） | 无 WebGL2 自动进入；`?fallback=1` 可强制；房间/条目/状态/弹层/键盘 Enter/焦点回归均可读；条目列表带房间名与条目数的可访问名称；WebGL2 存在时可切回 3D 且状态保留；示例的上下文中断提示在 2D 交互期间持续保留，回到 3D 或恢复后清除 | [`InvestigationEngine.ts`](src/engine/core/InvestigationEngine.ts) · [`examples/night-archive/main.ts`](examples/night-archive/main.ts) |
| 示例应用 | **Studio**：纯通用核心的摄影棚与悬浮金属装置（程序化房间、暖/冷光、浮尘、glow、宿主运镜、画质/预设 HUD、上下文恢复）；**《夜航档案馆》**：调查层示例（2 间房 / 4 条调查、完整顶栏与持久化、原创立绘） | [`examples/studio/`](examples/studio/) · [`examples/night-archive/`](examples/night-archive/) · [`design/archivist-portrait.svg`](design/archivist-portrait.svg) |
| 库与发布 | 示例站点 IIFE（双入口）与引擎库 ESM（双入口 + 共享 chunks）分别构建；类型声明仅从 `src/engine` 生成；`exports/files` 元数据；`verify:lib` 30 项校验（库导入、双入口导出、版本、external 依赖、声明/样式、共享 chunk、示例隔离与旧来源扫描）；Git 版本管理基线 | [`tools/build.mjs`](tools/build.mjs) · [`tools/verify-library.mjs`](tools/verify-library.mjs) · [`package.json`](package.json) |
| 验证 | Vitest 61 条 / 8 文件（状态/提示/随机数/碰撞/画质档/视觉预设/上下文监听/FieldlightStage）；`tools/e2e.mjs` 12 组行为断言（含 Studio 通用渲染组）；E2E 自动重建 `dist/` 并生成 `docs/screenshots/*.png`；`tools/perf.mjs` 真 GPU 采样（拒绝软件渲染器），基线见 `docs/PERFORMANCE.md` §4 | [`tests/`](tests/) · [`e2e.mjs`](tools/e2e.mjs) · [`perf.mjs`](tools/perf.mjs) |

## 快速开始

环境：Node.js ≥ 20（开发时使用 v24）；Windows 上已安装 Microsoft Edge 或 Chrome（E2E、性能采样与立绘渲染需要）。

```powershell
cd E:\workplace\fieldlight-3d
npm install

npm run dev        # 监听构建 + 本地服务器：http://127.0.0.1:4173/（调查层示例）与 /studio.html（通用渲染示例）
npm run build      # 生成 dist/：双示例站点 + 引擎库（双入口 ESM / d.ts / CSS / chunks）
npm run preview    # 静态预览 dist/（先 build；默认同样 4173）

npm run typecheck  # tsc --noEmit（src、examples、tests）
npm test           # Vitest：8 个文件 / 61 条
npm run verify:lib # 独立发布校验（30 项）
npm run test:e2e   # 自动重建 + 启服务 + 无头 Edge；可用 EDGE_PATH 指定浏览器；12 组
npm run perf       # 真 GPU 性能采样（要求硬件 GPU，SwiftShader 会被拒绝）；写 docs/performance-latest.json + perf-* 截图
npm run assets:portrait  # 从 design/archivist-portrait.svg 重新渲染原创透明立绘
npm run check      # typecheck → test → build → verify:lib → test:e2e 全链路
```

端口占用时：`npm run dev -- --port=4180` 或 `npm run preview -- --port=4180`。E2E 端口用环境变量 `E2E_PORT` 覆盖。

> 示例站点的构建语法目标是 `chrome51`（esbuild `target`），但 Three r170 运行时只支持 WebGL2；无 WebGL2 的旧 WebView 会进入 2D 卷宗（调查层示例）或显示静态提示（Studio），而不是运行 3D。引擎库本身的 ESM 目标是 `es2020`。

### 自动化工作流

- **CI**（[`.github/workflows/ci.yml`](.github/workflows/ci.yml)）：push 到 `main`、Pull Request 或手动触发；`windows-latest` + Node 24；依次执行 `npm ci`、typecheck、**61 条单测**、build、`verify:lib`（30 项）、**12 组浏览器 E2E**；成功后上传 `fieldlight-3d-dist`（双示例站点 + 双入口引擎库 + 声明 + CSS + chunks）与 `fieldlight-3d-evidence`（截图与性能数据，含 `studio.png` / `studio-ue4.png`）artifacts。
- **GitHub Pages**（[`.github/workflows/pages.yml`](.github/workflows/pages.yml)）：push 到 `main` 或手动触发；`ubuntu-latest` + Node 24；`npm ci → build → verify:lib` 后把整个 `dist/` 部署到 https://zeroxiyuan.github.io/fieldlight-3d/ （调查层示例在根路径，Studio 在 `/studio.html`）。
- **本地等价全链路**：`npm run check`（typecheck → test → build → verify:lib → test:e2e）。逐项命令见上；CI 不运行 `npm run perf`（性能采样需要真实 GPU，GitHub 托管 runner 不满足）。

### URL 参数（调查层示例）

| 参数 | 行为 | 用途 |
| --- | --- | --- |
| `?test=1` | **禁用指针锁定**（保留拖拽环顾），保留自由准心；暴露 `window.__fieldlight` | E2E、无头测试、可重复的瞄准断言 |
| `?debug=1` | 正常交互（指针锁定仍然启用），但暴露 `window.__fieldlight` | 排查正常模式下的指针锁定 / 聚焦 / 相机；不要与 `?test=1` 混用 |
| `?fallback=1` 或 `?mode=2d` | 从 2D 卷宗启动；若硬件支持 WebGL2，顶栏按钮可切回 3D | 验证回退界面、低带宽/低性能设备手动降级 |
| `?room=archive` | 初始房间改为档案库（默认登记室） | 直达截图 / 调试 |
| `?quality=low\|medium\|high`（别名 `?q=`） | 画质档：low=像素比 1/阴影 512/无后期；medium=1.75/1024/无后期；high=medium+Bloom 后期（**默认**）；非法值按 high | 低性能设备降级、画质对比、性能基线 |
| `?visual=fieldlight\|ue4`（别名 `?v=`） | 视觉预设：fieldlight=默认画面（**默认**）；ue4=电影级观感（仅在后期激活时影响曝光/Bloom/暗角/颗粒/分离色调）；非法值按 fieldlight | 风格对比、截图 |

示例：`http://127.0.0.1:4173/?test=1&room=archive`、`http://127.0.0.1:4173/?debug=1`、`http://127.0.0.1:4173/?fallback=1`、`http://127.0.0.1:4173/?quality=low`、`http://127.0.0.1:4173/?visual=ue4`。Studio 示例只识别 `quality`/`visual`（及 `q`/`v` 别名），见上方“两个示例”。

## 操作方式（调查层示例）

| 场景 | 操作 |
| --- | --- |
| 进入 3D | 打开页面即进入初始房间；点击画布请求指针锁定（`?test=1` 下不请求） |
| 环顾 | 锁定后移动鼠标；未锁定时拖拽画布（指针锁定被拒绝/不支持时也可用） |
| 瞄准 | 锁定时准心固定在画面中心；未锁定时准心 = 鼠标位置，用画布内百分比定位、按 NDC 做 3D 射线 |
| 移动 | `W A S D` 或方向键；行走受 `bounds` 与 `obstacles` 限制；斜向碰障碍会贴边滑移 |
| 交互 | 准星对准金色标记 → 底部提示 `F · 看/查 · 名称` → 按 **F**；读过后提示变成 `F · 再看/再查 · 名称` |
| 弹层键盘 | 打开后焦点到 `×`；**Tab / Shift+Tab** 在卡片内正反向循环，不会移到顶栏或画布；提示与已阅进度由辅助技术适度播报 |
| 关闭 | 点 `×`、`收起卷宗`、点遮罩，或按 **Esc**；关闭后 3D 焦点回画布、2D 焦点回触发条目，准心回到真实鼠标位置，下一帧按该位置重新射线。用鼠标点了关闭按钮/遮罩后通常要移回目标；按 Esc 时鼠标若仍在标记上会立即重新聚焦（正常现象） |
| 释放 | 指针锁定时按 **Esc**（引擎自己监听并调用 `exitPointerLock`，不依赖浏览器默认行为） |
| 触屏 | 点画布把准心移到触点；单指拖动超过 10px 后环顾，松手不开弹层；提示变为可点的 `点 · 看/查 · 名称`；按住右下方向按钮移动，可多指组合方向，松手即停；不请求指针锁定；弹层贴底出现 |
| 切房 / 回退 | 顶栏房间标签切换；右上角 `2D 卷宗` / `进入 3D 现场` 切换模式；状态跨房间、跨模式保留 |
| 刷新 / 重置 | 示例默认用 `sessionStorage` 保存已阅进度，同一标签页刷新后续读；顶栏“重置”清空本次会话进度，不影响当前房间与显示模式 |
| 自动化模式 | `?test=1` 无指针锁定，可用鼠标直接瞄准；`?debug=1` 可查看状态但仍是真实指针锁定 |

> **Studio 示例没有调查交互**：相机由宿主自动环绕，顶栏按钮切换画质与视觉预设；不请求指针锁定、没有 F 键或卷宗。

## 目录结构

```text
fieldlight-3d/
├─ index.html                       调查层示例的页面外壳（构建为 dist/index.html）
├─ src/engine/                      引擎库（唯一进入发布包的代码）
│  ├─ index.ts                      通用入口（29 项运行时导出；不导出调查层 API）
│  ├─ investigation.ts              可选调查层入口（re-export 通用 + 调查层 API）
│  ├─ core/FieldlightRenderer.ts    通用渲染核心：画布/相机/循环/画质/后期/曝光/统计/上下文
│  ├─ core/FieldlightStage.ts       通用场景容器：Scene + 库 + 灯光 + StageKit + ticks/disposers
│  ├─ core/InvestigationEngine.ts   可选调查层：Store/房间装配/准心-F 键/HUD/2D 回退/调试 API
│  ├─ core/capabilities.ts          WebGL2 探测（通用）
│  ├─ core/quality.ts               画质档纯函数（像素比/阴影/后期预算）
│  ├─ core/PostPipeline.ts          EffectComposer：RenderPass → Bloom → 调色通道（按需）→ OutputPass
│  ├─ core/visual.ts                视觉预设纯函数（参数、暗角归属、曝光门控）
│  ├─ core/context.ts               WebGL 上下文丢失/恢复监听（ContextGuard）
│  ├─ state/InvestigationStore.ts   调查层唯一事实来源
│  ├─ world/textures.ts             CanvasTexture 库 + mulberry32
│  ├─ world/materials.ts            材质缓存与统一释放
│  ├─ world/stage.ts                场景搭建助手（shell/windowAt/clock/dust/steam…）
│  ├─ lighting/rig.ts               暖主光/冷光/补光/闪烁
│  ├─ interaction/Interactables.ts  调查层：碰撞盒 + 标记 + 括号
│  ├─ interaction/AimController.ts  调查层：指针锁定、自由准心、移动、射线、F 键、触屏
│  ├─ interaction/movement.ts       纯函数碰撞解算（通用导出）
│  ├─ interaction/prompt.ts         调查层：提示/状态纯函数
│  ├─ portraits/Portrait.ts         2D 立绘内嵌与加载回退（通用辅助）
│  ├─ portraits/placeholder.ts      Canvas“立绘待补”卡
│  ├─ ui.css                        调查层 HUD / 弹层 / 回退样式（fl- 前缀；发布为 style.css）
│  ├─ types.ts                      公共类型与 ENGINE_VERSION
├─ examples/studio/                 通用渲染示例（只用通用核心；不进入发布包）
│  ├─ index.html · main.ts · styles.css
├─ examples/night-archive/          可选调查层示例（不进入发布包）
│  ├─ main.ts                      宿主：顶栏、房间注册、URL 参数、调试接口
│  ├─ registry.ts / archive.ts     登记室与档案库 builder
│  ├─ props.ts                     标牌/封条/书脊/纸堆示例助手
│  └─ styles.css                   示例外壳与响应式
├─ design/archivist-portrait.svg    演示立绘的原创矢量源文件
├─ public/                          favicon 与示例资产（portraits/archivist.png）
├─ tools/
│  ├─ build.mjs                    双示例站点 + 双入口引擎库 + 类型声明 + 库样式 + chunks
│  ├─ serve.mjs                    本地静态/监听服务（dist/）
│  ├─ e2e.mjs                      Playwright 行为测试（12 组）+ 截图
│  ├─ perf.mjs                     真 GPU 性能采样
│  ├─ verify-library.mjs           独立发布校验（30 项）
│  └─ render-portrait.mjs          SVG → 透明 PNG 立绘
├─ tests/                          Vitest 8 文件 61 条：状态/提示/随机数/碰撞/画质/视觉/上下文/Stage
├─ docs/ARCHITECTURE.md            架构、数据流、生命周期、库边界、构建与测试地图、扩展步骤
├─ docs/ROADMAP.md                 按优先级排列的优化任务单与验收点
├─ docs/PERFORMANCE.md             画质预算、统计口径与性能基线
├─ docs/screenshots/               E2E / 性能采样自动生成的界面证据（含 studio*.png）
├─ .github/workflows/ci.yml        GitHub Actions：类型检查 / 61 单测 / 构建 / 库校验 / 12 组 E2E
├─ .github/workflows/pages.yml     GitHub Actions：构建并部署示例站点与库产物到 GitHub Pages
├─ README.md · CREDITS.md · LICENSE
└─ dist/                           构建产物（已忽略；双示例站点 + 双入口库 + chunks + types + css）
```

## 调查层用法速览：`RoomDefinition` 与调试接口

一个房间就是一份 `RoomDefinition`：内容、出生点、可行走范围、障碍矩形、可调查条目和 `build(ctx)`；调查层负责其余事情。完整可运行示例见 [`examples/night-archive/registry.ts`](examples/night-archive/registry.ts) 与 [`examples/night-archive/archive.ts`](examples/night-archive/archive.ts)。

```ts
import { InvestigationEngine, createPortrait, type RoomDefinition } from "fieldlight-3d/investigation";
import "fieldlight-3d/style.css";

const room: RoomDefinition = {
  id: "my-room",
  name: "我的房间",
  overview: "回退视图里的一句话导览。",
  spawn: { position: [0, 1.62, 2.4], yaw: 0, pitch: -0.05 },
  bounds: { minX: -3, maxX: 3, minZ: -0.5, maxZ: 3 },
  obstacles: [{ minX: -1, maxX: 1, minZ: -2, maxZ: -1 }],
  interactables: [
    {
      id: "my-window",            // 全局唯一
      kind: "look",               // look=看/再看；survey=查/再查
      label: "窗边", title: "夜色", body: "第一段。\n\n第二段。",
      center: [-2.2, 1.84, -3.3], // 碰撞盒中心（世界坐标，米）
      size: [1.9, 1.7, 0.55],     // 碰撞盒尺寸
      marker: [-2.2, 1.9, -2.92]  // 省略时放在碰撞盒 +Z 前方 0.16m
    }
  ],
  build(ctx) {
    const { stage, textures: tx, materials: mats, lighting } = ctx;
    const wall = mats.standard("wall", { color: 0x9e8f7c, map: tx.get("plaster", { rx: 3, ry: 1.5 }) });
    const floor = mats.standard("floor", { color: 0x8a6a49, map: tx.get("floor", { rx: 4, ry: 4 }) });
    const ceiling = mats.standard("ceiling", { color: 0x6d6154, map: tx.get("plaster", { rx: 3, ry: 3 }) });
    const wood = mats.standard("wood", { color: 0x4b3524, map: tx.get("darkwood") });
    stage.shell({ width: 7.2, depth: 7, height: 3.05, wall, floor, ceiling, skirting: wood });
    stage.windowAt({ position: [-2.2, 1.86, -3.44], width: 1.8, height: 1.5, frame: wood });
    lighting.addWarmSpot({ position: [-0.4, 1.2, -1.4], target: [0.3, 1.0, -2.1] });
    // 可选：在 3D 里内嵌 2D 立绘（sources 用真实存在的地址；注意从宿主 public 目录提供资源）
    // const portrait = createPortrait({
    //   sources: ["./assets/portraits/my-character.png"],
    //   position: [0.52, 1.09, -2.28], height: 1.44, label: "角色名",
    // }, { animate: ctx.animate, onDispose: ctx.onDispose });
    // ctx.add(portrait.mesh);
    ctx.setExposure(1.12);
  },
};

const engine = new InvestigationEngine({
  container: document.getElementById("stage")!,
  rooms: [room], testMode: false, forceFallback: false, assetBase: "./assets",
  quality: "high",       // 可选：low/medium/high，默认 high（Bloom 后期）
  visual: "fieldlight",  // 可选：fieldlight（默认）/ ue4（仅后期激活时生效）
  storageKey: "my-story:seen", // 可选：会话内刷新保留已阅；不需要时省略
  callbacks: {
    onSnapshot(snapshot) { console.log(snapshot.seenCount, snapshot.rooms); },
    onOpenEntry(entry, currentRoom) { /* 可选：外部 UI 同步 */ },
  },
});
```

要点：

- `build(ctx)` 是同步的；`ctx` 提供 `scene / root? / textures / materials / lighting / stage / add / animate / onDispose / setExposure`。`root` 现在可选（某些 builder 会把调试信息写进 `dataset`）；`FieldlightStage` 实现了该接口，所以房间 builder 可以直接用 `stage`、`textures`、`materials`、`lighting`。
- `createPortrait()` 返回的 `mesh` **不会自动加入场景**，需要 `ctx.add(portrait.mesh)`；`sources` 按顺序尝试，建议只列真实存在的文件，避免候选 404 在控制台留下网络 error。
- `InteractableField` 在 `build` 之后由调查层自动创建并加入场景；房间 builder 不需要自己加碰撞盒/标记。
- 房间切换/释放：`ActiveRoom.world` 是 `FieldlightStage`；`disposeActiveRoom` 顺序为 `controller.dispose → renderer.stop → renderer.setView(null) → world.dispose`，保证监听、循环、视图与 GPU 资源依次释放。
- 顶栏、进度、模式切换按钮由宿主应用负责（示例见 `examples/night-archive/main.ts`）；调查层只暴露 `onSnapshot` 与调试接口。
- 新房间在宿主的 `rooms` 数组里追加即可；两个示例房间已覆盖“书桌后有立绘”的登记室与“有障碍与工作台”的档案库。

### 调试接口

`window.__fieldlight`（调查层示例宿主在 `?test=1` 或 `?debug=1` 时暴露）：`version`、`rooms()`、`room()`、`focused()`、`entries()`、`state()`、`screen(id)`（把交互标记投影成页面 client 坐标 + `ndcZ/onScreen`）、`crosshair()`（画布内百分比）、`camera()`、`renderInfo()`（calls/triangles/geometries/textures + fps/frameMs/pixelRatio/exposure/quality/post/visual/grade；calls/triangles 为整帧含后期通道的累计值）、`setQuality(tier)`、`setVisual(preset)`、`loseContext()`/`restoreContext()`（经 WEBGL_lose_context 扩展模拟上下文丢失/恢复，扩展不可用返回 false）、`portraitSource()`、`open(id)`、`close()`。

`screen(id)` 只在当前房间、3D 模式下返回；`open/close` 是测试便利方法，生产代码请操作真实输入。正常模式（无 `test/debug`）不暴露该对象。`renderInfo()` 由 `FieldlightRenderer.getStats()` 委托而来；`window.__studio.renderer()` 是同一统计结构。

## 关键不变量（改代码前必读）

**通用核心与分层**

1. **分层边界**：`src/engine/index.ts` 是通用入口，只导出通用核心与辅助；调查层 API 只能从 `fieldlight-3d/investigation` 引入。通用入口静态可达代码不得包含 `InvestigationEngine`/`InvestigationStore`/`AimController`/`InteractableField`/`buildPromptText`，库产物不得含卷宗/弹层逻辑或示例内容（含 Studio）。新增通用模块时同时检查它是否会拉入调查层；新增调查层 API 时只从 `src/engine/investigation.ts` 导出，并同步 `tools/build.mjs`、`tools/verify-library.mjs`、`package.json` 的 `exports/files` 与 README/ARCHITECTURE。
2. **渲染核心唯一持有画布/渲染器**：只有 `FieldlightRenderer` 创建 `WebGLRenderer`、canvas、相机、rAF 循环、`PostPipeline`、`ContextGuard` 与曝光门控；调查层与示例只组合它（`new FieldlightRenderer` / `setView` / `start` / `setQuality` / `setVisual` / `getStats`），不得再 `new WebGLRenderer` / `PostPipeline` / `ContextGuard` 或绕过它直接改 `renderer.info` / `toneMappingExposure`。渲染行为变化必须落在核心并通过 getter/回调/文档暴露。
3. **场景生命周期归 `FieldlightStage`（可选）**：`update(elapsed, dt)` 固定先 ticks 再 `lighting.update`；`dispose()` 幂等且顺序为 disposers（单项抛错不中断）→ Mesh/Points/Line 几何 → 材质 → 贴图/材质库 → `scene.clear()`；Sprite 的共享内部几何不释放。宿主可不用 Stage，把任意 `THREE.Scene` 交给 `setView` 并自行释放；切换 Stage 时先 `setView(newScene)` 再 `old.dispose()`。
4. **通用核心不内置相机控制器、输入或 2D 回退**：相机运镜（Studio 环绕）、WebGL2 失败提示、场景切换由宿主负责；不要把 `AimController`、卷宗、F 键逻辑塞进 `FieldlightRenderer` / `FieldlightStage` / 通用入口。

**调查层契约**

5. **状态只有一个来源**：`InvestigationStore`。任何“已看/已查”的 UI（提示、弹层、3D 标记颜色、2D 列表、顶栏进度）都从它派生；不要在其他模块另存一份 `seen`。
6. **碰撞盒用 `material.visible=false`**，不是 `mesh.visible=false`；否则 Raycaster 行为会变化。标记与括号不是碰撞体。
7. **弹层与聚焦互斥**：打开弹层 = 退出指针锁定 + 清空聚焦 + 清空移动键；弹层打开时 F 无效、不射线。关闭时 Store 先清空聚焦并把准心刷新到真实鼠标位置，下一帧按该位置重新射线——鼠标若仍停在条目上（例如按 Esc 关闭）可能立即重新聚焦；若点了关闭按钮/遮罩通常需要移回目标。不要在关闭瞬间断言 `focused` 一定为 null，也不要在关闭后沿用旧目标；E2E 的做法是先移到空白处验证提示消失，再移回目标验证“再看/再查”。
8. **自由准心用画布内百分比 + NDC**，不得改成写死 px 或依赖页面 `zoom` 的假设；准心与射线必须来自同一套 `aimX/aimY`。
9. **`?test=1` 只禁用指针锁定**，不能顺手关掉拖拽环顾或射线；**`?debug=1` 不得禁用指针锁定**。两者的帮助文案与 E2E 预期不同。
10. **提示文案有测试依赖**：`F · 看 · 窗边`、`F · 再看 · 窗边`、`F · 查 · 桌面卷宗`、`点 · 查 · 桌面卷宗`；改动提示格式时同步 `tests/prompt.test.ts` 与 `tools/e2e.mjs`。
11. **2D 立绘不要换成 `TextureLoader` 或 `GLTFLoader`**；`file://` 与缺图必须走同一条零报错占位路径。立绘 `depthWrite:false`、`depthTest:true`，必须能被桌面遮挡。
12. **资源预算与按资源释放**：当前示例每个房间只保留 1 盏投影主光；新增投影灯前确认 SwiftShader 下 E2E 仍稳定、真实 GPU 仍流畅。自建几何/材质由 `FieldlightStage.dispose()` / `ctx.onDispose` 统一处理；外部加载的贴图/自定义资源用 `ctx.onDispose` 或引擎的贴图/材质库；不要在切换房间后继续引用旧 `Scene`/`renderer`。全局共享的 Sprite 内部几何不能由业务代码释放。
13. **切房间与切模式必须保留 `seen`**；模式/房间切换会清空 modal/focus/locked，但不清已阅条目。这已在 E2E 中断言。
14. **DOM 契约**：调查层根 `.fl-root` 上有 `data-mode`、`data-current-room`、`data-focused-id`、`data-modal-id`；`data-portrait-source` 由示例立绘的 `onSourceChange` 写入（调查层不内置立绘逻辑，`portraitSource()` 直接读它）。宿主房间标签建议用 `[data-room]` 并限定在导航容器内；回退条目 `[data-fl-entry]`；弹层关闭元素 `[data-fl-close]`。不要把房间标签与引擎根的数据属性混用选择器（根元素用 `data-current-room`，不用 `data-room`）。Studio 使用独立类名（`.studio*`），不挂 `.fl-root`。
15. **`file://` 是受支持场景**：不要新增会在加载时 fetch 本地文本/JSON/图片的代码；不得因缺图/跨域留下 `console.error`。
16. **后期管线只在 high 档生效**：`PostPipeline` 由 `FieldlightRenderer` 持有、跨房间复用（切房只 `setScene`），创建失败必须静默降级直渲；`renderer.info.autoReset=false`，每帧由核心手动 `reset()`，`getStats()` / `renderInfo()` 才是整帧累计。medium/low 与调查层 2D 回退不得依赖后期；Bloom 阈值/强度调整要重拍 `quality-high.png` 与 Studio 截图对比。
17. **视觉预设默认 `fieldlight`，曝光倍率只在后期激活时生效**：`exposureScaleFor(postActive, style)` 门控；直渲档、后期创建失败、2D 回退保持场景基准曝光。`ue4` 只在后期激活时影响画面；CSS 暗角（`.fl-vignette`）与着色器暗角互斥，不得双重压暗；非法 `visual` 值回退 fieldlight。`setVisual` 必须在 `ue4 → fieldlight` 时移除调色通道（dispose + 不带 style 重建），保证 `grade=false` 时 `calls` 也回到基线；E2E 视觉组已锁定“空准心同机位：ue4 = fieldlight + 1 call，切回 = fieldlight”；Studio 组另锁定 ue4 曝光 `1.1872`。调整 `UE4_STYLE` 参数要重拍 `visual-ue4.png` / `studio-ue4.png` 对比。
18. **上下文丢失必须走“核心释放 + 恢复重建”路径**：`ContextGuard` 的 `webglcontextlost` 必须 `preventDefault`（否则浏览器不会派发 restored）。**通用核心**在丢失时停循环、回调、释放 post/renderer/canvas，但**不移除上下文监听**；恢复时（`started && view`）新建 `WebGLRenderer`、重建后期与画布并恢复循环，不复用旧渲染器内部状态。**调查层**在核心丢失回调中退出指针锁定并回退 2D 卷宗（进度保留），恢复回调中自动 `setMode('3d')` 重建房间并触发 `callbacks.onContextRestored`；手动切模式会取消自动回 3D。模拟丢失用 `WEBGL_lose_context` 扩展，不要依赖 Three 的 `forceContextLoss()`；所有监听必须能在 `dispose()` 中移除。丢失/恢复不得丢 `seen`。
19. **触屏短按与拖动必须分离**：短按只更新准心，拖动超过 10px 才转视角；触屏路径不得请求 pointer lock，松手不得主动打开弹层。方向按钮与键盘共用 `resolveMove`，所有 pointer/blur/modal/dispose 出口都要清理按住状态，避免“幽灵行走”。
20. **资产与文档独立可发布**：仓库内不得出现旧来源的资产、角色名、文件路径或参考引用；演示立绘必须由 `design/archivist-portrait.svg` 生成并登记在 `CREDITS.md`；Studio 与《夜航档案馆》的场景/代码/文案为原创。`verify:lib` 会扫描源码/文档/公开产物与旧资产，失败即阻断。

## 给不同 AI 的优化交接指南

### 推荐工作方式

- **一个 AI 一次只做一类改动**：通用渲染核心 / 调查层交互与可访问性 / 示例内容 / 测试与性能 / 打包发布。不要同时让两个 AI 改同一批文件；合并前先跑 `npm run check`，并检查通用入口是否仍不含调查层代码（`npm run verify:lib`）。
- **先读再改**：先读本 README 的“关键不变量”，再读 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) 和 [`docs/ROADMAP.md`](docs/ROADMAP.md)。让 AI 先列出“准备改哪些文件、属于通用核心还是调查层、为什么、如何验收”，确认后再动手。
- **要求给出证据**：最终回复必须包含修改文件、行为变化、`npm run check` 的通过情况及未解决项；视觉改动要更新 `docs/screenshots/` 对应截图（E2E 会自动重拍调查层与 Studio 截图）。
- **不要让 AI 重写一切**：优先最小改动；保持公共导出、样式类名与 DOM 契约；新增依赖需要说明理由并同步 `package-lock.json`。
- **按文件划边界**：通用核心在 `src/engine/core/FieldlightRenderer.ts`、`FieldlightStage.ts`、`quality.ts`、`visual.ts`、`PostPipeline.ts`、`context.ts` 与通用辅助（`world/*`、`lighting/*`、`portraits/*`、`movement.ts`、`capabilities.ts`）。调查层逻辑留在 `InvestigationEngine.ts`、`state/InvestigationStore.ts`、`interaction/{Interactables,AimController,prompt}.ts`、`ui.css` 与 `src/engine/investigation.ts`。示例 `examples/studio` 只应用通用核心；`examples/night-archive` 应用调查层。把通用能力写进调查层或把调查逻辑塞进核心都视为架构回归。
- **分支与提交**：每个 AI 使用独立分支/小提交；提交前必须通过 `npm run check`；不要提交 `dist/` 或 `node_modules/`。

### 可直接复制的提示词模板

```text
你在 Fieldlight 3D（E:\workplace\fieldlight-3d）上做一次聚焦优化。
先读 README.md、docs/ARCHITECTURE.md、docs/ROADMAP.md，并阅读你将修改的源码。
本轮唯一目标：<填写，例如「给 FieldlightRenderer 增加可选的像素比上限覆盖」>。
先判断它属于哪一层：通用渲染核心（fieldlight-3d，不得引入调查层代码）/ 可选调查层（fieldlight-3d/investigation）/ 示例（examples/studio 或 examples/night-archive）。
范围：允许修改 <文件/目录>；不要改动 <文件/目录>。
必须遵守 README 的「关键不变量」；通用能力放 src/engine 通用入口，调查玩法放调查层，示例专属内容放 examples/night-archive 或 examples/studio。
如果新增公共 API，同步 src/engine/index.ts 或 src/engine/investigation.ts、类型声明构建、tools/verify-library.mjs 与包 exports/files、README/ARCHITECTURE；不要引入新的旧来源引用或外部游戏资产。
如果需要新依赖，先说明理由、体积与替代方案。
验收：npm run check（typecheck → 单测 → build → verify:lib → E2E）全部通过；如界面有变化，更新对应截图与文档；
如实报告改动文件、测试输出、未解决项与建议的下一步。
不要删除或放宽既有测试断言，除非需求本身改变了该契约。
```

### 优化方向（ROI 排序，详见 ROADMAP）

| 优先级 | 方向 | 适合交给谁 | 验收重点 |
| --- | --- | --- | --- |
| ✅ | WebGL 上下文丢失恢复（v0.4.0 已完成） | 引擎向 AI | 调查层回退 2D、恢复自动回 3D，已阅进度不丢（第 10 组 E2E）；通用核心恢复自动重建（第 12 组 E2E） |
| ✅ | 弹层焦点陷阱与 `aria-live` 播报（v0.4.1 已完成） | 交互向 AI | Tab/Shift+Tab 不逃出弹层；3D/2D 关闭后焦点恢复（第 11 组 E2E） |
| ✅ | 移动端拖拽环顾 / 方向按钮（v0.5.0 已完成） | 交互向 AI | 短按不转视角、拖动不误触、方向移动与边界约束；390×844 无横向溢出且不触发指针锁定 |
| ✅ | 真 GPU 性能复检（v0.5.1 已完成；v0.7.0 重采；真机手机 GPU 未测） | 视觉/性能 AI | 数据与决策见 `docs/PERFORMANCE.md` §4；SwiftShader E2E 稳定；控制台零 error |
| ✅ | 视觉一致性 + 独立库/示例分离（v0.6.0 已完成） | 引擎向 AI | 直渲曝光门控、调色通道按需增删、库/示例边界、公开文本无旧来源引用 |
| ✅ | **架构分层：通用渲染核心 + 可选调查层 + Studio + 双入口（v0.7.0 已完成）** | 引擎向 AI | `FieldlightRenderer`/`FieldlightStage` 可独立于调查玩法使用；通用入口不含调查代码；`verify:lib` 30 项；61 单测 / 12 组 E2E 全绿 |
| P1 | 通用渲染 API 打磨 + 相机控制器参考实现（如可复用 Orbit 示例、双场景切换、加载失败/无 WebGL2 降级示例） | 引擎/图形向 AI | 不把控制器/输入塞进核心或调查层；Studio 或新示例验证；库导出与 `verify:lib` 同步 |
| P1 | 第三间房（如“地下室/门厅”）：沿用两间房模板，每房 2 个实体 | 内容/场景 AI | 新 id 全局唯一；碰撞盒不重叠；E2E 截图确认构图；回退列表自动出现；E2E 总数断言同步更新 |
| P1 | 设置面板（鼠标灵敏度、反转 Y、减少动态、画质/视觉，可记忆偏好） | 交互/系统 AI | 设置即时生效且刷新保留；不影响已阅进度与回退；键盘可达；E2E 新组 |
| P1 | 可定制 UI 文案 / 对话人物模式：立绘表情切换与 2D 对话面板 | 交互/系统 AI | 不引入通用 GLB；新增状态与现有已阅状态互不干扰；英文/其他领域文案不破坏默认中文测试 |
| P1 | 可选环境音 / 脚步声 / 灯丝声（必须可静音，触屏/自动化不阻塞） | 交互向 AI | 首次交互后才播放，无 console error |
| P2 | Electron / Android WebView 打包；资源清单与版本一致性 | 打包向 AI | 三端版本同步；file:// 占位立绘、指针锁定、F 键各测；不得破坏 Web 构建与库产物 |
| P2 | 可选 GLB 资产管线、SSAO/景深（先量测）、动态分辨率/LOD、公共 npm 包发布准备 | 图形/发布向 AI | 需单独评估体积/加载/降级；默认不破坏现有零外部资产启动；库产物仍不含示例内容；移除 `private` 前确认版本与发布流程 |

## 验证与测试

```powershell
npm run check      # 推荐全量；SwiftShader 下约 3 分钟
npm run typecheck  # tsc --noEmit
npm test           # Vitest 61/61（8 文件）
npm run verify:lib # 独立发布校验 30 项
npm run test:e2e   # Playwright + Edge：12 组行为测试 + 自动重拍截图
```

**E2E 覆盖矩阵（当前用例：12 组）**

| 组 | 覆盖 |
| --- | --- |
| 3D 自由瞄准主流程 | `?test=1`；准心跟随鼠标（舞台/画布坐标）；窗边 F 看 → 弹层 → Esc 关闭 → 移到空白处提示消失 → 重新瞄准提示“再看” → 按钮关闭；桌面卷宗 F 查；拖拽环顾；WASD 位移（轮询等待慢 runner 达标）；切到档案库后 F 查档案柜 / F 看木箱；进度 4/4、两个标签 2/2；3D→2D→3D 状态保留；2D 条目点击与焦点回归；零 error |
| 正常模式 | `?debug=1`；点击画布后 `document.pointerLockElement` 为画布且 Store 同步；鼠标移动改变 yaw/pitch；锁定准心在 50%/50%；Esc 释放；解锁后自由瞄准 + F 打开/关闭；真实帮助文案；零 error |
| 强制 2D 回退 | `?fallback=1&test=1`；不创建 WebGL 画布；顶栏可切回 3D；2D 点击/键盘 Enter/关闭后焦点回条目；2D 与 3D 共享状态；零 error |
| `file://` | 直接打开 `dist/index.html?test=1`；立绘走占位卡；3D 交互仍可用；零 error、零 404 |
| 手机 390×844 | `hasTouch + isMobile`；`(pointer: coarse)`；短按瞄准且不转视角；CDP 真实触摸拖动改变 yaw/pitch 且松手不开弹层；按住方向按钮移动、松手清态、后退受房间边界约束；移动后重新瞄准并点提示开弹层；底部抽屉位置与圆角；关闭回写状态；不请求指针锁定、无横向溢出；零 error |
| 无 WebGL2 | 注入脚本让 `getContext("webgl2"/"webgl")` 返回 null；自动进入 2D；按钮禁用为“仅 2D 可用”；全部 4 条可读并完成；零 error |
| 会话持久化 | 新上下文零进度；读完 1 条刷新后顶栏/房间计数/条目状态恢复；继续完成第 2 条；重置后存储与 UI 归零且刷新不复活；损坏 JSON 静默从空进度开始；零 error |
| 画质与后期 | 默认 high 后期激活且帧率基线可读；运行时 high→medium→low→high 切换保留已阅进度、low 档仍可 F 交互；`?quality=medium` 直渲启动；非法值回退 high；`?q=low` 别名生效；零 error |
| 视觉预设 | 默认 `visual=fieldlight` 且无调色通道、CSS 暗角可见；读 1 条后 `setVisual('ue4')` → 调色激活、CSS 暗角隐藏、进度保留；切回 fieldlight 恢复原画面；`?visual=ue4` 直达启动；`?v=ue4` 别名；非法值回退 fieldlight；`?quality=medium&visual=ue4` 直渲下调色不激活、CSS 暗角保留、**曝光保持 1.12** 且交互可用；空准心同机位断言 `ue4 = fieldlight + 1 call`、切回后 `calls` 与曝光都回到基线；零 error |
| 上下文丢失/恢复 | 读 1 条后 `loseContext()` → 回退 2D、画布移除、渲染器释放、进度保留、中断提示可见、顶栏可手动回 3D；2D 条目仍可读并累计进度、**打开/关闭 2D 条目后顶部中断提示仍保留**；`restoreContext()` → 自动回 3D、画布重建、完整场景绘制、中断提示清除、瞄准提示“再查”与 F/Esc 可用；连续第二次丢失/恢复稳定且进度完好；零 error |
| 键盘与无障碍 | 提示/进度的 `aria-live` 与原子化属性；弹层标题/正文关联；Tab 与 Shift+Tab 首尾循环；Esc 后 3D 焦点回画布、2D 焦点回触发条目；回退列表可访问名称；零 error |
| **Studio 通用渲染（v0.7.0 新增）** | `/studio.html` 就绪并出首帧统计；`.fl-root` / `.fl-modal` / `.fl-prompt` 均为 0、`#stage canvas` 存在（纯通用核心、无调查层 DOM）；默认 high/fieldlight 后期开启、曝光 1.12、calls>20、triangles>1000，HUD 显示 Bloom；点 low → 直渲、pixelRatio 1、曝光 1.12、按钮 `aria-pressed` 同步；点 high → 后期恢复；点 ue4 → 调色激活、曝光 1.1872、状态栏 high / ue4、`data-render-visual` 同步；宿主相机环绕在 20s 内产生位移；`loseContext()` → 渲染器与画布释放、状态提示中断；`restoreContext()` → 自动重建画布与渲染器、保留 high/ue4 与后期、calls>20、曝光 1.1872；零 error |

**独立发布校验（`npm run verify:lib`，30 项）**：双入口产物/类型/CSS 存在；通用入口 29 项导出齐全且不导出调查层 API；investigation 入口 10 项代表导出抽检齐全（8 项调查层 API + 复用的 `FieldlightRenderer`/`ENGINE_VERSION`；运行时合计 37 项 = 通用 29 + 额外 8 项调查 API）；两份入口 `ENGINE_VERSION` 与 `package.json` 一致（0.7.0）；两入口的 `FieldlightRenderer` 是同一引用（共享 chunks，未重复打包）；通用入口静态可达代码不含 `InvestigationEngine`/`InvestigationStore`/`AimController`/`InteractableField`/`buildPromptText`/`fl-modal`/卷宗/`data-fl-entry`；调查层入口独立包含调查代码而通用核心不含；`three` 保持 external；整个库产物不含示例场景/角色内容（含 Fieldlight Studio）；`dist/chunks` 存在；两份 d.ts 入口与核心声明齐全；`main/module`、`types`、`exports` 与 `files` 指向正确且文件均存在；`three` 位于 dependencies；源码 / 文档 / 公开产物中无旧来源引用，旧来源立绘不存在，原创立绘存在。

截图（E2E 每次重新生成）：[`studio.png`](docs/screenshots/studio.png) · [`studio-ue4.png`](docs/screenshots/studio-ue4.png) · [`registry.png`](docs/screenshots/registry.png) · [`archive.png`](docs/screenshots/archive.png) · [`modal.png`](docs/screenshots/modal.png) · [`mobile.png`](docs/screenshots/mobile.png) · [`mobile-modal.png`](docs/screenshots/mobile-modal.png) · [`fallback.png`](docs/screenshots/fallback.png) · [`fallback-toggle.png`](docs/screenshots/fallback-toggle.png) · [`file-placeholder.png`](docs/screenshots/file-placeholder.png) · [`normal-locked.png`](docs/screenshots/normal-locked.png) · [`quality-high.png`](docs/screenshots/quality-high.png) · [`quality-low.png`](docs/screenshots/quality-low.png) · [`visual-ue4.png`](docs/screenshots/visual-ue4.png) · [`visual-ue4-start.png`](docs/screenshots/visual-ue4-start.png) · [`context-lost.png`](docs/screenshots/context-lost.png) · [`context-restored.png`](docs/screenshots/context-restored.png)。

**真 GPU 性能采样**：`npm run perf` 用本机 Edge/Chrome（不加 SwiftShader 参数）在桌面 1440×900 与手机 390×844（dpr2）两个环境测 high/medium/low × fieldlight/ue4 的帧率、帧时间 p95、draw calls 与 F/点按交互延迟，结果写 `docs/performance-latest.json` 并重拍 `perf-*.png`；检测到软件渲染器会直接报错退出（防止把 SwiftShader 数据当真 GPU 回填）。可用 `EDGE_PATH`、`PERF_PORT`、`PERF_WARMUP_MS`、`PERF_SAMPLE_MS` 覆盖。**v0.7.0 采样（RTX 4070 SUPER / Edge 159）**：8 组配置 143.8–144.2fps、rAF p95 7.0–7.1ms，draw calls / triangles 与 v0.6 逐项一致（桌面 high-fieldlight 290 / ue4 291 / medium 276 / low 276；手机视口 174 / 175 / 160 / 160）；交互延迟为 F 11.3ms、点按 11.8ms（event→DOM，单次采样）。该数据经三次独立采样，前两次各出现 1 个受宿主机负载影响的离群组（伴随 p95 异常），取第三次干净完整运行；测量方法、噪声说明与决策见 [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md) §4。

**手工验收建议（真实 GPU）**：打开 `/`（调查层）确认默认场景、指针锁定、F/Esc 与上下文恢复；打开 `/studio.html` 确认画布铺满、按钮切换画质/预设即时生效、无调查层 DOM、相机环绕流畅；指针锁定后长距离甩鼠标是否跟手；连续按 F/Esc 是否残留锁定或监听；在两间房来回切 10 次后 `renderInfo().calls/triangles` 是否回落到同档基线（见 `docs/PERFORMANCE.md`）、无内存暴涨；手机真机 Safari/Chrome 的单指拖动、多指方向组合、松手停止、触屏提示与弹层滚动；`file://` 打开调查层示例后占位卡与零 error；`setVisual` 往返后 `renderInfo()` 的 `grade/calls/exposure` 一致。

### 测试环境备注

- E2E 用无头 Edge + `--use-angle=swiftshader --enable-webgl --ignore-gpu-blocklist --disable-gpu-sandbox`。软件渲染帧率低且随 runner 波动，而 `AimController` 把每帧 `dt` 限制在 0.05s，因此移动测试会按住 W 并轮询等待位移 > 0.35m（最多 20s），松键后再断言位移 > 0.3m；不要在慢 runner 上用固定按键时长判断移动，也不要为了测试提高 `dt` 上限。Studio 的曝光断言会等待下一帧真正应用新曝光后再读取统计（`getStats()` 的 exposure 在每帧渲染前更新）。
- 脚本用 `chromium.launch({ executablePath })` 指向本机 Edge/Chrome；找不到时退出码 2 并提示设置 `EDGE_PATH`。E2E 自动启动的静态服务只绑定 `127.0.0.1`。
- 实测环境：Windows，Node v24.12.0，Edge，Playwright-core 1.65.x，SwiftShader（E2E）/硬件 GPU（性能采样）。


## 已知限制与非目标

- **通用核心的“通用”范围**：它是与场景无关的 WebGL2 渲染运行时与场景辅助库（画布/相机/循环/画质/后期/曝光/统计/资源生命周期/上下文恢复 + 程序化几何/材质/灯光/立绘），不是完整 PBR/游戏引擎或资产编辑器：不内置相机控制器、资产加载器、物理、输入框架、2D 回退、UI 或场景序列化。使用通用入口时，场景、相机运镜、失败提示由宿主负责（可参考 `examples/studio`）。
- **仅 WebGL2**：Three r170 不再支持 WebGL1。通用核心 `start()` 在无法创建渲染器时返回 `false`，Studio 显示静态提示；调查层进入 2D 卷宗。调查层 `supportsWebGL2()` 先探测；渲染器创建失败或房间 builder 抛错也会回退并把 `glAvailable` 置为 false（顶栏宿主可将按钮设为不可用），此时需刷新页面才能重试 3D。运行中的 WebGL 上下文丢失会自动处理：通用核心在浏览器恢复后自动重建；调查层回退 2D 卷宗并在恢复后自动回 3D（第 10、12 组 E2E）。
- **触屏是单指环顾 + 四方向按钮**：支持短按瞄准、拖动环顾和按住移动，但不支持双指缩放、陀螺仪或自由虚拟摇杆；行走仍使用简化 XZ 碰撞。初始构图只保证登记室的桌面卷宗在屏内，窗边等其他条目可先拖动环顾再点按。Studio 不提供触屏交互（仅相机自动环绕与按钮）。
- **碰撞是简化模型（调查层）**：只能走矩形边界内的地面，障碍是 XZ 轴对齐矩形（带 0.28m 相机半径）；没有重力、跳跃、楼梯、门、三维碰撞或贴墙自动寻路。
- **只提供会话级进度（调查层示例）**：示例通过 `sessionStorage` 记住已阅条目，刷新与切房/切模式不丢；不提供跨浏览器、跨设备或长期云存档。顶栏“重置”会清空当前会话进度。通用核心不含任何进度/存储概念。
- **后期管线只有 Bloom + 按需调色通道 + 输出变换**：high 档启用 UnrealBloomPass（半分辨率 mip 链、HDR 半浮点 + 4×MSAA）；ue4 预设插入暗角/颗粒/对比/饱和/分离色调的调色通道；没有 SSAO、景深、动态分辨率或屏幕空间反射。medium/low 档、后期创建失败与调查层 2D 回退走直渲（视觉预设的曝光/Bloom/调色在直渲下不生效，CSS 暗角保留）。性能基线见 [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md) §4（真机手机 GPU 未测）。
- **画质档不自动选择**：默认 high；低端设备请手动 `?quality=low` 或调用 `setQuality('low')`。运行时切换阴影分辨率会通过 `onQualityChange.shadowMapSizeChanged` 通知宿主重建场景（调查层自动重建当前房间，进度保留）；示例尚无设置面板 UI（ROADMAP P1）。
- **立绘资源候选回退的代价**：`Portrait` 会依次尝试 `sources`，若前面的地址 404，浏览器仍会在控制台记录网络 error（不抛异常、不白屏）；要保证零 error，请只传真实存在的地址，或按项目实际打包图片到固定路径。
- **演示立绘是原创矢量插画而非写实美术**：`archivist.png` 由 `design/archivist-portrait.svg` 渲染，仅用于验证 2D 立绘内嵌与运行时加载；正式项目应替换为自有/已授权的 1024×1536 透明 PNG（2:3、胸像到腰、头顶留 8–10%、不画手/桌/水印），同步更新 `CREDITS.md`。
- **调查层文案与 UI 为中文调查场景默认值**：可定制文案表/多语言与设置面板仍在路线图 P1；没有对话、音效、键位重绑定或手柄支持。通用核心没有文案。
- **没有 Electron / Android 打包产物，也未发布到 npm registry**：当前交付静态 Web 示例站点与 `private: true` 的 ESM 库（workspace / 本地路径 / `npm pack` 消费）；三端打包与公共包发布准备在路线图 P2。
- **示例体量**：调查层示例默认 2 间房 / 4 个条目，这是示例体量，不是引擎上限；第 3 间房按现有模板追加即可。Studio 是单场景通用渲染演示。

## 路线图摘要

完整任务、涉及文件、验收标准见 [`docs/ROADMAP.md`](docs/ROADMAP.md)。当前建议顺序：

1. **P0 已全部完成**：上下文丢失/恢复、弹层焦点陷阱、移动端交互、真 GPU 性能复检分别在 v0.4.0、v0.4.1、v0.5.0、v0.5.1 落地；v0.6.0 完成视觉一致性修复与独立库/示例拆分；v0.7.0 完成架构分层（通用渲染核心 + 可选调查层 + Studio + 双入口发布）。当前基线：Vitest 61 条、`verify:lib` 30 项、E2E 12 组全绿。
2. **下一步 P1（通用方向）**：通用渲染 API 打磨与相机控制器参考实现、设置面板（画质/视觉/灵敏度/减少动态）、更丰富的通用示例；**P1（调查层示例）**：第三间房、2D 立绘体系、对话原型、可定制文案、环境音。
3. **P2**：Electron/Android 打包、可选 GLB 资产管线、SSAO/景深等更多后期（先量测）、动态分辨率/LOD、npm 公共包发布准备。

## 架构与交接文档

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)：分层图、模块职责、渲染核心与调查层的启动/循环/回调、状态与事件流、输入与 UI 契约、构建/库产物、测试地图、扩展步骤。
- [`docs/ROADMAP.md`](docs/ROADMAP.md)：按优先级拆好的优化任务（目标、涉及文件、验收、风险），可直接作为不同 AI 的任务单。
- [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md)：画质预算、渲染统计口径与真 GPU / SwiftShader 基线、v0.7.0 采样说明。
- [`CREDITS.md`](CREDITS.md)：第三方依赖、通用核心/调查层/两个示例与原创立绘的版权与来源说明。

## 版本记录

| 版本 | 日期 | 内容 |
| --- | --- | --- |
| v0.7.0 | 2027-01-02 | **架构分层：通用渲染引擎 + 可选调查层。** 新增通用渲染核心 `FieldlightRenderer`（画布/相机/循环/画质/后期/曝光门控/统计/上下文丢失与恢复）与 `FieldlightStage`（Scene/资源库/灯光/StageKit/ticks/幂等 dispose）；`InvestigationEngine` 重写为组合核心的可选调查层，保留全部卷宗/准心/F 键/触屏/2D 回退/DOM 无障碍/调试接口行为。新增 `src/engine/investigation.ts` 子入口；通用入口 `fieldlight-3d` 不再导出调查层 API；构建改为双示例 + 双库入口（共享 chunks、双份类型入口、`style.css`）；`verify:lib` 升级为 30 项；新增 `tests/stage.test.ts`（单测 61 条）与第 12 组 Studio E2E（E2E 12 组）。新增 `examples/studio` 无调查逻辑的通用渲染示例（纯 `FieldlightRenderer` + `FieldlightStage`、宿主运镜、画质/视觉 HUD、上下文恢复、`window.__studio`，构建为 `dist/studio.html`，在线 `/studio.html`）。真 GPU 性能重采：8 组 143.8–144.2fps、p95 7.0–7.1ms，draw calls / triangles 与 v0.6 逐项一致；更新 JSON 与 6 张性能截图。README/ARCHITECTURE/ROADMAP/PERFORMANCE/CREDITS 全部更新到 v0.7.0 分层口径；CI 与 Pages 工作流沿用。 |
| v0.6.0 | 2027-01-02 | 视觉一致性修复：曝光倍率仅在后期激活时生效（`exposureScaleFor`），`ue4 → fieldlight` 移除调色通道、不残留中性 pass，`renderInfo().exposure` 与 E2E 曝光/调用数断言；上下文中断帮助提示在 2D 交互后保持并在恢复后清除。引擎通用化与独立发布：示例迁至 `examples/night-archive/`，新增 ESM 库（`dist/fieldlight-3d.js`，`three` external）、类型声明、独立 CSS、`exports/files`、`verify:lib` 18 项校验并接入 `check`；演示立绘替换为原创 SVG 矢量渲染的透明 PNG（角色“陆观澜”）；全部文档/致谢/截图去除旧来源引用，修正历史日期与过时路线图条目；重新采样真 GPU 性能（8 组 143.8–144.1fps、p95 7ms）并刷新 JSON/6 张性能截图；初始化 Git 干净基线并推送到 GitHub（`zeroxiyuan/fieldlight-3d`），新增 CI 与 GitHub Pages 部署工作流。Vitest 56 条、E2E 11 组。 |
| v0.5.1 | 2027-01-02 | 性能基线（ROADMAP P0-5）：`tools/perf.mjs`（`npm run perf`）在真实 GPU（RTX 4070 SUPER / Edge 159，拒绝 SwiftShader）实测桌面 1440×900 与手机视口 390×844（dpr2）× high/medium/low × fieldlight/ue4 共 8 组：全部接近 144fps 垂直同步上限、p95 7ms、F/点按交互延迟 7.5ms（event→DOM）；ue4 调色通道 +1 call 无可测帧时间差。回填 `docs/PERFORMANCE.md` §4 与 `docs/performance-latest.json`，新增 6 张 `perf-*.png`。决策：默认 high 不降档、像素比/阴影预算不变、Bloom 不档位化；真机手机 GPU 未测（非阻塞遗留）。 |
| v0.5.0 | 2027-01-02 | 移动端交互（ROADMAP P0-4）：触屏短按只瞄准、单指拖动超过 10px 后环顾且不请求指针锁定；粗指针 3D 模式新增四方向按钮，支持按住、多指组合、松手/失焦/弹层/释放清态，行走复用边界与障碍碰撞；手机帮助条与提示布局适配；390×844 E2E 以真实 CDP 触摸事件覆盖短按、拖动、移动、松手、边界、重新瞄准与弹层。 |
| v0.4.1 | 2027-01-01 | 可访问性：弹层新增 Tab/Shift+Tab 正反向焦点陷阱，标题与正文通过 `aria-labelledby/aria-describedby` 关联；提示、已阅进度使用原子化 `aria-live="polite"` 且仅文本变化时更新；回退条目列表增加房间名与条目数的可访问名称；Esc 后 3D 回画布、2D 回触发条目；新增键盘与无障碍 E2E 组。 |
| v0.4.0 | 2027-01-01 | 引擎健壮性：WebGL 上下文丢失/恢复（ROADMAP P0-2）——新增 `ContextGuard`（`core/context.ts`）监听画布 lost/restored 事件；丢失即停渲染、释放房间与渲染器、回退 2D 卷宗（已阅进度保留），回退视图与顶栏给出中断提示；恢复后重建全新渲染器与房间并自动回 3D；`EngineCallbacks` 新增 `onContextLost/onContextRestored`；调试接口新增 `loseContext()/restoreContext()`（WEBGL_lose_context）；新增上下文单测与上下文 E2E 组，新增 `context-lost.png`/`context-restored.png` 截图。 |
