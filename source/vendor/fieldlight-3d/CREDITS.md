# Credits & Third-party Notices

## Fieldlight 3D

Fieldlight 3D v0.7.0 · MIT License（见 [`LICENSE`](LICENSE)）。Fieldlight 3D 是一个通用 Three.js WebGL2 渲染引擎（`FieldlightRenderer` / `FieldlightStage` 等通用核心）+ 可选的第一人称调查层，并附带两个原创示例：Studio 渲染示例与《夜航档案馆》。通用核心、调查层、Studio 的程序化金属装置/摄影棚场景与全部代码、材质、文案，以及原创演示立绘均为本工程独立编写与生成；没有复用其他游戏或项目的代码、美术、角色或故事资产。

## Demo apps & portrait

- [`examples/studio/`](examples/studio/)：**Studio 渲染示例**，只使用通用渲染核心（`FieldlightRenderer` + `FieldlightStage` + 自己的 THREE 场景）：程序化房间与悬浮金属装置，不经过 `InvestigationEngine`，不包含调查、卷宗或 F 键交互。仅通过 `src/engine` 的公共接口接入；不进入引擎库发布产物。
- [`examples/night-archive/`](examples/night-archive/)：《夜航档案馆》调查层示例，使用可选调查层（`InvestigationEngine`），含 2 间房、4 条调查条目；同样只通过 `src/engine` 的公共接口接入；不进入引擎库发布产物。
- 演示立绘：[`public/assets/portraits/archivist.png`](public/assets/portraits/archivist.png)（1024×1536，RGBA 透明 PNG），由本工程原创矢量插画 [`design/archivist-portrait.svg`](design/archivist-portrait.svg) 经 [`tools/render-portrait.mjs`](tools/render-portrait.mjs) 渲染（`npm run assets:portrait`）。
- 角色“陆观澜”和《夜航档案馆》故事为本工程示例虚构内容，与任何既有作品无关；如替换为正式美术资产，请同步更新本文件与 README 截图。

## Runtime dependency

- **three.js 0.170.0** — MIT License，Copyright © 2010-2024 three.js authors。许可全文见 `node_modules/three/LICENSE`。对引擎库的两个入口 `dist/fieldlight-3d.js`（通用核心）与 `dist/fieldlight-3d-investigation.js`（可选调查层，含共享 chunks `dist/chunks/`），`three` 及其 `examples/jsm` 保持为 external，不打包进库产物；示例站点 `dist/assets/app.js` 与 `dist/assets/studio.js` 各自打包了同一份 Three.js 以便离线打开。

## Development dependencies

- esbuild、TypeScript、Vitest、Playwright-core、@types/three、@types/node — 各自在其仓库中附带许可；不随引擎库产物分发（Playwright 与 Edge 仅用于本地测试、性能采样与立绘渲染）。

## Fonts & visual assets

- 页面与 Canvas 标牌只使用系统字体栈（Noto Serif SC、Songti SC、SimSun、Georgia、Microsoft YaHei、PingFang SC、Segoe UI、Times New Roman、system-ui 等），不附带字体文件。
- 房间、道具、窗景、钟面、封条、书脊、浮尘/蒸汽贴图、Studio 的摄影棚布景与悬浮金属装置、favicon 与演示立绘均为本工程用 Three.js 几何、Canvas 2D 或 SVG 原创生成；没有外部图片/模型/音频资源。

## Audio

当前版本不含任何音频资源。
