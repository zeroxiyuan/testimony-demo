# 证词 · 试玩版（前两天）

> 一九七六年，城关镇。你只有两天，两本案卷，二十个小时。

这是《证词》的 **两天两案试玩版**，由 GitHub Actions 在每次 `demo-v*` 标签或手动触发时自动构建并发布。

## 下载

| 版本 | 资产 | 说明 |
| --- | --- | --- |
| Windows 便携版 | `Testimony-Demo-Windows.exe` | 双击运行，无需安装；约 96MB |
| Android 版 | `Testimony-Demo-Android.apk` | Android 7.0+，竖屏，离线；约 14MB |
| 校验 | `SHA256SUMS.txt` | 两个文件的 SHA-256 |

## 试玩范围

- **第 1 天 · 井台**：贾文渊死在井台边。限时到第 2 天 08:00。
- **第 2 天 · 被搬动的人**：陈敬和死在车库里。限时到第 2 天 18:00。
- 共 20 个游戏小时；第 2 天 18:00 或点“结束试玩”后进入试玩结局。
- 保留：全屏调查、问人、盘查、物证、事件时间线、六项定案推演、三级提示、判决、归档、判决后对话、手动存档、成就、人物支线、结案复盘。
- 第 3–6 天与后四案不在试玩范围内。

## 手机端

独立竖屏布局：底部固定动作栏、顶部时间卡、16:9 完整插画、全屏调查抽屉、底部抽屉式弹窗、2 列大按钮推演、底部安全区适配。

## 安装提示

- Windows 版为自签名便携程序，首次运行可能被 SmartScreen 提示；选择“更多信息 → 仍要运行”。
- Android 版需允许“安装未知来源应用”；包名 `com.testimony.demo`，版本 `1.2-demo`（versionCode 3）。
- 两个版本均为试玩版自签名，不是应用商店发布版本。

## 构建来源

- 工作流：`.github/workflows/build-demo.yml`
- Windows：`source/electron-builder.demo.yml` + `source/electron/main-demo.cjs`
- Android：`source/tools/build-android-demo.mjs` + `source/android-demo/MainActivity.java`
- 源码与完整版说明见仓库 `source/` 与 `README.md`；完整版已扩展到六天六案，但本 Release 只构建 `demo=1` 的两天两案试玩版。

## 验证

- 试玩两案全流程：桌面 1200×900、横屏 844×390、竖屏 390×844
- 试玩结局：完成 2 / 2；归档索引 2 张卡；结局复盘 2 行
- Android APK：`apksigner` v2/v3、`zipalign`、`aapt2` 通过
- 尚未在实体 Android 手机上安装验证
