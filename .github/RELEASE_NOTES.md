# 证词 · 试玩版 demo-v1.3（前两天）

> 一九七六年，城关镇。你只有两天，两本案卷，二十个小时。

这是《证词》的 **两天两案试玩版**。`demo-v1.3` 根据测试报告对试玩端做了 12 项整改，并与完整版共用修复后的源码；由 GitHub Actions 在每次 `demo-v*` 标签或手动触发时自动构建并发布。

## 下载

| 版本 | 资产 | 说明 |
| --- | --- | --- |
| Windows 便携版 | `Testimony-Demo-Windows.exe` | 双击运行，无需安装；约 96MB |
| Android 版 | `Testimony-Demo-Android.apk` | Android 7.0+，竖屏，离线；约 14MB |
| 许可与第三方组件 | `THIRD_PARTY_NOTICES.md` | **FFmpeg / Electron / Chromium 许可说明（建议先读）** |
| 校验 | `SHA256SUMS.txt` | 两个安装包与许可说明的 SHA-256 |

## 本次修复（对应测试报告 12 条）

1. **手机侧边栏下限**：全屏调查抽屉固定为视口上下沿，`max-height:100dvh`、flex 布局与安全区；底部按钮贴住底边，不再没有下限/被裁切。
2. **滚到底也能开抽屉**：抽屉与遮罩移出案件页的 `transform` 容器，滚到卷宗最底再点“调查”也会立即弹出。
3. **对话保留状态、显示最底**：问话/追问/对质/盘查后自动滚到最新内容，不再每次回到顶部。
4. **推演 UI 与文本一致**：
   - “发现地”不再误写成“第一现场”；移尸案的“第一现场”是另一道特殊判断。
   - 未调查时隐藏/锁定特殊判断与事件顺序；关键物证未取得前不会出现在推演里。
   - 提示会先检查调查进度：没查到的部分不点名、不给答案，只让你回卷宗补查；调查够了才逐层给提示。
5. **超时案件可重开**：因超时归档的案件，可在案后第一天花 **5 小时**、第二天花 **3 小时**重新开启。重开后**不再限时**，继续问人、盘查照常花时间。重开旧案时当前案暂停且不会因此超时，旧案判决后可“回到当前案”。
6. **手机侧滑回退与强制存档**：Android 返回/侧滑手势先关闭弹窗、抽屉，再走退出确认；`onPause`、`onStop`、退出前、`pagehide`、`beforeunload` 均强制保存；Electron 新增同步存档 IPC，关闭窗口也能落盘。
7. **后台静默**：切到后台时暂停背景音乐；回前台恢复。Android `onPause/onResume`、Electron 最小化/恢复、网页 `visibilitychange` 都已接入。
8. **物证提取可见**：没查到人时不再“提示取不到样本却塞进物证”；必须明确“看门窗和地面”、成功盘查到人或问出物证，才会取得，并在盘查/对话弹窗中即时显示“取得物证”。推演里的物证选项只列已经探索出来的物证。
9. **判后深究减价**：已经解出案件，判决后继续深究的对话不再一律 1–2 小时；完美还原时最低 30 分钟。
10. **推演只能敲定一次**：填完即可敲定；敲定后不能修改、不能反复试错，只能继续选择怎么结案，确认后立刻归档。判后深究用时按还原程度（对上的推演项 / 全部项）缩减：最多原值，最少 30 分钟。
11. **结局统一揭晓**：单案归档与旧案回看不再给“全案还原 / 当天真实去向 / 余波”；全部结束后，结局页“完整剧情”把两天（完整版为六天）的案件原貌、判决、余波与人物支线放在同一篇里，关键人名与事实标红。
12. **FFmpeg 许可**：见下节与随附 `THIRD_PARTY_NOTICES.md`。

## FFmpeg / Electron 许可提示

Windows 试玩版使用 Electron 运行时，其中包含 Chromium 的 `ffmpeg.dll`。按 Electron 随附的 `LICENSES.chromium.html`，FFmpeg 主要采用 LGPL-2.1+（部分文件为 MIT/BSD 风格）；它不是本项目的代码，本项目未修改它，也没有使用独立 ffmpeg/ffprobe 或音视频转码步骤。随包保留 `LICENSE.electron.txt`、`LICENSES.chromium.html`，Release 另附 `THIRD_PARTY_NOTICES.md`。**再分发时请不要只提取 exe 而删除这些许可文件。** Android APK 不打包 FFmpeg。

## 试玩范围

- **第 1 天 · 井台**：贾文渊死在井台边。限时到第 2 天 08:00（超时后可案后第一天花 5 小时重开）。
- **第 2 天 · 被搬动的人**：陈敬和死在车库里。限时到第 2 天 18:00。
- 共 **20 个游戏小时**；第 2 天 18:00 或点“结束试玩”后进入试玩结局。
- 保留：调查抽屉、问人、盘查、看现场物证、事件时间线、定案推演、一次性敲定与判决、超时重开、判决后回看与人物对话、手动存档、设置、成就、人物支线、结案复盘与完整剧情。
- 第 3–6 天与后四案不在试玩范围内；完整版为六天六案。

## 手机端

独立竖屏布局：底部固定动作栏、顶部时间卡、16:9 完整插画、全屏调查抽屉、底部抽屉式弹窗、2 列大按钮推演、底部安全区适配；本轮额外修复了抽屉定位/下限与对话滚底。

## 安装提示

- Windows 版为自签名便携程序，首次运行可能被 SmartScreen 提示；选择“更多信息 → 仍要运行”。
- Android 版需允许“安装未知来源应用”；包名 `com.testimony.demo`，版本 `1.3-demo`（versionCode 4）。
- 两个版本均为试玩版自签名，不是应用商店发布版本。

## 构建来源

- 工作流：`.github/workflows/build-demo.yml`
- Windows：`source/electron-builder.demo.yml` + `source/electron/main-demo.cjs`；构建后检查打包目录含 `ffmpeg.dll`、`LICENSE.electron.txt`、`LICENSES.chromium.html`、`resources/THIRD_PARTY_NOTICES.md`
- Android：`source/tools/build-android-demo.mjs` + `source/android-demo/MainActivity.java`
- 源码与完整版说明见仓库 `source/` 与 `README.md`

## 验证

- 单元测试 301 项通过（含 30 分钟时间粒度、超时重开 5h/3h、暂停恢复、epilogue 存档）。
- 完整版六案全流程 `smoke:v2`、手机六案 `smoke:full-mobile`、三视口试玩 `smoke:demo`、三级提示 `smoke:hints`、12 条整改专项 `smoke:bugfix` 通过。
- 试玩两案全流程：桌面 1200×900、横屏 844×390、竖屏 390×844；归档索引 2 张卡；结局复盘 2 行、完整剧情 2 天且有关键标红。
- Android APK 由 CI 构建（`apksigner`/`zipalign`/`aapt2` 检查通过）；尚未在实体 Android 手机上安装验证。
