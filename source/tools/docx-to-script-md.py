# -*- coding: utf-8 -*-
"""把人工精修后的《证词-完整剧本.docx》同步为 Markdown（以 DOCX 为唯一真源）。

用法：python tools/docx-to-script-md.py
输出：E:/workplace/证词-完整剧本.md
说明：只读取 DOCX，不修改任何 Word 内容。样式约定与本项目导出器一致
（对话=浅底 + BFA47A 左边线；人物支线=浅底 + B39258 左边线；提示框=F3EAD7 + 9A3328；
结局行=D8C9B0 左边线；舞台提示=0.9cm 左缩进）。
"""
from pathlib import Path
import sys
from docx import Document
from docx.text.paragraph import Paragraph
from docx.table import Table
from docx.oxml.ns import qn
import re

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / '证词-完整剧本.docx'
MD = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT.parent / '证词-完整剧本.md'
MEDIA = ['game1/docs/screenshots/3d-menu-town.png', 'game1/docs/screenshots/3d-case-well.png', 'game1/docs/screenshots/3d-case-moved.png',
         'game1/docs/screenshots/3d-case-two.png', 'game1/docs/screenshots/3d-case-seventh.png', 'game1/docs/screenshots/3d-case-cabinet.png',
         'game1/docs/screenshots/3d-case-lastpage.png']

doc = Document(str(OUT))


def shd_info(p):
    pPr = p._p.pPr
    fill = None; left = None
    if pPr is not None:
        sh = pPr.find(qn('w:shd'))
        if sh is not None: fill = (sh.get(qn('w:fill')) or '').upper()
        bd = pPr.find(qn('w:pBdr'))
        if bd is not None:
            lt = bd.find(qn('w:left'))
            if lt is not None: left = (lt.get(qn('w:color')) or '').upper()
    return fill, left


def has_drawing(p):
    return p._p.findall('.//' + qn('w:drawing')) != []


def table_md(t):
    rows = [[c.text.replace('\n', '<br>').replace('|', '\\|').strip() for c in r.cells] for r in t.rows]
    if not rows: return ''
    n = max(len(r) for r in rows)
    rows = [r + [''] * (n - len(r)) for r in rows]
    out = ['| ' + ' | '.join(rows[0]) + ' |', '| ' + ' | '.join(['---'] * n) + ' |']
    for r in rows[1:]:
        out.append('| ' + ' | '.join(r) + ' |')
    return '\n'.join(out)


parts = []
img_i = 0
seen_first_h1 = False
content_index = False
front = []
cover_done = False


def flush_front():
    global cover_done
    if cover_done: return
    cover_done = True
    title = '证词'; subtitle = '完整剧本 · 六日六案'; tagline = ''; en = ''; epigraph = ''; version = ''; spoiler = ''
    for p in front:
        t = p.strip()
        if not t: continue
        if t == '卷': continue
        if t == '证词': title = t; continue
        if t == 'TESTIMONY OF A TOWN': en = t; continue
        if '完整剧本' in t and '｜' in t: subtitle = t; continue
        if t.startswith('一九七六'): tagline = t; continue
        if t.startswith('你只有六天'): epigraph = t; continue
        if t.startswith('据 v2.0.4'): version = t; continue
        if t.startswith('本剧本含完整剧透'): spoiler = t; continue
        if t in ('— — —', '—　—　—', '—— ——'): continue
    parts.append(f'![《证词》完整剧本封面]({MEDIA[0]})')
    parts.append('')
    parts.append(f'# {title} · {subtitle}')
    parts.append('')
    parts.append(f'**{en}**　｜　{tagline}' + (f'　｜　{version}' if version else ''))
    parts.append('')
    if epigraph:
        parts.append(f'> {epigraph}')
        parts.append('')
    if spoiler:
        parts.append(f'> **剧透提示**：{spoiler.removeprefix("本剧本含完整剧透：")}')
        parts.append('')


for child in doc.element.body.iterchildren():
    if child.tag == qn('w:p'):
        p = Paragraph(child, doc)
        text = p.text.strip()
        style = p.style.name if p.style is not None else 'Normal'
        if not seen_first_h1 and style != 'Heading 1':
            if has_drawing(p):
                img_i += 1       # 封面图在 flush_front() 中单独输出
            else:
                front.append(p.text)
            continue
        if style == 'Heading 1':
            if not seen_first_h1:
                flush_front(); seen_first_h1 = True
            content_index = False
            parts.append(''); parts.append('# ' + text); parts.append('')
            continue
        if style == 'Heading 2':
            content_index = (text == '内容索引')
            parts.append(''); parts.append('## ' + text); parts.append('')
            continue
        if style == 'Heading 3':
            content_index = False
            parts.append(''); parts.append('### ' + text); parts.append('')
            continue
        if style == 'List Bullet':
            content_index = False
            parts.append('- ' + text); parts.append('')
            continue
        if has_drawing(p):
            if img_i < len(MEDIA):
                parts.append(f'![第{img_i}张插图]({MEDIA[img_i]})')
                parts.append('')
            img_i += 1
            continue
        if not text:
            continue
        # 文学版题记：整段斜体（两行）→ 斜体引文
        body_runs = [r for r in p.runs if r.text.strip()]
        if body_runs and all(r.italic for r in body_runs):
            quoted = text.replace('\n', '*  \n> *')
            parts.append(f'> *{quoted}*'); parts.append('')
            continue
        # 场记小字（第 X 天 / 卷宗之外的六页纸 / 名册 / 附录 等）：跳过，信息已由标题和表格承载
        if re.match(r'^第 \d+ 天　｜　案卷', text) or text in {'卷宗之外的六页纸', '名册', '附录', '第六天 · 终章', '一九七六 · 地区法院 · 城关镇'}:
            continue
        fill, left = shd_info(p)
        # 内容索引（标题为 Heading 2 后连续普通段）
        if p.text.startswith('内容索引'):
            content_index = True
            parts.append('## 内容索引'); parts.append(''); continue
        if content_index:
            if text == '故事梗概':
                content_index = False
            else:
                parts.append('- ' + text); parts.append(''); continue
        # 对话 / 人物支线 / 提示框 / 结局行 / 舞台
        if fill == 'F6EFE1' and left == 'BFA47A':
            if '　' in text:
                who, body = text.split('　', 1)
                parts.append(f'> **{who.strip()}**：{body.strip()}'); parts.append('')
            else:
                parts.append('> ' + text); parts.append('')
            continue
        if fill == 'F6EFE1' and left == 'B39258':
            m = re.match(r'^(\S+?)\s+(.*)$', text)
            if m:
                parts.append(f'- **{m.group(1)}**　{m.group(2)}'); parts.append('')
            else:
                parts.append('- ' + text); parts.append('')
            continue
        if fill == 'F3EAD7' and left == '9A3328':
            m = re.match(r'^([^　]{2,8})　(.*)$', text)
            if m and m.group(1) in ('阅读提示', '条件', '正解'):
                parts.append(f'> **{m.group(1)}**　{m.group(2)}')
            else:
                parts.append('> ' + text)
            parts.append('')
            continue
        if left == 'D8C9B0':
            parts.append('> ' + text); parts.append('')
            continue
        # 舞台提示（0.9cm 左缩进、无底纹）
        try:
            li = p.paragraph_format.left_indent.cm if p.paragraph_format.left_indent is not None else 0
        except Exception:
            li = 0
        if li > 0.75 and fill is None and left is None:
            parts.append(f'> *{text}*'); parts.append('')
            continue
        # 事件选项 / 物证：悬挂缩进
        if li > 0.3:
            t2 = re.sub(r'^([A-C])　', r'**\1.**　', text)
            parts.append('- ' + t2); parts.append('')
            continue
        # 普通正文
        if re.match(r'^\d+\.\s', text):
            parts.append('### ' + text); parts.append('')
        elif text.startswith('核心谜面'):
            parts.append('**' + text + '**'); parts.append('')
        elif text.startswith('人物小传') or text.startswith('人物秘密') or text.startswith('与旧案的关系') or text.startswith('说话的样子') or text.startswith('声称'):
            m = re.match(r'^([^　]{2,8})　(.*)$', text)
            if m: parts.append(f'**{m.group(1)}**　{m.group(2)}')
            else: parts.append(text)
            parts.append('')
        else:
            parts.append(text); parts.append('')
    elif child.tag == qn('w:tbl'):
        if not seen_first_h1:
            continue
        content_index = False
        t = Table(child, doc)
        parts.append(''); parts.append(table_md(t)); parts.append('')

out = '\n'.join(parts).rstrip() + '\n'
MD.write_text(out, encoding='utf-8')
print('wrote', MD, len(out), 'images', img_i)
