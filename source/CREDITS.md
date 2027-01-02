# External art and music credits

## 本地 3D 渲染引擎 · Fieldlight 3D（MIT）

- **Fieldlight 3D v0.7.0**（https://github.com/zeroxiyuan/fieldlight-3d ，commit `fed22bc`，2027-01-02）是本项目工作区内的本地渲染引擎；v2.7.0 起以 vendored 依赖导入 `vendor/fieldlight-3d/`（`file:vendor/fieldlight-3d`），由其通用渲染核心 `FieldlightRenderer` 接管《证词》3D 现场的画布、循环、三档画质、Bloom/UE4 调色后期、整帧统计与 WebGL 上下文恢复。
- 许可：**MIT**（© 2027 Fieldlight 3D contributors，原文见 `vendor/fieldlight-3d/LICENSE`）。vendored 副本只带构建产物/类型/许可/README；上游源码、示例与测试不随游戏分发。本项目的两处 host 兼容补丁（类型声明 `.js` 后缀、生产环境关闭 shader 日志采集）记录在 `vendor/fieldlight-3d/VENDORED.md`。

## 2D 问话人物立绘 · v2.3.0 / v2.4.0

- `src/v2/assets/portraits/*.png`（18 张）是**用户用豆包 Seedream 5.0 Flash 按本项目提供的设定与提示词生成并提供**的 2D 人物立绘；本项目只做了绿幕抠图、去水印、放大与游戏内接入（原始 256×384 预览在 `docs/portraits-source/`）。人物图片的版权/许可由生成者与豆包/Seedream 用户条款决定，请在正式发行前自行确认。
- v2.3.0 阶段曾放入的程序绘制占位剪影已被 v2.4.0 的正式立绘全部替换；v2.2.0 曾短暂尝试的 MakeHuman / MPFB CC0 GLB 人物（5 个约 18MB）已在 v2.3.0 **全部移除**，不再随游戏分发。人物设定、穿搭与生图提示词见 [docs/CHARACTER_BIBLE.md](docs/CHARACTER_BIBLE.md)。

## 3D models — Poly Haven (CC0)

The case illustrations are real-time Three.js renders built around these **Poly Haven** models. All are licensed **CC0** (public domain). Source files are under `external/models/<id>/`, each with its own `MANIFEST.json` and original download URLs. Since v2.6.0, 11 of them are also loaded at runtime as physical props in the first-person 3D rooms (see the table below).

| Model | Used in |
| --- | --- |
| [vintage_cabinet_01](https://polyhaven.com/a/vintage_cabinet_01) | 柜子第三层 |
| [vintage_wooden_drawer_01](https://polyhaven.com/a/vintage_wooden_drawer_01) | 柜子第三层 — 第三层抽屉拉开 |
| [covered_car](https://polyhaven.com/a/covered_car) | 被搬动的人 |
| [wooden_table_02](https://polyhaven.com/a/wooden_table_02) | 两个人 / 第七个名字 |
| [vintage_oil_lamp](https://polyhaven.com/a/vintage_oil_lamp) | 两个人 / 柜子第三层 / 第七个名字 |
| [wooden_bucket_02](https://polyhaven.com/a/wooden_bucket_02) | 井台 |
| [Lantern_01](https://polyhaven.com/a/Lantern_01) | 井台 / 被搬动的人 / 第七个名字 |
| [old_tyre](https://polyhaven.com/a/old_tyre) | 被搬动的人 |
| [wooden_crate_01](https://polyhaven.com/a/wooden_crate_01) | 被搬动的人 / 第七个名字 |
| [hand_truck](https://polyhaven.com/a/hand_truck) | 第七个名字 |
| [binder_notebook](https://polyhaven.com/a/binder_notebook) | 两个人 / 第七个名字 |
| [book_encyclopedia_set_01](https://polyhaven.com/a/book_encyclopedia_set_01) | 两个人 |
| [painted_wooden_chair_02](https://polyhaven.com/a/painted_wooden_chair_02) | 两个人 / 柜子第三层 / 第七个名字 |
| [crowbar_01](https://polyhaven.com/a/crowbar_01) | 被搬动的人 |
| [cement_bag](https://polyhaven.com/a/cement_bag) | 参考素材；成片改用自建麻袋 |

### v2.6.0 现场模式 · 3D 写实道具（`src/v2/assets/models/`）

The interactive 3D rooms load these 11 Poly Haven CC0 models at runtime. The originals (1K) stay in `external/models/<id>/`; the copies packaged with the game are under `src/v2/assets/models/<id>/` with JPEG textures downsized to ≤512px (about 6.8 MB total) to keep the APK/exe small. Electron, Android WebView and local http load them; a plain browser opened via `file://` keeps the programmatic furniture instead.

| Model | Used in (v2.6.0 3D 现场) |
| --- | --- |
| [wooden_table_02](https://polyhaven.com/a/wooden_table_02) | 客厅茶桌、书房书桌、厨房案桌、车库工作台 |
| [painted_wooden_chair_02](https://polyhaven.com/a/painted_wooden_chair_02) | 客厅两把、书房两把、花园井边一把 |
| [vintage_oil_lamp](https://polyhaven.com/a/vintage_oil_lamp) | 客厅边柜 |
| [book_encyclopedia_set_01](https://polyhaven.com/a/book_encyclopedia_set_01) | 客厅与书桌桌面 |
| [binder_notebook](https://polyhaven.com/a/binder_notebook) | 客厅小圆几、书房书桌 |
| [wooden_bucket_02](https://polyhaven.com/a/wooden_bucket_02) | 厨房灶前、花园井边 |
| [wooden_crate_01](https://polyhaven.com/a/wooden_crate_01) | 厨房、花园屋前、车库与卡车车斗 |
| [Lantern_01](https://polyhaven.com/a/Lantern_01) | 花园长凳、车库工作台 |
| [old_tyre](https://polyhaven.com/a/old_tyre) | 卡车四轮、车斗备胎、车库立放/斜靠旧胎 |
| [hand_truck](https://polyhaven.com/a/hand_truck) | 车库左墙 |
| [crowbar_01](https://polyhaven.com/a/crowbar_01) | 车库工具板 |

所有模型均为 **CC0**，可自由使用与再分发；此处仍列出作者与来源以示致谢。原始下载与 `MANIFEST.json` 见 `external/models/`。

## HDRIs — Poly Haven (CC0)

Used for image-based lighting and reflections under `external/hdris/`:

- [moonless_golf](https://polyhaven.com/a/moonless_golf) — 井台 / 封面 / 第七个名字
- [garage](https://polyhaven.com/a/garage) — 被搬动的人
- [industrial_wooden_attic](https://polyhaven.com/a/industrial_wooden_attic) — 两个人
- [abandoned_workshop](https://polyhaven.com/a/abandoned_workshop) — 柜子第三层
- [clarens_night_01](https://polyhaven.com/a/clarens_night_01) — 井台 / 封面夜空

## PBR textures — Poly Haven (CC0)

Used for ground, walls, floors, roofs and tree bark under `external/textures/`:

- [cobblestone_floor_08](https://polyhaven.com/a/cobblestone_floor_08) — 井台石板路、粮站地面
- [brown_mud_leaves_01](https://polyhaven.com/a/brown_mud_leaves_01) — 井台泥地
- [plastered_wall](https://polyhaven.com/a/plastered_wall) — 室内墙、井台石块
- [wood_floor_worn](https://polyhaven.com/a/wood_floor_worn) — 书房 / 柜子房间木地板
- [brown_planks_07](https://polyhaven.com/a/brown_planks_07) — 农舍木墙
- [clay_roof_tiles_02](https://polyhaven.com/a/clay_roof_tiles_02) — 瓦顶
- [dark_wooden_planks](https://polyhaven.com/a/dark_wooden_planks) — 梁柱、门框、架板
- [bark_willow](https://polyhaven.com/a/bark_willow) — 树干

Each texture folder contains its own `MANIFEST.json`.

## Rendering pipeline

- `tools/fetch-models.mjs` — downloads the 1K CC0 models from the Poly Haven API
- `tools/3d/render.js` — Three.js scene building, 2K PBR textures, 4K shadow maps, GTAO, bloom, dust/smoke, and camera
- final stills are rendered at 3200×1200 (2× supersampling) and downsampled to 1600×600
- `tools/render-3d.mjs` — headless Chromium render to `external/renders/*.png`
- `tools/postprocess-3d.py` — halation, grain, vignette and colour grade into `src/v2/assets/art3d/*.png`

The in-game stills are 1600×600 raster renders from the 3D scenes. The earlier SVG vector illustrations remain in `src/v2/assets/art/` as a fallback.

## Vector fallback town layer

- **Guangzhou Houses** by **rejon** (2010), Openclipart.
- Source: https://openclipart.org/detail/35131/old-guangzhou-houses-by-rejon
- License: **Public Domain** (stated in the SVG metadata and on Openclipart).
- Source file: `external/art-src/guangzhou-city.svg`.
- Generated by `tools/generate-vector-art.py`.

## Music

- Yottabyte1024
- The Cynic Project
- Tsorthan Grove

Music licenses remain as credited in the game menu and README.

## 第六案场景

- 第六案「最后一页」的教员客厅 3D 静帧（case-lastpage.png）复用本清单中的 Poly Haven CC0 模型 / HDRI / PBR 贴图；由 tools/3d/render.js 的 buildInterior('lastpage') 合成，tools/postprocess-3d.py 调色。

## Electron / Chromium / FFmpeg（Windows 版）

Windows 版通过 Electron 分发，运行时包含 Chromium 的 `ffmpeg.dll`。FFmpeg 按 Electron 随附 `LICENSES.chromium.html` 的说明主要采用 **LGPL-2.1+**（部分文件为 MIT/BSD 风格），不是本项目代码；本项目不修改它，也没有使用独立 ffmpeg/ffprobe 或音视频转码步骤。完整说明、随包许可文件位置与再分发注意事项见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。Android 版不打包 FFmpeg。
