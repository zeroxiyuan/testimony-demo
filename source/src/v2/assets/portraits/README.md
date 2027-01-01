# 2D 人物立绘槽（v2.3.0）

把生图 AI 生成的透明底人物立绘按下面的文件名放进这个目录，构建后即自动替换占位剪影，**不用改代码**。

- 文件名：`<id>.png`。支持 `png / webp / jpg`，游戏按此顺序查找。
- 规格：竖幅 **2:3**，推荐 **1024×1536**；**RGBA 透明底**；胸像到腰线，头顶留 8–10%，人物居中；不要画桌子/椅子/房间/文字/水印/手。
- 立绘立在 3D 书桌后，画面底部约 35–40% 会被 3D 桌面自然遮住。
- 18 个 id：`lin zhou xu shen bai song cheng wan luo wen hao zhu liu han jia shao luo2 han2`。
- 完整的人物性格、穿搭、表情、色板与可直接复制的提示词见 `docs/CHARACTER_BIBLE.md`（机器可读：`docs/characters.json`）。

## 替换流程

```bash
# 1) 覆盖这里的同名占位图（或直接加 .webp / .jpg）
# 2) 构建
cd game1
npm run v2:build
# 3) 看效果
npm run smoke:field   # 可选
```

快速预览：直接覆盖 `dist-v2/assets/portraits/<id>.png` 后刷新页面即可（无需重建）。请用打包 exe 或本地静态服务器预览；普通浏览器直接 `file://` 打开时 WebGL 不允许上传本地图片纹理，会显示 Canvas“立绘待补”占位卡。

当前目录里的 18 张 PNG 是**豆包 Seedream 5.0 Flash 生成的正式 2D 立绘**（v2.4.0 接入）：已抠绿幕、去水印、放大到 1024×1536；原始 256×384 预览在 `docs/portraits-source/`，处理脚本 `tools/cutout-portraits.py`。若要重生成，按同名文件覆盖并重建即可。
