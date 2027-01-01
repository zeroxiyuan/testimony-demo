# -*- coding: utf-8 -*-
"""Render the script export (script-data.json) to Markdown, HTML (for PDF) and DOCX.

Usage: python tools/export-script-render.py
Outputs to E:/workplace:
  证词-完整剧本.md
  证词-完整剧本.docx
  script-build/script.html
"""
from pathlib import Path
import html
import json

ROOT = Path(__file__).resolve().parent.parent          # game1
OUT = ROOT.parent                                        # workplace
DATA = json.loads((OUT / "script-build" / "script-data.json").read_text(encoding="utf-8"))
ART = ROOT
CN = ["零", "一", "二", "三", "四", "五", "六"]

EFFECT_LABEL = {"clue": "线索", "time": "耗时", "death": "危险", "archive": "归档", "none": "无"}


def esc(s):
    return html.escape(str(s or ""), quote=False)


def img_rel(p):
    return "game1/" + p


def img_abs(p):
    return str(ART / p)


def case_anchor(c):
    return f"case-{c['no']}"


def part_toc():
    items = [("序章 · 你到了城关镇", "#prologue"), ("旧事六页", "#lore"), ("人物表 · 十八个人", "#characters")]
    for c in DATA["cases"]:
        items.append((f"第{CN[c['no']]}案　{c['title']}", "#" + case_anchor(c)))
    items += [("结局 · 卷宗合上", "#ending"), ("附录", "#appendix")]
    return items


# 目录页码（与 80 页 PDF 的章节起始页一致；改版后可重新从 PDF 校对）
TOC_PAGES = {
    "#prologue": 4, "#lore": 5, "#characters": 7,
    "#case-1": 9, "#case-2": 21, "#case-3": 32, "#case-4": 43, "#case-5": 54, "#case-6": 65,
    "#ending": 76, "#appendix": 78,
}


# --------------------------------------------------------------------------- Markdown
def dialogue_md(cast, case):
    out = []
    for idx, pr in enumerate(cast, 1):
        tags = "、".join(pr["tags"]) if pr["tags"] else ""
        out.append(f"### {idx}. {pr['name']}　{pr['role']}　{pr['age']}岁·{'女' if pr['she'] else '男'}" + (f"　—　{tags}" if tags else ""))
        out.append("")
        out.append(f"**人物小传**　{pr['bio']}")
        out.append("")
        out.append(f"**人物秘密**　{pr['secret']}")
        out.append("")
        if pr.get("tie"):
            out.append(f"**与旧案的关系**　{pr['tie']}")
            out.append("")
        if pr.get("voice"):
            out.append(f"**说话的样子**　{pr['voice']}")
            out.append("")
        out.append(f"**声称**　{pr['claim']}")
        out.append("")
        for b in pr["blocks"]:
            out.append(f"〔{b['label']}〕")
            out.append("")
            for beat in b["beats"]:
                if beat["who"] == "you":
                    out.append(f"> **法官**：{beat['text']}  ")
                elif beat["who"] == "stage":
                    out.append(f"> *{beat['text']}*  ")
                else:
                    out.append(f"> **{pr['name']}**：{beat['text']}  ")
            out.append("")
    return "\n".join(out)


def md_doc():
    m = DATA["meta"]
    L = []
    L.append(f"![封面：城关镇夜色]({img_rel(m['coverArt'])})")
    L.append("")
    L.append(f"# {m['title']} · {m['subtitle']}")
    L.append("")
    L.append(f"**{m['en']}**　｜　{m['tagline']}　｜　{m['version']}")
    L.append("")
    L.append(f"> {m['epigraph']}")
    L.append("")
    L.append(f"> **剧透提示**：{m['spoiler']}")
    L.append("")
    L.append("---")
    L.append("")
    L.append("## 阅读说明")
    L.append("")
    for x in DATA["readingNote"]:
        L.append(f"- {x}")
    L.append("")
    L.append("## 目录")
    L.append("")
    for title, anchor in part_toc():
        L.append(f"- [{title}]({anchor})")
    L.append("")
    L.append("## 故事梗概")
    L.append("")
    for x in DATA["synopsis"]:
        L.append(x)
        L.append("")
    L.append("---")
    L.append("")
    L.append('<a id="prologue"></a>')
    L.append("")
    L.append("# 序章　你到了城关镇")
    L.append("")
    p = DATA["prologue"]
    L.append(f"*{p['eyebrow']}　｜　{p['title']}*")
    L.append("")
    for x in p["paragraphs"]:
        L.append(x)
        L.append("")
    L.append(f"*{p['linkNote']}*")
    L.append("")
    L.append('<a id="lore"></a>')
    L.append("")
    L.append("# 旧事六页")
    L.append("")
    L.append("镇上的旧事，平时没人提。卷宗里留着六页纸；你可以在开审之前先翻一翻。")
    L.append("")
    for i, page in enumerate(DATA["lore"], 1):
        L.append(f"## {page['title']}")
        L.append("")
        for line in page["lines"]:
            L.append(line)
            L.append("")
    L.append('<a id="characters"></a>')
    L.append("")
    L.append("# 人物表 · 十八个人")
    L.append("")
    L.append("城关镇十八个人。名册上只有名字、职业和年龄；他们各自瞒了什么，得听他们自己说。")
    L.append("")
    for ch in DATA["characters"]:
        L.append(f"**{ch['name']}**　{ch['role']} · {ch['age']}岁 · {'女' if ch['she'] else '男'}　｜　登场：{'、'.join(ch['appearances'])}")
        L.append("")
        L.append(f"{ch['bio']}")
        L.append("")
    for c in DATA["cases"]:
        L.append(f'<a id="{case_anchor(c)}"></a>')
        L.append("")
        L.append(f"# 第{CN[c['no']]}案　{c['title']}")
        L.append("")
        L.append(f"*第 {c['day']} 天　｜　{c['chapter']}　｜　{c['time']}　｜　{c['victim'].split('，')[0]}之死*")
        L.append("")
        L.append(f"![第{CN[c['no']]}案 · {c['title']}]({img_rel(c['art'])})")
        L.append("")
        L.append(f"*{c['title']} · 游戏主视觉（{ART / c['art']}）*")
        L.append("")
        L.append("## 案卷信息")
        L.append("")
        L.append("| 项目 | 内容 |")
        L.append("| --- | --- |")
        L.append(f"| 案卷 | {c['chapter']} |")
        L.append(f"| 类型 | {c['typeLabel']} —— {c['typeNote']} |")
        L.append(f"| 正解 | **{c['verdictLabel']}** |")
        L.append(f"| 死者 | {c['victim']} |")
        L.append(f"| 死因 | {c['cause']} |")
        L.append(f"| 死亡时刻 | {c['time']} |")
        L.append(f"| 发现地 | {c['scene']} |")
        L.append(f"| 第一现场 | {c['firstScene']} |")
        L.append(f"| 本案破法 | {c['method']} |")
        L.append("")
        if c.get("quiz"):
            qz = c["quiz"]
            L.append(f"**核心谜面**　{qz['question']}　→　{qz['options'][qz['answer']]}")
            L.append("")
        if c.get("note"):
            L.append(f"> **阅读提示**：{c['note']}")
            L.append("")
        L.append("## 卷宗摘要（新案引言）")
        L.append("")
        for x in c["intro"]:
            L.append(x)
            L.append("")
        for key, label in [("before", "案发之前"), ("during", "案发当时"), ("after", "案发之后")]:
            L.append(f"## {label}")
            L.append("")
            for x in c["brief"][key]:
                L.append(x)
                L.append("")
        L.append("## 人物与对白")
        L.append("")
        L.append(f"*本案在镇上的五个人：{'、'.join(c['castNames'])}。以下对白按本案专属版本整理；同一人物在其他案件里说的不是这一套话。*")
        L.append("")
        L.append(dialogue_md(c["cast"], c))
        L.append("## 意外事件")
        L.append("")
        L.append("*每天开始时的三选一。下面五则是本任期可能遇见的意外；选项与后果按原文。*")
        L.append("")
        for i, ev in enumerate(c["events"], 1):
            L.append(f"### 事件{CN[i]} · {ev['title']}")
            L.append("")
            L.append(ev["text"])
            L.append("")
            for j, ch in enumerate(ev["choices"]):
                effect = EFFECT_LABEL.get(ch["effect"], ch["effect"])
                if ch["effect"] == "time" and ch.get("amount"):
                    effect += f" {ch['amount']} 小时"
                if ch["effect"] == "death" and ch.get("deathRisk"):
                    effect += f"（风险 {int(ch['deathRisk'] * 100)} %）"
                L.append(f"- **{chr(65 + j)}. {ch['label']}**　→　{ch['outcome']}　*〔{effect}〕*")
            L.append("")
        L.append("## 物证")
        L.append("")
        L.append("*关键物证以 ★ 标出。游戏里物证由“看门窗”或“盘查”随机取得；本表列出本案全部物证。*")
        L.append("")
        for e in c["evidence"]:
            star = "★ " if e["key"] else ""
            L.append(f"- **{star}{e['name']}**　——　{e['desc']}")
        L.append("")
        L.append("## 真相还原")
        L.append("")
        L.append(f"**正解**　{c['verdictLabel']}。")
        L.append("")
        L.append(f"**真凶**　{c['culpritName']}。{c['time']}，{c['culpritName'].split('（')[0]}说自己在{c['culpritClaim']}；真实去向是{c['culpritActual']}。")
        L.append("")
        L.append(f"**动机**　{c['motive']}")
        L.append("")
        if c.get("confession"):
            cf = c["confession"]
            L.append(f"**自首 / 顶罪**　{cf['name']} 到案自首：{cf['line']} {cf['flaw']} {cf['note']}")
            L.append("")
        if c.get("scenePerson"):
            L.append(f"**现场者**　{c['scenePerson']['text']}")
            L.append("")
        L.append("**卷宗复盘**")
        L.append("")
        for x in c["recon"]:
            L.append(x)
            L.append("")
        L.append("**案件时间线（正解）**")
        L.append("")
        L.append("　→　".join(c["timeline"]))
        L.append("")
        L.append("**当晚真实去向**")
        L.append("")
        L.append("| 人物 | 真实去向（括号内为 ta 的说法） |")
        L.append("| --- | --- |")
        for w in c["whereabouts"]:
            L.append(f"| {w['name']} | {w['detail']} |")
        L.append("")
        if c.get("ruling"):
            L.append("**卷宗记载**　" + "　".join(c["ruling"]))
            L.append("")
        L.append("## 判决之后")
        L.append("")
        for x in c["aftermath"]:
            L.append(x)
            L.append("")
        L.append("## 人物支线")
        L.append("")
        L.append("*判决之后，每个人各自走到了这一天——*")
        L.append("")
        for pr in c["cast"]:
            if pr.get("arc"):
                L.append(f"- **{pr['name']}**：{pr['arc']}")
        L.append("")
    # ending
    L.append('<a id="ending"></a>')
    L.append("")
    L.append("# 结局 · 卷宗合上")
    L.append("")
    L.append("第六天结束。六本案卷交上去；有人判对了所有名字，也有人把名字写在了不该写的位置。")
    L.append("")
    L.append("## 真结局 · 石场线 · 真相")
    L.append("")
    L.append("**条件**：六案全对，且六条石场线全部连上。")
    L.append("")
    for x in DATA["ending"]["lines"]:
        L.append(f"> {x}")
        L.append("")
    L.append(f"*{DATA['ending']['note']}*")
    L.append("")
    L.append("## 其他结局")
    L.append("")
    for oe in DATA["otherEndings"]:
        if oe["key"] == "truth":
            continue
        L.append(f"### {oe['title']}")
        L.append("")
        L.append(f"*{oe['note']}*")
        L.append("")
        for x in oe["lines"]:
            L.append(f"> {x}")
            L.append("")
    L.append("**—— 全剧终 ——**")
    L.append("")
    L.append('<a id="appendix"></a>')
    L.append("")
    L.append("# 附录")
    L.append("")
    L.append("## 一、案件速查")
    L.append("")
    L.append("| 案 | 标题 | 死者 | 死亡时刻 | 发现地 | 第一现场 | 真凶 | 正解 | 类型 | 破法 |")
    L.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    for q in DATA["appendix"]["quick"]:
        L.append(f"| {CN[q['no']]} | {q['title']} | {q['victim']} | {q['time']} | {q['scene']} | {q['firstScene']} | {q['culprit']} | {q['verdict']} | {q['type']} | {q['method']} |")
    L.append("")
    L.append("## 二、人物表（十八人）")
    L.append("")
    for ch in DATA["characters"]:
        L.append(f"**{ch['name']}**　{ch['role']} · {ch['age']}岁 · {'女' if ch['she'] else '男'}")
        L.append("")
        L.append(f"{ch['bio']}　*（登场：{'、'.join(ch['appearances'])}）*")
        L.append("")
    L.append("## 三、文本来源与整理说明")
    L.append("")
    for x in DATA["appendix"]["sources"]:
        L.append(f"- {x}")
    L.append("")
    for x in DATA["appendix"]["notes"]:
        L.append(f"- {x}")
    L.append("")
    L.append(f"*{DATA['meta']['version']}　｜　《证词》完整剧本（阅读版）　｜　含完整剧透*")
    L.append("")
    return "\n".join(L)


# --------------------------------------------------------------------------- HTML
CSS = r"""
:root{--ink:#211911;--ink2:#43372a;--ink3:#7a6b58;--red:#9a3328;--gold:#a7844f;--paper:#f8f2e6;--paper2:#f1e8d7;--line:#d8c9b0}
*{box-sizing:border-box}
html{background:#2a231c}
body{margin:0;background:var(--paper);color:var(--ink);font-family:"SimSun","Songti SC","Noto Serif CJK SC",serif;font-size:10.5pt;line-height:1.75}
.page{max-width:190mm;margin:0 auto;padding:0 0 12mm}
.part{page-break-before:always}
.cover{page-break-after:always;min-height:252mm;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:8mm 0 0}
.cover .eyebrow{font-family:"KaiTi","STKaiti","Kaiti SC",serif;font-size:11pt;letter-spacing:.28em;color:var(--ink3);margin:0 0 10mm}
.cover .seal{width:22mm;height:22mm;line-height:22mm;border:2px solid var(--red);border-radius:50%;color:var(--red);font-family:"KaiTi","STKaiti",serif;font-size:22pt;margin:0 auto 8mm}
.cover h1{font-family:"KaiTi","STKaiti","Kaiti SC",serif;font-weight:400;font-size:64pt;letter-spacing:.18em;margin:0 0 4mm;color:var(--ink)}
.cover .en{font-family:Georgia,serif;font-size:8pt;letter-spacing:.5em;color:var(--ink3);margin:0 0 12mm}
.cover .sub{font-family:"KaiTi","STKaiti",serif;font-size:20pt;letter-spacing:.16em;color:var(--red);margin:0 0 5mm}
.cover .tag{font-family:"KaiTi","STKaiti",serif;font-size:12pt;letter-spacing:.2em;color:var(--ink2);margin:0 0 10mm}
.cover .rule{width:70mm;height:1px;background:var(--gold);margin:0 auto 9mm}
.cover .epi{font-family:"KaiTi","STKaiti",serif;font-size:13pt;line-height:2;color:var(--ink2);margin:0 0 8mm}
.cover .art{margin-top:8mm;width:170mm;max-width:100%;border:1px solid rgba(120,90,50,.35)}
.cover .meta{font-family:"Microsoft YaHei",sans-serif;font-size:8.5pt;color:var(--ink3);line-height:1.8;margin-top:5mm}
.cover .spoiler{color:var(--red);font-family:"Microsoft YaHei",sans-serif;font-size:9pt;letter-spacing:.08em;margin-top:3mm}
h1.part-title{font-family:"KaiTi","STKaiti","Kaiti SC",serif;font-weight:400;font-size:26pt;letter-spacing:.12em;color:var(--ink);margin:0 0 2mm;padding-bottom:3mm;border-bottom:2px solid var(--red)}
.eyebrow{font-family:"Microsoft YaHei",sans-serif;font-size:8pt;letter-spacing:.2em;color:var(--ink3);margin:0 0 2mm}
h2{font-family:"KaiTi","STKaiti","Kaiti SC",serif;font-weight:400;font-size:15pt;letter-spacing:.08em;color:var(--red);margin:9mm 0 2.5mm;border-bottom:1px solid var(--line);padding-bottom:1.2mm;page-break-after:avoid}
h3{font-family:"KaiTi","STKaiti","Kaiti SC",serif;font-weight:400;font-size:12.5pt;letter-spacing:.04em;color:var(--ink);margin:6mm 0 1.5mm;page-break-after:avoid}
p{margin:0 0 2.2mm;text-align:justify;text-justify:inter-ideograph}
p.body{text-indent:2em}
p.center{text-align:center}
.small{font-size:9pt;color:var(--ink3)}
.muted{color:var(--ink3)}
blockquote{margin:2mm 0 3mm;padding:2mm 4mm;border-left:3px solid var(--gold);background:var(--paper2);color:var(--ink2);font-family:"KaiTi","STKaiti",serif;font-size:11pt;line-height:1.9}
blockquote p{margin:0 0 1mm}
.note{background:#f3ead7;border-left:3px solid var(--red);padding:3mm 4mm;margin:3mm 0 4mm;font-size:9.5pt;color:var(--ink2);page-break-inside:avoid}
.case-art{width:100%;border:1px solid rgba(120,90,50,.35);margin:2mm 0 1mm;page-break-inside:avoid}
.caption{font-family:"Microsoft YaHei",sans-serif;font-size:8pt;color:var(--ink3);text-align:right;margin:0 0 5mm}
table{width:100%;border-collapse:collapse;margin:2mm 0 4mm;font-size:9.5pt;page-break-inside:avoid}
th,td{border:1px solid var(--line);padding:1.5mm 2.2mm;vertical-align:top;text-align:left}
th{background:var(--paper2);font-family:"Microsoft YaHei",sans-serif;font-weight:normal;color:var(--ink2);width:22%}
.info td:first-child{width:22%;background:var(--paper2);font-family:"Microsoft YaHei",sans-serif;font-size:8.8pt;color:var(--ink2)}
.info td:last-child{width:78%}
tr{page-break-inside:avoid}
ul,ol{margin:1mm 0 3mm;padding-left:6mm}
li{margin:0 0 1.3mm}
.cast{border-top:1px solid var(--line);margin-top:4mm;padding-top:2mm;page-break-inside:auto}
.cast h3{margin-top:0}
.tags{display:inline-block;font-family:"Microsoft YaHei",sans-serif;font-size:8pt;color:var(--red);border:1px solid rgba(154,51,40,.45);padding:0 2mm;margin-left:1.5mm;vertical-align:1px}
.profile{font-size:9.5pt;color:var(--ink2);margin:0 0 1.2mm}
.profile b{font-family:"Microsoft YaHei",sans-serif;font-weight:normal;color:var(--ink3);font-size:8.5pt;letter-spacing:.05em;margin-right:1.5mm}
.beat-label{font-family:"Microsoft YaHei",sans-serif;font-size:8pt;letter-spacing:.16em;color:var(--gold);margin:2.6mm 0 1mm;page-break-after:avoid}
.beat{margin:0 0 1.4mm;padding:1.4mm 3mm;border-left:2px solid #bfa47a;background:#f5eee0;font-size:10.5pt;line-height:1.8;page-break-inside:avoid}
.beat .who{font-family:"KaiTi","STKaiti",serif;font-weight:bold;color:var(--red);margin-right:1.6mm}
.beat.you .who{color:#41576a}
.beat.stage{border-left:none;background:none;color:var(--ink3);font-size:9pt;padding:0 3mm;font-family:"Microsoft YaHei",sans-serif}
.ev{margin:3mm 0 2mm}
.ev-title{font-family:"KaiTi","STKaiti",serif;font-size:12pt;color:var(--ink);margin:0 0 1mm}
.choice{margin:0 0 1.3mm;padding-left:1mm;font-size:9.8pt}
.choice .k{font-family:"Microsoft YaHei",sans-serif;color:var(--red);font-size:8.5pt;margin-right:1.5mm}
.choice .fx{font-family:"Microsoft YaHei",sans-serif;font-size:8pt;color:var(--ink3);white-space:nowrap}
.arc{border-left:3px solid var(--gold);padding:2mm 4mm;background:#f5eee0;margin:1.5mm 0 3mm}
.ending-line{font-family:"KaiTi","STKaiti",serif;font-size:12.5pt;line-height:2.1;margin:1mm 0 2mm;padding-left:5mm;border-left:2px solid var(--line)}
.toc{display:grid;grid-template-columns:1fr 1fr;gap:1mm 8mm;font-size:10pt;margin:2mm 0 5mm}
.toc a{color:var(--ink2);text-decoration:none;border-bottom:1px dotted var(--line);padding:1.2mm 0;display:block}
.toc a:hover{color:var(--red)}
.syn p{text-indent:2em;font-size:11pt;line-height:2}
.epigraph{font-family:"KaiTi","STKaiti",serif;font-size:13pt;text-align:center;color:var(--ink2);margin:5mm 0 2mm}
.fin{font-family:"KaiTi","STKaiti",serif;font-size:15pt;text-align:center;letter-spacing:.3em;color:var(--red);margin:18mm 0 2mm}
a{color:var(--red)}
@media print{html{background:var(--paper)} .page{padding-bottom:0} a{color:inherit;text-decoration:none}}
"""


def dialogue_html(cast):
    out = []
    for idx, pr in enumerate(cast, 1):
        tags = "".join(f'<span class="tags">{esc(t)}</span>' for t in pr["tags"])
        out.append('<div class="cast">')
        out.append(f'<h3>{idx}. {esc(pr["name"])}　<span class="muted">{esc(pr["role"])} · {pr["age"]}岁 · {"女" if pr["she"] else "男"}</span>{tags}</h3>')
        out.append(f'<p class="profile"><b>人物小传</b>{esc(pr["bio"])}</p>')
        out.append(f'<p class="profile"><b>人物秘密</b>{esc(pr["secret"])}</p>')
        if pr.get("tie"):
            out.append(f'<p class="profile"><b>与旧案</b>{esc(pr["tie"])}</p>')
        if pr.get("voice"):
            out.append(f'<p class="profile"><b>说话的样子</b>{esc(pr["voice"])}</p>')
        out.append(f'<p class="profile"><b>声称</b>{esc(pr["claim"])}</p>')
        for b in pr["blocks"]:
            out.append(f'<div class="beat-label">〔{esc(b["label"])}〕</div>')
            for beat in b["beats"]:
                if beat["who"] == "you":
                    out.append(f'<p class="beat you"><span class="who">法官</span>{esc(beat["text"])}</p>')
                elif beat["who"] == "stage":
                    out.append(f'<p class="beat stage">{esc(beat["text"])}</p>')
                else:
                    out.append(f'<p class="beat"><span class="who">{esc(pr["name"])}</span>{esc(beat["text"])}</p>')
        out.append('</div>')
    return "\n".join(out)


def html_doc():
    m = DATA["meta"]
    L = []
    L.append('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>证词 · 完整剧本</title>')
    L.append(f'<style>{CSS}</style></head><body>')
    # cover
    L.append('<section class="cover">')
    L.append(f'<p class="eyebrow">{esc(m["tagline"])}</p>')
    L.append('<div class="seal">卷</div>')
    L.append(f'<h1>{esc(m["title"])}</h1>')
    L.append(f'<p class="en">{esc(m["en"])}</p>')
    L.append(f'<p class="sub">{esc(m["subtitle"])}</p>')
    L.append('<div class="rule"></div>')
    L.append(f'<p class="epi">{esc(m["epigraph"])}</p>')
    L.append(f'<img class="art" src="{esc(img_abs(m["coverArt"]))}" alt="封面：城关镇夜色">')
    L.append(f'<p class="meta">{esc(m["version"])}<br>阅读版</p>')
    L.append(f'<p class="spoiler">{esc(m["spoiler"])}</p>')
    L.append('</section>')
    # front matter
    L.append('<section class="part">')
    L.append('<p class="eyebrow">阅读之前</p><h1 class="part-title">阅读说明</h1>')
    for x in DATA["readingNote"]:
        L.append(f'<p class="body">{esc(x)}</p>')
    L.append('<h2>目录</h2><div class="toc">')
    for title, anchor in part_toc():
        L.append(f'<a href="{anchor}">{esc(title)}</a>')
    L.append('</div>')
    L.append('<h2>故事梗概</h2><div class="syn">')
    for x in DATA["synopsis"]:
        L.append(f'<p>{esc(x)}</p>')
    L.append('</div>')
    L.append('</section>')
    # prologue
    p = DATA["prologue"]
    L.append('<section class="part" id="prologue">')
    L.append(f'<p class="eyebrow">{esc(p["eyebrow"])}</p>')
    L.append(f'<h1 class="part-title">序章　{esc(p["title"])}</h1>')
    for x in p["paragraphs"]:
        L.append(f'<p class="body">{esc(x)}</p>')
    L.append(f'<p class="note">{esc(p["linkNote"])}</p>')
    L.append('</section>')
    # lore
    L.append('<section class="part" id="lore"><p class="eyebrow">卷宗之外的六页纸</p><h1 class="part-title">旧事六页</h1>')
    L.append('<p class="body">镇上的旧事，平时没人提。卷宗里留着六页纸；你可以在开审之前先翻一翻。</p>')
    for page in DATA["lore"]:
        L.append(f'<h2>{esc(page["title"])}</h2>')
        for line in page["lines"]:
            L.append(f'<p class="body">{esc(line)}</p>')
    L.append('</section>')
    # characters
    L.append('<section class="part" id="characters"><p class="eyebrow">名册</p><h1 class="part-title">人物表 · 十八个人</h1>')
    L.append('<p class="body">城关镇十八个人。名册上只有名字、职业和年龄；他们各自瞒了什么，得听他们自己说。</p>')
    for ch in DATA["characters"]:
        L.append(f'<p style="margin-top:2.2mm"><b style="font-family:\'KaiTi\',serif;font-size:12pt">{esc(ch["name"])}</b>　{esc(ch["role"])} · {ch["age"]}岁 · {"女" if ch["she"] else "男"}　<span class="small">登场：{esc("、".join(ch["appearances"]))}</span></p>')
        L.append(f'<p class="body">{esc(ch["bio"])}</p>')
    L.append('</section>')
    # cases
    for c in DATA["cases"]:
        num = CN[c["no"]]
        L.append(f'<section class="part" id="{case_anchor(c)}">')
        L.append(f'<p class="eyebrow">第 {c["day"]} 天　｜　{esc(c["chapter"])}　｜　{esc(c["time"])}</p>')
        L.append(f'<h1 class="part-title">第{num}案　{esc(c["title"])}</h1>')
        L.append(f'<img class="case-art" src="{esc(img_abs(c["art"]))}" alt="{esc(c["title"])}">')
        L.append(f'<p class="caption">{esc(c["title"])} · 游戏主视觉（{esc(c["chapter"])}）</p>')
        L.append('<h2>案卷信息</h2><table class="info">')
        rows = [
            ("案卷", c["chapter"]), ("类型", f'{c["typeLabel"]} —— {c["typeNote"]}'), ("正解", c["verdictLabel"]),
            ("死者", c["victim"]), ("死因", c["cause"]), ("死亡时刻", c["time"]), ("发现地", c["scene"]), ("第一现场", c["firstScene"]), ("本案破法", c["method"]),
        ]
        for k, v in rows:
            L.append(f'<tr><td>{esc(k)}</td><td>{esc(v)}</td></tr>')
        L.append('</table>')
        if c.get("quiz"):
            qz = c["quiz"]
            L.append(f'<p class="profile"><b>核心谜面</b>{esc(qz["question"])}　→　{esc(qz["options"][qz["answer"]])}</p>')
        if c.get("note"):
            L.append(f'<div class="note"><b>阅读提示</b>　{esc(c["note"])}</div>')
        L.append('<h2>卷宗摘要（新案引言）</h2>')
        for x in c["intro"]:
            L.append(f'<p class="body">{esc(x)}</p>')
        for key, label in [("before", "案发之前"), ("during", "案发当时"), ("after", "案发之后")]:
            L.append(f'<h2>{label}</h2>')
            for x in c["brief"][key]:
                L.append(f'<p class="body">{esc(x)}</p>')
        L.append('<h2>人物与对白</h2>')
        L.append(f'<p class="small">本案在镇上的五个人：{esc("、".join(c["castNames"]))}。以下对白按本案专属版本整理；同一人物在其他案件里说的不是这一套话。</p>')
        L.append(dialogue_html(c["cast"]))
        L.append('<h2>意外事件</h2><p class="small">每天开始时的三选一。下面五则是本任期可能遇见的意外；选项与后果按原文。</p>')
        for i, ev in enumerate(c["events"], 1):
            L.append(f'<div class="ev"><p class="ev-title">事件{CN[i]} · {esc(ev["title"])}</p><p>{esc(ev["text"])}</p>')
            for j, ch in enumerate(ev["choices"]):
                effect = EFFECT_LABEL.get(ch["effect"], ch["effect"])
                if ch["effect"] == "time" and ch.get("amount"):
                    effect += f" {ch['amount']} 小时"
                if ch["effect"] == "death" and ch.get("deathRisk"):
                    effect += f"（风险 {int(ch['deathRisk'] * 100)} %）"
                L.append(f'<p class="choice"><span class="k">{chr(65 + j)}</span><b>{esc(ch["label"])}</b>　→　{esc(ch["outcome"])}　<span class="fx">〔{esc(effect)}〕</span></p>')
            L.append('</div>')
        L.append('<h2>物证</h2><p class="small">关键物证以 ★ 标出。游戏里物证由“看门窗”或“盘查”随机取得；本表列出本案全部物证。</p><ul>')
        for e in c["evidence"]:
            L.append(f'<li><b>{"★ " if e["key"] else ""}{esc(e["name"])}</b>　——　{esc(e["desc"])}</li>')
        L.append('</ul>')
        L.append('<h2>真相还原</h2>')
        L.append(f'<p><b>正解</b>　{esc(c["verdictLabel"])}。</p>')
        L.append(f'<p><b>真凶</b>　{esc(c["culpritName"])}。{esc(c["time"])}，{esc(c["culpritName"].split("（")[0])}说自己在{esc(c["culpritClaim"])}；真实去向是{esc(c["culpritActual"])}。</p>')
        L.append(f'<p><b>动机</b>　{esc(c["motive"])}</p>')
        if c.get("confession"):
            cf = c["confession"]
            L.append(f'<p><b>自首 / 顶罪</b>　{esc(cf["name"])} 到案自首：{esc(cf["line"])} {esc(cf["flaw"])} {esc(cf["note"])}</p>')
        if c.get("scenePerson"):
            L.append(f'<p><b>现场者</b>　{esc(c["scenePerson"]["text"])}</p>')
        L.append('<h3>卷宗复盘</h3>')
        for x in c["recon"]:
            L.append(f'<p class="body">{esc(x)}</p>')
        L.append('<h3>案件时间线（正解）</h3>')
        L.append('<p>' + '　→　'.join(esc(x) for x in c["timeline"]) + '</p>')
        L.append('<h3>当晚真实去向</h3><table><tr><th>人物</th><th>真实去向（括号内为 ta 的说法）</th></tr>')
        for w in c["whereabouts"]:
            L.append(f'<tr><td style="width:22%">{esc(w["name"])}</td><td>{esc(w["detail"])}</td></tr>')
        L.append('</table>')
        if c.get("ruling"):
            L.append(f'<p class="small"><b>卷宗记载</b>　{esc("　".join(c["ruling"]))}</p>')
        L.append('<h2>判决之后</h2>')
        for x in c["aftermath"]:
            L.append(f'<p class="body">{esc(x)}</p>')
        L.append('<h2>人物支线</h2><p class="small">判决之后，每个人各自走到了这一天——</p>')
        for pr in c["cast"]:
            if pr.get("arc"):
                L.append(f'<p class="arc"><b>{esc(pr["name"])}</b>　{esc(pr["arc"])}</p>')
        L.append('</section>')
    # ending
    L.append('<section class="part" id="ending"><p class="eyebrow">第六天 · 终章</p><h1 class="part-title">结局 · 卷宗合上</h1>')
    L.append('<p class="body">第六天结束。六本案卷交上去；有人判对了所有名字，也有人把名字写在了不该写的位置。</p>')
    L.append('<h2>真结局 · 石场线 · 真相</h2>')
    L.append('<p class="note"><b>条件</b>　六案全对，且六条石场线全部连上。</p>')
    for x in DATA["ending"]["lines"]:
        L.append(f'<p class="ending-line">{esc(x)}</p>')
    L.append(f'<p class="small" style="text-align:center">{esc(DATA["ending"]["note"])}</p>')
    L.append('<h2>其他结局</h2>')
    for oe in DATA["otherEndings"]:
        if oe["key"] == "truth":
            continue
        L.append(f'<h3>{esc(oe["title"])}</h3><p class="small">{esc(oe["note"])}</p>')
        for x in oe["lines"]:
            L.append(f'<p class="ending-line" style="font-size:11pt">{esc(x)}</p>')
    L.append('<p class="fin">——　全剧终　——</p></section>')
    # appendix
    L.append('<section class="part" id="appendix"><p class="eyebrow">附录</p><h1 class="part-title">附录</h1>')
    L.append('<h2>一、案件速查</h2><table><tr><th>案</th><th>标题</th><th>死者</th><th>时刻</th><th>发现地</th><th>第一现场</th><th>真凶</th><th>正解</th><th>类型</th><th>破法</th></tr>')
    for qq in DATA["appendix"]["quick"]:
        L.append(''.join(f'<td>{esc(v)}</td>' for v in [CN[qq["no"]], qq["title"], qq["victim"], qq["time"], qq["scene"], qq["firstScene"], qq["culprit"], qq["verdict"], qq["type"], qq["method"]]))
        L[-1] = '<tr>' + L[-1] + '</tr>'
    L.append('</table>')
    L.append('<h2>二、人物表（十八人）</h2>')
    for ch in DATA["characters"]:
        L.append(f'<p style="margin-top:2mm"><b style="font-family:\'KaiTi\',serif;font-size:12pt">{esc(ch["name"])}</b>　{esc(ch["role"])} · {ch["age"]}岁 · {"女" if ch["she"] else "男"}　<span class="small">登场：{esc("、".join(ch["appearances"]))}</span></p>')
        L.append(f'<p class="body">{esc(ch["bio"])}</p>')
    L.append('<h2>三、文本来源与整理说明</h2><ul>')
    for x in DATA["appendix"]["sources"] + DATA["appendix"]["notes"]:
        L.append(f'<li>{esc(x)}</li>')
    L.append('</ul>')
    L.append(f'<p class="small" style="text-align:center;margin-top:8mm">{esc(DATA["meta"]["version"])}　｜　《证词》完整剧本（阅读版）　｜　含完整剧透</p>')
    L.append('</section></body></html>')
    return "\n".join(L)


# --------------------------------------------------------------------------- DOCX
def build_docx(path):
    from docx import Document
    from docx.shared import Pt, Cm, RGBColor
    from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
    from docx.enum.text import WD_TAB_ALIGNMENT, WD_TAB_LEADER
    from docx.enum.table import WD_TABLE_ALIGNMENT
    from docx.oxml.ns import qn
    from docx.oxml import OxmlElement

    INK = RGBColor(0x21, 0x19, 0x11)
    INK2 = RGBColor(0x43, 0x37, 0x2a)
    INK3 = RGBColor(0x7a, 0x6b, 0x58)
    RED = RGBColor(0x9a, 0x33, 0x28)
    GOLD = RGBColor(0xa7, 0x84, 0x4f)

    doc = Document()
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.top_margin, sec.bottom_margin = Cm(2.1), Cm(1.9)
    sec.left_margin, sec.right_margin = Cm(2.3), Cm(2.1)
    sec.header_distance, sec.footer_distance = Cm(1.0), Cm(0.9)
    sec.different_first_page_header_footer = True

    def set_font(style, name="SimSun", east="宋体", size=10.5, color=INK, bold=False, italic=False):
        style.font.name = name
        style.font.size = Pt(size)
        style.font.color.rgb = color
        style.font.bold = bold
        style.font.italic = italic
        rpr = style.element.get_or_add_rPr()
        rfonts = rpr.find(qn("w:rFonts"))
        if rfonts is None:
            rfonts = OxmlElement("w:rFonts"); rpr.append(rfonts)
        rfonts.set(qn("w:ascii"), name); rfonts.set(qn("w:hAnsi"), name); rfonts.set(qn("w:eastAsia"), east)

    set_font(doc.styles["Normal"], "SimSun", "宋体", 10.5, INK)
    doc.styles["Normal"].paragraph_format.line_spacing = 1.55
    doc.styles["Normal"].paragraph_format.space_after = Pt(3)
    for level, size, color, east in [(1, 23, INK, "楷体"), (2, 15, RED, "楷体"), (3, 12.5, INK, "楷体")]:
        st = doc.styles[f"Heading {level}"]
        set_font(st, "KaiTi", east, size, color, False)
        st.paragraph_format.space_before = Pt(16 if level == 1 else (11 if level == 2 else 9))
        st.paragraph_format.space_after = Pt(7 if level == 1 else 4)
        st.paragraph_format.keep_with_next = True
        st.paragraph_format.line_spacing = 1.2

    def runfont(run, name="SimSun", east="宋体", size=10.5, color=INK, bold=False, italic=False, spacing=None):
        run.font.name = name; run.font.size = Pt(size); run.font.color.rgb = color; run.bold = bold; run.italic = italic
        rpr = run._element.get_or_add_rPr(); rf = rpr.find(qn("w:rFonts"))
        if rf is None:
            rf = OxmlElement("w:rFonts"); rpr.append(rf)
        rf.set(qn("w:ascii"), name); rf.set(qn("w:hAnsi"), name); rf.set(qn("w:eastAsia"), east)
        if spacing is not None:
            sp = OxmlElement("w:spacing"); sp.set(qn("w:val"), str(spacing)); rpr.append(sp)

    def shade(p, fill):
        pPr = p._p.get_or_add_pPr()
        sh = OxmlElement("w:shd"); sh.set(qn("w:val"), "clear"); sh.set(qn("w:color"), "auto"); sh.set(qn("w:fill"), fill); pPr.append(sh)

    def lborder(p, color="B39258", sz="18"):
        pPr = p._p.get_or_add_pPr()
        pbdr = OxmlElement("w:pBdr"); left = OxmlElement("w:left")
        left.set(qn("w:val"), "single"); left.set(qn("w:sz"), sz); left.set(qn("w:space"), "6"); left.set(qn("w:color"), color)
        pbdr.append(left); pPr.append(pbdr)

    def para(text="", indent=True, size=10.5, color=INK, name="SimSun", east="宋体", italic=False, align=None, before=0, after=3, keep=False):
        p = doc.add_paragraph()
        pf = p.paragraph_format
        pf.space_before = Pt(before); pf.space_after = Pt(after); pf.line_spacing = 1.55
        if indent: pf.first_line_indent = Pt(size * 2)
        if align is not None: p.alignment = align
        if keep: pf.keep_with_next = True
        if text:
            r = p.add_run(text); runfont(r, name, east, size, color, italic=italic)
        return p

    def heading(text, level=1, page_break=False, align=None):
        h = doc.add_heading(level=level)
        if page_break: h.paragraph_format.page_break_before = True
        if align is not None: h.alignment = align
        r = h.add_run(text)
        sz = {1: 23, 2: 15, 3: 12.5}[level]; col = {1: INK, 2: RED, 3: INK}[level]
        runfont(r, "KaiTi", "楷体", sz, col)
        if level == 1:
            # bottom border via pPr
            pPr = h._p.get_or_add_pPr(); pbdr = OxmlElement("w:pBdr"); bottom = OxmlElement("w:bottom")
            bottom.set(qn("w:val"), "single"); bottom.set(qn("w:sz"), "16"); bottom.set(qn("w:space"), "6"); bottom.set(qn("w:color"), "9A3328")
            pbdr.append(bottom); pPr.append(pbdr)
        return h

    def eyebrow(text, new_page=False):
        p = doc.add_paragraph(); p.paragraph_format.space_before = Pt(0); p.paragraph_format.space_after = Pt(1); p.paragraph_format.keep_with_next = True
        if new_page:
            p.paragraph_format.page_break_before = True
        r = p.add_run(text); runfont(r, "Microsoft YaHei", "微软雅黑", 8.5, INK3, spacing=20)

    def add_picture(rel, width_cm=16.0, caption=None):
        try:
            doc.add_picture(str(ART / rel), width=Cm(width_cm))
            p = doc.paragraphs[-1]; p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_before = Pt(5); p.paragraph_format.space_after = Pt(2)
        except Exception as e:
            para(f"[插图缺失：{rel}]", indent=False, color=INK3)
        if caption:
            para(caption, indent=False, size=8.5, color=INK3, align=WD_ALIGN_PARAGRAPH.RIGHT, after=6)

    def set_cell_bg(cell, fill):
        tcPr = cell._tc.get_or_add_tcPr(); sh = OxmlElement("w:shd"); sh.set(qn("w:val"), "clear"); sh.set(qn("w:color"), "auto"); sh.set(qn("w:fill"), fill); tcPr.append(sh)

    def table(rows, widths=None, header=True, font_size=9.5):
        t = doc.add_table(rows=len(rows), cols=len(rows[0]))
        t.style = "Table Grid"; t.alignment = WD_TABLE_ALIGNMENT.CENTER
        for i, row in enumerate(rows):
            for j, val in enumerate(row):
                cell = t.cell(i, j); cell.text = ""
                p = cell.paragraphs[0]; p.paragraph_format.space_after = Pt(0); p.paragraph_format.line_spacing = 1.3
                r = p.add_run(str(val)); runfont(r, "SimSun", "宋体", font_size, INK2 if not (header and i == 0) else INK, bold=(header and i == 0))
                if header and i == 0:
                    set_cell_bg(cell, "EFE5D2")
                elif j == 0:
                    set_cell_bg(cell, "F6F0E3")
        if widths:
            for row in t.rows:
                for j, w in enumerate(widths):
                    row.cells[j].width = Cm(w)
        # small space after table
        p = doc.add_paragraph(); p.paragraph_format.space_after = Pt(2); p.paragraph_format.line_spacing = 0.8
        return t

    def field(paragraph, instr):
        r = paragraph.add_run(); fld = OxmlElement("w:fldChar"); fld.set(qn("w:fldCharType"), "begin"); r._r.append(fld)
        r = paragraph.add_run(); it = OxmlElement("w:instrText"); it.set(qn("xml:space"), "preserve"); it.text = instr; r._r.append(it)
        r = paragraph.add_run(); fld = OxmlElement("w:fldChar"); fld.set(qn("w:fldCharType"), "end"); r._r.append(fld)

    # header/footer (not on first cover page)
    hp = sec.header.paragraphs[0]; hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    hr = hp.add_run("证 词 　·　 完 整 剧 本"); runfont(hr, "KaiTi", "楷体", 9, INK3, spacing=20)
    fp = sec.footer.paragraphs[0]; fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = fp.add_run("第 "); runfont(r, "SimSun", "宋体", 9, INK3)
    field(fp, "PAGE"); r = fp.add_run(" 页"); runfont(r, "SimSun", "宋体", 9, INK3)

    m = DATA["meta"]
    # cover
    para("", indent=False, after=0)
    para(m["tagline"], indent=False, size=11, color=INK3, name="KaiTi", east="楷体", align=WD_ALIGN_PARAGRAPH.CENTER, before=50, after=18)
    para("卷", indent=False, size=24, color=RED, name="KaiTi", east="楷体", align=WD_ALIGN_PARAGRAPH.CENTER, after=10)
    para(m["title"], indent=False, size=60, color=INK, name="KaiTi", east="楷体", align=WD_ALIGN_PARAGRAPH.CENTER, after=4)
    para(m["en"], indent=False, size=8, color=INK3, name="Georgia", east="宋体", align=WD_ALIGN_PARAGRAPH.CENTER, after=24)
    para(m["subtitle"], indent=False, size=19, color=RED, name="KaiTi", east="楷体", align=WD_ALIGN_PARAGRAPH.CENTER, after=16)
    para("—　—　—", indent=False, size=9, color=GOLD, align=WD_ALIGN_PARAGRAPH.CENTER, after=14)
    para(m["epigraph"], indent=False, size=12.5, color=INK2, name="KaiTi", east="楷体", align=WD_ALIGN_PARAGRAPH.CENTER, after=10)
    add_picture(m["coverArt"], 15.2)
    para(f"{m['version']}　｜　阅读版", indent=False, size=8.5, color=INK3, name="Microsoft YaHei", east="微软雅黑", align=WD_ALIGN_PARAGRAPH.CENTER, before=5, after=2)
    para(m["spoiler"], indent=False, size=9, color=RED, name="Microsoft YaHei", east="微软雅黑", align=WD_ALIGN_PARAGRAPH.CENTER, after=0)

    # reading note + synopsis + toc
    heading("阅读说明", 1, page_break=True)
    for x in DATA["readingNote"]:
        para(x)
    heading("目录", 2)
    for title, anchor in part_toc():
        pt = doc.add_paragraph(); pt.paragraph_format.space_before = Pt(1); pt.paragraph_format.space_after = Pt(2); pt.paragraph_format.line_spacing = 1.35
        pt.paragraph_format.tab_stops.add_tab_stop(Cm(16.4), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
        r = pt.add_run(title); runfont(r, "KaiTi", "楷体", 11, INK2)
        r = pt.add_run("\t" + str(TOC_PAGES.get(anchor, ""))); runfont(r, "SimSun", "宋体", 9.5, INK3)
    heading("故事梗概", 2)
    for x in DATA["synopsis"]:
        para(x, size=11)

    # prologue
    p = DATA["prologue"]
    eyebrow(p["eyebrow"], True)
    heading("序章　" + p["title"], 1, page_break=False)
    for x in p["paragraphs"]:
        para(x)
    pn = para(p["linkNote"], indent=False, size=9.5, color=INK3)
    shade(pn, "F3EAD7"); lborder(pn, "9A3328")

    # lore
    eyebrow("卷宗之外的六页纸", True)
    heading("旧事六页", 1, page_break=False)
    para("镇上的旧事，平时没人提。卷宗里留着六页纸；你可以在开审之前先翻一翻。")
    for page in DATA["lore"]:
        heading(page["title"], 2)
        for line in page["lines"]:
            para(line)

    # characters
    eyebrow("名册", True)
    heading("人物表 · 十八个人", 1, page_break=False)
    para("城关镇十八个人。名册上只有名字、职业和年龄；他们各自瞒了什么，得听他们自己说。")
    for ch in DATA["characters"]:
        p0 = doc.add_paragraph(); p0.paragraph_format.space_before = Pt(7); p0.paragraph_format.space_after = Pt(1); p0.paragraph_format.keep_with_next = True
        r = p0.add_run(ch["name"]); runfont(r, "KaiTi", "楷体", 12.5, INK)
        r = p0.add_run(f"　{ch['role']} · {ch['age']}岁 · {'女' if ch['she'] else '男'}　"); runfont(r, "SimSun", "宋体", 9.5, INK3)
        r = p0.add_run("登场：" + "、".join(ch["appearances"])); runfont(r, "Microsoft YaHei", "微软雅黑", 8, INK3)
        para(ch["bio"], size=10)

    # cases
    for c in DATA["cases"]:
        num = CN[c["no"]]
        eyebrow(f"第 {c['day']} 天　｜　{c['chapter']}　｜　{c['time']}　｜　{c['victim'].split('，')[0]}之死", True)
        heading(f"第{num}案　{c['title']}", 1, page_break=False)
        add_picture(c["art"], 16.0, f"{c['title']} · 游戏主视觉（{c['chapter']}）")
        heading("案卷信息", 2)
        rows = [("项目", "内容")]
        rows += [("案卷", c["chapter"]), ("类型", f"{c['typeLabel']} —— {c['typeNote']}"), ("正解", c["verdictLabel"]), ("死者", c["victim"]), ("死因", c["cause"]), ("死亡时刻", c["time"]), ("发现地", c["scene"]), ("第一现场", c["firstScene"]), ("本案破法", c["method"])]
        table(rows, widths=[3.2, 13.0])
        if c.get("quiz"):
            qz = c["quiz"]
            pz = para(f"核心谜面　{qz['question']}　→　{qz['options'][qz['answer']]}", indent=False, size=10)
        if c.get("note"):
            pn = para("阅读提示　" + c["note"], indent=False, size=9.5, color=INK2)
            shade(pn, "F3EAD7"); lborder(pn, "9A3328")
        heading("卷宗摘要（新案引言）", 2)
        for x in c["intro"]:
            para(x)
        for key, label in [("before", "案发之前"), ("during", "案发当时"), ("after", "案发之后")]:
            heading(label, 2)
            for x in c["brief"][key]:
                para(x)
        heading("人物与对白", 2)
        para(f"本案在镇上的五个人：{'、'.join(c['castNames'])}。以下对白按本案专属版本整理；同一人物在其他案件里说的不是这一套话。", indent=False, size=9.5, color=INK3)
        for idx, pr in enumerate(c["cast"], 1):
            p0 = doc.add_paragraph(); p0.paragraph_format.space_before = Pt(13); p0.paragraph_format.space_after = Pt(2); p0.paragraph_format.keep_with_next = True
            r = p0.add_run(f"{idx}. {pr['name']}"); runfont(r, "KaiTi", "楷体", 13, INK)
            r = p0.add_run(f"　{pr['role']} · {pr['age']}岁 · {'女' if pr['she'] else '男'}"); runfont(r, "SimSun", "宋体", 9.5, INK2)
            if pr["tags"]:
                r = p0.add_run("　—　" + "、".join(pr["tags"])); runfont(r, "Microsoft YaHei", "微软雅黑", 8.5, RED)
            for label, val in [("人物小传", pr["bio"]), ("人物秘密", pr["secret"]), ("与旧案的关系", pr.get("tie", "")), ("说话的样子", pr.get("voice", "")), ("声称", pr["claim"])]:
                if not val:
                    continue
                pp = doc.add_paragraph(); pp.paragraph_format.space_after = Pt(1.5); pp.paragraph_format.line_spacing = 1.45
                r = pp.add_run(label + "　"); runfont(r, "Microsoft YaHei", "微软雅黑", 8.5, INK3)
                r = pp.add_run(val); runfont(r, "SimSun", "宋体", 9.8, INK2)
            for b in pr["blocks"]:
                pl = doc.add_paragraph(); pl.paragraph_format.space_before = Pt(5); pl.paragraph_format.space_after = Pt(1.5); pl.paragraph_format.keep_with_next = True
                r = pl.add_run("〔" + b["label"] + "〕"); runfont(r, "Microsoft YaHei", "微软雅黑", 8, GOLD, spacing=12)
                for beat in b["beats"]:
                    pb = doc.add_paragraph(); pb.paragraph_format.left_indent = Cm(0.5); pb.paragraph_format.right_indent = Cm(0.2)
                    pb.paragraph_format.space_before = Pt(0); pb.paragraph_format.space_after = Pt(1.5); pb.paragraph_format.line_spacing = 1.55
                    pb.paragraph_format.keep_together = True
                    if beat["who"] == "stage":
                        r = pb.add_run(beat["text"]); runfont(r, "Microsoft YaHei", "微软雅黑", 8.5, INK3, italic=True)
                        pb.paragraph_format.left_indent = Cm(0.9)
                    else:
                        shade(pb, "F6EFE1"); lborder(pb, "BFA47A", "12")
                        if beat["who"] == "you":
                            r = pb.add_run("法官　"); runfont(r, "KaiTi", "楷体", 10.5, RGBColor(0x41, 0x57, 0x6a), bold=True)
                        else:
                            r = pb.add_run(pr["name"] + "　"); runfont(r, "KaiTi", "楷体", 10.5, RED, bold=True)
                        r = pb.add_run(beat["text"]); runfont(r, "SimSun", "宋体", 10.5, INK)
        heading("意外事件", 2)
        para("每天开始时的三选一。下面五则是本任期可能遇见的意外；选项与后果按原文。", indent=False, size=9.5, color=INK3)
        for i, ev in enumerate(c["events"], 1):
            pe = doc.add_paragraph(); pe.paragraph_format.space_before = Pt(8); pe.paragraph_format.space_after = Pt(1.5); pe.paragraph_format.keep_with_next = True
            r = pe.add_run(f"事件{CN[i]} · {ev['title']}"); runfont(r, "KaiTi", "楷体", 12, INK)
            para(ev["text"], indent=True, size=10)
            for j, ch in enumerate(ev["choices"]):
                effect = EFFECT_LABEL.get(ch["effect"], ch["effect"])
                if ch["effect"] == "time" and ch.get("amount"):
                    effect += f" {ch['amount']} 小时"
                if ch["effect"] == "death" and ch.get("deathRisk"):
                    effect += f"（风险 {int(ch['deathRisk'] * 100)} %）"
                pc = doc.add_paragraph(); pc.paragraph_format.left_indent = Cm(0.6); pc.paragraph_format.first_line_indent = Cm(-0.6); pc.paragraph_format.space_after = Pt(1.5); pc.paragraph_format.line_spacing = 1.45
                r = pc.add_run(chr(65 + j) + "　"); runfont(r, "Microsoft YaHei", "微软雅黑", 8.5, RED)
                r = pc.add_run(ch["label"]); runfont(r, "KaiTi", "楷体", 10.5, INK2)
                r = pc.add_run("　→　" + ch["outcome"]); runfont(r, "SimSun", "宋体", 9.8, INK2)
                r = pc.add_run("　〔" + effect + "〕"); runfont(r, "Microsoft YaHei", "微软雅黑", 8, INK3)
        heading("物证", 2)
        para("关键物证以 ★ 标出。游戏里物证由“看门窗”或“盘查”随机取得；本表列出本案全部物证。", indent=False, size=9.5, color=INK3)
        for e in c["evidence"]:
            pe = doc.add_paragraph(); pe.paragraph_format.left_indent = Cm(0.6); pe.paragraph_format.first_line_indent = Cm(-0.5); pe.paragraph_format.space_after = Pt(1.5); pe.paragraph_format.line_spacing = 1.45
            r = pe.add_run(("★ " if e["key"] else "· ") + e["name"]); runfont(r, "KaiTi", "楷体", 11, RED if e["key"] else INK)
            r = pe.add_run("　——　" + e["desc"]); runfont(r, "SimSun", "宋体", 10, INK2)
        heading("真相还原", 2)
        pv = para("", indent=False); shade(pv, "F3EAD7"); lborder(pv, "9A3328")
        r = pv.add_run("正解　"); runfont(r, "Microsoft YaHei", "微软雅黑", 8.5, INK3)
        r = pv.add_run(c["verdictLabel"] + "。"); runfont(r, "KaiTi", "楷体", 11.5, RED, bold=True)
        for label, text in [
            ("真凶", f"{c['culpritName']}。{c['time']}，{c['culpritName'].split('（')[0]}说自己在{c['culpritClaim']}；真实去向是{c['culpritActual']}。"),
            ("动机", c["motive"]),
        ]:
            pp = doc.add_paragraph(); pp.paragraph_format.space_after = Pt(2); pp.paragraph_format.line_spacing = 1.55
            r = pp.add_run(label + "　"); runfont(r, "Microsoft YaHei", "微软雅黑", 8.5, INK3)
            r = pp.add_run(text); runfont(r, "SimSun", "宋体", 10.2, INK)
        if c.get("confession"):
            cf = c["confession"]
            pp = doc.add_paragraph(); pp.paragraph_format.space_after = Pt(2); pp.paragraph_format.line_spacing = 1.55
            r = pp.add_run("自首 / 顶罪　"); runfont(r, "Microsoft YaHei", "微软雅黑", 8.5, INK3)
            r = pp.add_run(f"{cf['name']} 到案自首：{cf['line']} {cf['flaw']} {cf['note']}"); runfont(r, "SimSun", "宋体", 10.2, INK)
        if c.get("scenePerson"):
            pp = doc.add_paragraph(); pp.paragraph_format.space_after = Pt(2); pp.paragraph_format.line_spacing = 1.55
            r = pp.add_run("现场者　"); runfont(r, "Microsoft YaHei", "微软雅黑", 8.5, INK3); r = pp.add_run(c["scenePerson"]["text"]); runfont(r, "SimSun", "宋体", 10.2, INK)
        heading("卷宗复盘", 3)
        for x in c["recon"]:
            para(x)
        heading("案件时间线（正解）", 3)
        para("　→　".join(c["timeline"]), indent=False, size=10.2)
        heading("当晚真实去向", 3)
        table([("人物", "真实去向（括号内为 ta 的说法）")] + [(w["name"], w["detail"]) for w in c["whereabouts"]], widths=[3.6, 12.6])
        if c.get("ruling"):
            para("卷宗记载　" + "　".join(c["ruling"]), indent=False, size=9.5, color=INK3)
        heading("判决之后", 2)
        for x in c["aftermath"]:
            para(x)
        heading("人物支线", 2)
        para("判决之后，每个人各自走到了这一天——", indent=False, size=9.5, color=INK3)
        for pr in c["cast"]:
            if pr.get("arc"):
                pp = doc.add_paragraph(); pp.paragraph_format.left_indent = Cm(0.4); pp.paragraph_format.space_after = Pt(2); pp.paragraph_format.line_spacing = 1.5
                shade(pp, "F6EFE1"); lborder(pp, "B39258", "12")
                r = pp.add_run(pr["name"] + "　"); runfont(r, "KaiTi", "楷体", 10.5, INK, bold=True)
                r = pp.add_run(pr["arc"]); runfont(r, "SimSun", "宋体", 9.8, INK2)

    # ending
    eyebrow("第六天 · 终章", True)
    heading("结局 · 卷宗合上", 1, page_break=False)
    para("第六天结束。六本案卷交上去；有人判对了所有名字，也有人把名字写在了不该写的位置。")
    heading("真结局 · 石场线 · 真相", 2)
    pn = para("条件　六案全对，且六条石场线全部连上。", indent=False, size=9.5); shade(pn, "F3EAD7"); lborder(pn, "9A3328")
    for x in DATA["ending"]["lines"]:
        pp = para(x, indent=False, size=12.5, name="KaiTi", east="楷体", color=INK, before=3, after=4)
        lborder(pp, "D8C9B0", "8")
    para(DATA["ending"]["note"], indent=False, size=9.5, color=INK3, align=WD_ALIGN_PARAGRAPH.CENTER)
    heading("其他结局", 2)
    for oe in DATA["otherEndings"]:
        if oe["key"] == "truth":
            continue
        heading(oe["title"], 3)
        para(oe["note"], indent=False, size=9.5, color=INK3)
        for x in oe["lines"]:
            pp = para(x, indent=False, size=11, name="KaiTi", east="楷体", color=INK2); lborder(pp, "D8C9B0", "8")
    para("——　全剧终　——", indent=False, size=15, color=RED, name="KaiTi", east="楷体", align=WD_ALIGN_PARAGRAPH.CENTER, before=22)

    # appendix
    eyebrow("附录", True)
    heading("附录", 1, page_break=False)
    heading("一、案件速查", 2)
    rows = [("案", "标题", "死者", "时刻", "发现地", "第一现场", "真凶", "正解", "类型", "破法")]
    for qq in DATA["appendix"]["quick"]:
        rows.append((CN[qq["no"]], qq["title"], qq["victim"], qq["time"], qq["scene"], qq["firstScene"], qq["culprit"], qq["verdict"], qq["type"], qq["method"]))
    table(rows, widths=[0.7, 1.8, 1.3, 1.8, 1.1, 1.1, 1.5, 2.0, 2.0, 2.3], font_size=8)
    heading("二、人物表（十八人）", 2)
    for ch in DATA["characters"]:
        p0 = doc.add_paragraph(); p0.paragraph_format.space_before = Pt(6); p0.paragraph_format.space_after = Pt(1); p0.paragraph_format.keep_with_next = True
        r = p0.add_run(ch["name"]); runfont(r, "KaiTi", "楷体", 12, INK)
        r = p0.add_run(f"　{ch['role']} · {ch['age']}岁 · {'女' if ch['she'] else '男'}　"); runfont(r, "SimSun", "宋体", 9.5, INK3)
        r = p0.add_run("登场：" + "、".join(ch["appearances"])); runfont(r, "Microsoft YaHei", "微软雅黑", 8, INK3)
        para(ch["bio"], size=10)
    heading("三、文本来源与整理说明", 2)
    for x in DATA["appendix"]["sources"] + DATA["appendix"]["notes"]:
        pp = doc.add_paragraph(style="List Bullet"); pp.paragraph_format.space_after = Pt(2); pp.paragraph_format.line_spacing = 1.45
        r = pp.add_run(x); runfont(r, "SimSun", "宋体", 9.5, INK2)
    para(DATA["meta"]["version"] + "　｜　《证词》完整剧本（阅读版）　｜　含完整剧透", indent=False, size=8.5, color=INK3, align=WD_ALIGN_PARAGRAPH.CENTER, before=12)
    doc.core_properties.title = "证词 · 完整剧本"
    doc.core_properties.author = "《证词》创作组"
    doc.core_properties.subject = "六日六案 · 阅读版剧本"
    doc.save(str(path))


if __name__ == "__main__":
    md = md_doc()
    (OUT / "证词-完整剧本.md").write_text(md, encoding="utf-8")
    print("wrote", OUT / "证词-完整剧本.md", len(md))
    h = html_doc()
    (OUT / "script-build" / "script.html").write_text(h, encoding="utf-8")
    print("wrote", OUT / "script-build" / "script.html", len(h))
    build_docx(OUT / "证词-完整剧本.docx")
    print("wrote", OUT / "证词-完整剧本.docx")
