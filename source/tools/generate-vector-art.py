"""Build the vector case illustrations.

The town layer is the public-domain Openclipart "Guangzhou Houses" vector
(rejon, 2010).  It is embedded as a vector data URI, then layered with vector
foregrounds, gradients, filters and paper/hatching textures.
"""
from __future__ import annotations

import re
from lxml import etree
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "v2" / "assets" / "art"
EXT = ROOT / "external" / "art-src" / "guangzhou-city.svg"


def _city_root() -> str:
    tree = etree.parse(str(EXT))
    root = tree.getroot()
    for parent in list(root.iter()):
        for child in list(parent):
            tag = str(child.tag)
            if tag.endswith("metadata") or tag.endswith("namedview") or child.get("id") == "path2844":
                parent.remove(child)
    return etree.tostring(root, encoding="unicode")


CITY_ROOT = _city_root()

BASE = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 600">
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#12171b"/><stop offset=".62" stop-color="#38291e"/><stop offset="1" stop-color="#5c3f2a"/>
  </linearGradient>
  <radialGradient id="moon"><stop offset="0" stop-color="#f1e2bc"/><stop offset=".65" stop-color="#d8bd86"/><stop offset="1" stop-color="#d8bd86" stop-opacity="0"/></radialGradient>
  <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d0b08" stop-opacity="0"/><stop offset=".75" stop-color="#0d0b08" stop-opacity=".78"/><stop offset="1" stop-color="#0d0b08" stop-opacity=".96"/></linearGradient>
  <linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5e4026"/><stop offset="1" stop-color="#271a10"/></linearGradient>
  <linearGradient id="stone" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7a5d38"/><stop offset=".5" stop-color="#3a2a1b"/><stop offset="1" stop-color="#18110b"/></linearGradient>
  <linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#243b38"/><stop offset="1" stop-color="#09100f"/></linearGradient>
  <linearGradient id="roof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a4930"/><stop offset="1" stop-color="#21160e"/></linearGradient>
  <linearGradient id="wall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4b3520"/><stop offset=".6" stop-color="#241911"/><stop offset="1" stop-color="#120d09"/></linearGradient>
  <linearGradient id="car" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#343c3b"/><stop offset=".5" stop-color="#111515"/><stop offset="1" stop-color="#060707"/></linearGradient>
  <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#526463"/><stop offset="1" stop-color="#131c1d"/></linearGradient>
  <linearGradient id="sack" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9c7a45"/><stop offset=".55" stop-color="#6d532f"/><stop offset="1" stop-color="#3a2a18"/></linearGradient>
  <linearGradient id="cabWood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6b4829"/><stop offset=".55" stop-color="#3c2817"/><stop offset="1" stop-color="#1b120b"/></linearGradient>
  <linearGradient id="drawer" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a4526"/><stop offset="1" stop-color="#2e1d11"/></linearGradient>
  <radialGradient id="vignette" cx=".5" cy=".45" r=".78"><stop offset=".52" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></radialGradient>
  <pattern id="brick" width="36" height="20" patternUnits="userSpaceOnUse"><path d="M0 10 H36 M18 0 V20" stroke="#0c0805" stroke-width="1.2" opacity=".45"/></pattern>
  <pattern id="woodgrain" width="160" height="16" patternUnits="userSpaceOnUse"><path d="M0 5 Q40 1 80 5 T160 5 M0 12 Q40 8 80 12 T160 12" stroke="#1a0f08" stroke-width="1" fill="none" opacity=".35"/></pattern>
  <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c2117"/><stop offset=".55" stop-color="#19130e"/><stop offset="1" stop-color="#0b0806"/></linearGradient>
  <linearGradient id="sideShade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffe2ad" stop-opacity=".1"/><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></linearGradient>
  <linearGradient id="paperShade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f5e8c8"/><stop offset="1" stop-color="#a58b60"/></linearGradient>
  <radialGradient id="lampRay" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd58c" stop-opacity=".38"/><stop offset=".6" stop-color="#d49a4a" stop-opacity=".12"/><stop offset="1" stop-color="#d49a4a" stop-opacity="0"/></radialGradient>
  <filter id="softShadow"><feDropShadow dx="0" dy="14" stdDeviation="12" flood-color="#000" flood-opacity=".55"/></filter>
  <filter id="smallShadow"><feDropShadow dx="0" dy="5" stdDeviation="4" flood-color="#000" flood-opacity=".6"/></filter>
  <linearGradient id="metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7d6037"/><stop offset="1" stop-color="#1b1510"/></linearGradient>
  <filter id="cityBlur"><feGaussianBlur stdDeviation="1.15"/></filter>
  <filter id="blur"><feGaussianBlur stdDeviation="18"/></filter>
  <filter id="blur6"><feGaussianBlur stdDeviation="6"/></filter>
  <filter id="glow"><feGaussianBlur stdDeviation="10" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <pattern id="hatch" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M-2 12 L12 -2 M2 16 L16 2" stroke="#b39258" stroke-width="1" opacity=".11"/></pattern>
  <pattern id="grain" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".7" fill="#f1e2bc" opacity=".09"/><circle cx="4" cy="3" r=".5" fill="#000" opacity=".18"/></pattern>
  <linearGradient id="rain" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ca8a3" stop-opacity=".35"/><stop offset="1" stop-color="#9ca8a3" stop-opacity="0"/></linearGradient>
</defs>
<rect width="1600" height="600" fill="url(#sky)"/>
__STARS__
<rect width="1600" height="600" fill="url(#hatch)" opacity=".55"/>
__SCENE__
<rect width="1600" height="600" fill="url(#grain)" opacity=".8"/>
<rect width="1600" height="600" fill="none" stroke="#0d0906" stroke-width="36" opacity=".55"/>
<rect x="0" y="0" width="1600" height="600" fill="url(#vignette)"/>
</svg>"""

STARS = """<g fill="#e2d1aa"><circle cx="140" cy="70" r="1.4" opacity=".5"/><circle cx="320" cy="120" r="1" opacity=".4"/><circle cx="510" cy="58" r="1.2" opacity=".45"/><circle cx="700" cy="90" r=".9" opacity=".4"/><circle cx="880" cy="50" r="1.3" opacity=".5"/><circle cx="1080" cy="110" r="1" opacity=".4"/><circle cx="1280" cy="66" r="1.5" opacity=".5"/><circle cx="1450" cy="130" r="1" opacity=".35"/><circle cx="220" cy="180" r=".8" opacity=".35"/><circle cx="630" cy="150" r="1.1" opacity=".35"/><circle cx="1510" cy="50" r="1.1" opacity=".4"/></g>"""


def city(x: int, y: int, w: int, h: int, opacity: float = 0.32) -> str:
    inner = CITY_ROOT.replace('<svg ', f'<svg x="{x}" y="{y}" width="{w}" height="{h}" preserveAspectRatio="xMidYMax slice" opacity="{opacity}" ', 1)
    return f'<g filter="url(#cityBlur)">{inner}</g>'


def moon(cx: int = 1260, cy: int = 112, r: int = 46) -> str:
    return f'<circle cx="{cx}" cy="{cy}" r="{r * 2.8}" fill="url(#moon)" opacity=".18"/><circle cx="{cx}" cy="{cy}" r="{r}" fill="#e7d6ae" opacity=".92"/><circle cx="{cx - 14}" cy="{cy - 10}" r="9" fill="#c5ad80" opacity=".3"/>'


def tree(x: int, y: int, h: int, flip: int = 1) -> str:
    return f"""<g fill="none" stroke="#17110c" stroke-linecap="round">
<path d="M{x} {y} C{x - 8} {y - h * .3} {x + 10 * flip} {y - h * .55} {x + 4 * flip} {y - h}" stroke-width="{max(5, h * .035):.1f}"/>
<path d="M{x + 2 * flip} {y - h * .5} C{x - 54 * flip} {y - h * .66} {x - 76 * flip} {y - h * .78} {x - 92 * flip} {y - h * .82}" stroke-width="4"/>
<path d="M{x - 50 * flip} {y - h * .64} C{x - 96 * flip} {y - h * .8} {x - 120 * flip} {y - h * .84} {x - 137 * flip} {y - h * .75}" stroke-width="3"/>
<path d="M{x + 4 * flip} {y - h * .58} C{x + 56 * flip} {y - h * .73} {x + 88 * flip} {y - h * .8} {x + 104 * flip} {y - h * .75}" stroke-width="3.5"/>
<path d="M{x + 58 * flip} {y - h * .75} C{x + 92 * flip} {y - h * .9} {x + 118 * flip} {y - h * .9} {x + 133 * flip} {y - h * .83}" stroke-width="2.5"/>
<path d="M{x - 80 * flip} {y - h * .79} C{x - 106 * flip} {y - h * .92} {x - 126 * flip} {y - h * .91} {x - 146 * flip} {y - h * .86}" stroke-width="2"/>
</g>"""


def tree_pine(x: int, y: int, h: int) -> str:
    return f"""<path d="M{x} {y - h} L{x - h * .24} {y - h * .32} L{x - h * .08} {y - h * .35} L{x - h * .36} {y} L{x + h * .36} {y} L{x + h * .08} {y - h * .35} L{x + h * .24} {y - h * .32}Z" fill="#17110c" opacity=".9"/>"""


def roof(x: int, y: int, w: int, rise: int) -> str:
    return f"""<path d="M{x} {y} L{x + w / 2} {y - rise} L{x + w} {y} L{x + w + 14} {y + 13} L{x + w / 2} {y - rise + 22} L{x - 14} {y + 13}Z" fill="url(#roof)" stroke="#a47b4c" stroke-width="3"/>
<g stroke="#b39258" stroke-width="1.3" opacity=".35">{''.join(f'<path d="M{x + w * i / 16} {y - 2} l{w / 34} {-rise * (1 - i / 16)}"/>' for i in range(3, 14))}</g>"""


def lantern(x: int, y: int, s: float = 1) -> str:
    return f"""<path d="M{x} {y - 44 * s} L{x} {y - 8 * s}" stroke="#5b3b24" stroke-width="2"/><circle cx="{x}" cy="{y + 12 * s}" r="{34 * s}" fill="#b24a2d" opacity=".16" filter="url(#blur)"/><rect x="{x - 12 * s}" y="{y - 8 * s}" width="{24 * s}" height="{34 * s}" rx="{10 * s}" fill="#9c3326" stroke="#d8a45c" stroke-width="2"/><path d="M{x - 7 * s} {y + 22 * s} L{x + 7 * s} {y + 22 * s}" stroke="#d8a45c" stroke-width="2"/>"""


def figure(x: int, y: int, s: float = 1) -> str:
    return f"""<g fill="#15100b"><circle cx="{x}" cy="{y - 82 * s}" r="{13 * s}"/><path d="M{x - 24 * s} {y - 60 * s} Q{x} {y - 76 * s} {x + 24 * s} {y - 60 * s} L{x + 16 * s} {y - 8 * s} L{x - 16 * s} {y - 8 * s}Z"/><path d="M{x - 8 * s} {y - 10 * s} L{x - 13 * s} {y + 24 * s} M{x + 8 * s} {y - 10 * s} L{x + 14 * s} {y + 24 * s}" stroke="#15100b" stroke-width="{6 * s}" stroke-linecap="round"/></g>"""


def well() -> str:
    return f"""<g>
<ellipse cx="650" cy="548" rx="295" ry="38" fill="#000" opacity=".58" filter="url(#blur)"/>
{roof(500, 305, 300, 74)}
<rect x="525" y="310" width="250" height="185" fill="url(#stone)" stroke="#947044" stroke-width="3"/><rect x="525" y="310" width="250" height="185" fill="url(#brick)" opacity=".55"/><path d="M724 310 L770 310 L770 486 L724 486Z" fill="#000" opacity=".32"/><path d="M534 314 L551 314 L551 478 L534 478Z" fill="#ffe8b8" opacity=".12"/><path d="M510 333 L790 333 L782 350 L518 350Z" fill="#000" opacity=".31"/>
<path d="M530 310 L530 495 M770 310 L770 495" stroke="#9b7040" stroke-width="7"/>
<path d="M644 310 L644 405" stroke="#b39258" stroke-width="2"/><circle cx="644" cy="418" r="16" fill="none" stroke="#b39258" stroke-width="3"/>
<ellipse cx="650" cy="485" rx="168" ry="66" fill="url(#stone)" stroke="#c09b62" stroke-width="6"/>
<ellipse cx="650" cy="480" rx="137" ry="48" fill="url(#water)" stroke="#7d6037" stroke-width="3"/>
<ellipse cx="650" cy="489" rx="92" ry="20" fill="#0c1211" opacity=".9"/><ellipse cx="650" cy="489" rx="54" ry="7" fill="#f0d9a4" opacity=".38" filter="url(#blur6)"/><path d="M528 350 Q650 332 772 350" fill="none" stroke="#ffedbf" opacity=".22" stroke-width="3"/><path d="M530 478 Q650 505 770 478" fill="none" stroke="#000" opacity=".5" stroke-width="7" filter="url(#blur6)"/>
<path d="M578 482 Q620 470 666 481 M622 493 Q670 503 716 490" fill="none" stroke="#a88a58" stroke-width="2" opacity=".55"/>
<g stroke="#c1a16a" stroke-width="1.4" opacity=".45">{''.join(f'<path d="M{x} 500 l8 26"/>' for x in range(510, 790, 22))}</g>
{lantern(1225, 330, 1)}
{figure(855, 512, .92)}
</g>"""


def marker_well() -> str:
    return f"""<g>
<path d="M0 390 L220 330 L440 366 L680 320 L900 362 L1140 320 L1390 360 L1600 336 L1600 600 L0 600Z" fill="#18140f"/>
<path d="M0 506 L390 470 L810 492 L1240 468 L1600 494 L1600 600 L0 600Z" fill="#120e0a"/>
{tree(100, 548, 410, 1)}
{tree(1530, 548, 360, -1)}
{tree_pine(400, 460, 180)}
{well()}
<path d="M40 496 L40 438 L420 428 L420 496 M50 460 L410 450 M50 480 L410 470" stroke="#44311f" stroke-width="3" fill="none"/>
<g fill="#13100c"><ellipse cx="1150" cy="470" rx="229" ry="30" opacity=".6"/></g>
<path d="M1240 352 C1350 330 1420 350 1495 330" fill="none" stroke="#6c4b2d" stroke-width="3"/>
<g fill="#4f3b28" opacity=".9"><path d="M1310 350 l42 -3 l8 52 l-44 5Z"/><path d="M1372 347 l44 -5 l10 58 l-48 7Z"/></g>
</g>"""



def reeds(x0: int, x1: int, base: int, count: int, height: int, color: str = "#130f0b") -> str:
    out = [f'<g fill="none" stroke="{color}" stroke-linecap="round" opacity=".9">']
    span = max(1, x1 - x0)
    for i in range(count):
        x = x0 + (i * 37 + 11) % span
        yy = base + (i * 17) % 28
        h = height * (0.45 + ((i * 29) % 55) / 100)
        lean = ((i * 23) % 31) - 15
        out.append(f'<path d="M{x} {yy} Q{x + lean * .3} {yy - h * .55} {x + lean} {yy - h}" stroke-width="{1.2 + (i % 3) * .55:.1f}"/>')
    out.append('</g>')
    return "".join(out)


def foreground_well() -> str:
    return f"""{reeds(-20, 300, 565, 34, 110)}{reeds(1340, 1620, 570, 30, 100)}<rect x="0" y="574" width="1600" height="26" fill="#0a0705" opacity=".65"/>"""


def foreground_moved() -> str:
    return f"""{reeds(-10, 250, 566, 28, 95)}{reeds(1380, 1620, 568, 28, 100)}<rect x="0" y="578" width="1600" height="22" fill="#090705" opacity=".75"/>"""


def foreground_market() -> str:
    return f"""{reeds(-10, 500, 566, 34, 85)}{reeds(1280, 1620, 568, 28, 90)}<rect x="0" y="580" width="1600" height="20" fill="#0a0705" opacity=".7"/>"""


def foreground_menu() -> str:
    return f"""{reeds(-20, 390, 584, 38, 76)}{reeds(1220, 1620, 584, 30, 76)}"""

def scene_well() -> str:
    return f"""{moon()}<g opacity=".28">{city(-60, 70, 1720, 400, .5)}</g>
<rect x="0" y="6" width="1600" height="600" fill="url(#fade)" opacity=".5"/>
{marker_well()}
<g opacity=".45" filter="url(#blur)"><ellipse cx="640" cy="530" rx="520" ry="46" fill="#bda47c"/><ellipse cx="1300" cy="550" rx="360" ry="35" fill="#806e58"/></g>
<g stroke="#6e6a57" stroke-width="1.2" opacity=".3">{''.join(f'<path d="M{x} {y} l-8 38"/>' for x, y in [(70, 500), (130, 530), (1790, 0), (1460, 500), (1520, 530), (1590, 520)])}</g>""" + foreground_well()


def garage() -> str:
    return f"""<g>
<ellipse cx="515" cy="505" rx="500" ry="42" fill="#000" opacity=".48" filter="url(#blur)"/>
<rect x="120" y="170" width="800" height="360" fill="url(#wall)" stroke="#675033" stroke-width="4"/><rect x="120" y="170" width="800" height="360" fill="url(#brick)" opacity=".38"/>
<path d="M70 180 L510 92 L965 180 L960 207 L510 128 L75 207Z" fill="url(#roof)" stroke="#a47b4c" stroke-width="3"/><path d="M90 184 L510 105 L955 184 L955 203 L510 132 L90 203Z" fill="#000" opacity=".25"/>
<g stroke="#b39258" stroke-width="1.2" opacity=".32">{''.join(f'<path d="M{90 + i * 23} 176 l10 {-35 + abs(19 - i) * .4}"/>' for i in range(38))}</g>
<rect x="250" y="248" width="530" height="235" fill="#120f0c" stroke="#7f5b33" stroke-width="3"/>
<g stroke="#4e3721" stroke-width="5">{''.join(f'<path d="M256 {250 + i * 36} L774 {250 + i * 36}"/>' for i in range(6))}</g>
<ellipse cx="520" cy="466" rx="255" ry="22" fill="#000" opacity=".82"/>
<path d="M292 455 L316 390 L382 357 L530 350 L588 390 L704 402 L744 455Z" fill="url(#car)" stroke="#b08a55" stroke-width="3"/><path d="M348 398 Q520 376 700 400" fill="none" stroke="#f6e4ba" opacity=".2" stroke-width="3"/><path d="M294 450 Q520 472 744 449" fill="none" stroke="#0a0a08" opacity=".65" stroke-width="8"/>
<path d="M382 390 L416 368 L520 366 L560 391Z" fill="url(#glass)" stroke="#7c613d" stroke-width="2"/>
<path d="M330 455 m-32 0 a32 32 0 1 0 64 0 a32 32 0 1 0 -64 0 M600 455 m-32 0 a32 32 0 1 0 64 0 a32 32 0 1 0 -64 0" fill="#090908" stroke="#8e6c40" stroke-width="4"/>
<ellipse cx="724" cy="425" rx="22" ry="11" fill="#d3a35f" opacity=".9" filter="url(#glow)"/><path d="M742 420 Q860 456 1050 486 L1050 530 Q840 496 712 448Z" fill="url(#lampRay)" opacity=".42"/>
<path d="M510 160 L510 235" stroke="#5f4329" stroke-width="2"/><path d="M476 235 L544 235 L524 252 L496 252Z" fill="#2c2015" stroke="#b39258" stroke-width="2"/>
<path d="M790 250 L900 250 L900 330 L790 330Z" fill="#3b2b1b" stroke="#a17a48" stroke-width="2"/><path d="M808 272 L880 272 M808 292 L860 292" stroke="#b39258" stroke-width="3" opacity=".55"/>
</g>"""


def scene_moved() -> str:
    rain = "".join(f'<path d="M{70 + (i * 137) % 1500} {40 + (i * 53) % 500} l-38 126" stroke="#c3c5b7" stroke-width="1" opacity="{.07 + (i % 4) * .025}"/>' for i in range(70))
    return f"""{moon(1280, 145, 40)}<g opacity=".2">{city(-100, 80, 1800, 400, .46)}</g>
<rect x="0" y="0" width="1600" height="600" fill="url(#fade)" opacity=".12"/>
{tree(80, 540, 380, 1)}{tree(1550, 540, 300, -1)}
{garage()}
<path d="M0 500 L1600 500 L1600 600 L0 600Z" fill="#17130e"/>
<g stroke="#6d4e32" stroke-width="2"><path d="M250 520 C360 532 470 500 560 520 S740 548 820 516"/><path d="M255 532 C370 544 478 512 566 532 S750 560 830 528"/><path d="M260 544 C376 556 484 524 572 544 S756 572 840 540"/></g>
<g stroke="#9c8758" stroke-width="2" opacity=".6"><path d="M1410 158 L1410 474" /><path d="M1410 164 L1320 164 L1296 188"/><ellipse cx="1296" cy="192" rx="19" ry="10" fill="#d1a25c" stroke="none"/></g>
<g fill="#5e5645" opacity=".45"><ellipse cx="360" cy="548" rx="116" ry="6"/><ellipse cx="710" cy="562" rx="160" ry="7"/><ellipse cx="1140" cy="548" rx="140" ry="6"/><ellipse cx="1390" cy="572" rx="110" ry="5"/></g>
{figure(1020, 552, 1.02)}
<path d="M0 486 L0 530 M120 490 L120 530 M240 494 L240 530 M360 498 L360 530 M480 501 L480 530" stroke="#3b2b1c" stroke-width="3"/>
<g>{rain}<rect width="1600" height="600" fill="url(#rain)" opacity=".12"/></g>"""


def study() -> str:
    return f"""<g>
<rect x="0" y="0" width="1600" height="600" fill="#261a12"/>
<rect x="0" y="518" width="1600" height="82" fill="url(#ground)"/>
<rect x="0" y="0" width="1600" height="84" fill="#17100c"/><path d="M0 86 L1600 86" stroke="#77532f" stroke-width="3"/>
<rect x="1030" y="112" width="460" height="316" fill="#182326" stroke="#684928" stroke-width="8"/>
<clipPath id="windowClip"><rect x="1038" y="120" width="444" height="300"/></clipPath>
<g clip-path="url(#windowClip)" opacity=".65">{city(840, 120, 800, 360, .55)}</g>
<rect x="1030" y="112" width="460" height="316" fill="none" stroke="#684928" stroke-width="8"/>
<g fill="none" stroke="#684928" stroke-width="6"><path d="M1140 112 L1140 430 M1280 112 L1280 430 M1032 266 L1508 266"/></g>
<g fill="#3d2619"><path d="M1038 108 L1125 108 L1100 250 L1048 432 L1038 432Z"/><path d="M1522 108 L1435 108 L1460 250 L1510 432 L1522 432Z"/></g>
<g stroke="#7b552f" stroke-width="2" opacity=".45">{''.join(f'<path d="M{1048 + i * 8} 120 L{1040 + i * 6} 426"/>' for i in range(7))}</g>
<rect x="40" y="112" width="230" height="392" fill="url(#wall)" stroke="#77532f" stroke-width="4"/>
<g>{''.join(f'<path d="M{48 + row * 4} {140 + row * 118} L249 {140 + row * 118}" stroke="#6f4d2d" stroke-width="3"/>' for row in range(3))}</g>
<g>{''.join(f'<rect x="{60 + c * 27}" y="{222 + row * 118 - 70 - ((c * 13 + row * 17) % 20)}" width="16" height="{70 + ((c * 13 + row * 17) % 20)}" fill="#3c2b1d" stroke="#8a6239" stroke-width="1"/>' for row in range(3) for c in range(7))}</g>
<ellipse cx="510" cy="505" rx="450" ry="44" fill="#000" opacity=".55" filter="url(#blur)"/>
<rect x="110" y="338" width="790" height="44" fill="url(#wood)" stroke="#b08a55" stroke-width="3"/><rect x="110" y="338" width="790" height="44" fill="url(#woodgrain)"/><rect x="110" y="338" width="790" height="9" fill="#f5dcac" opacity=".2"/><rect x="110" y="374" width="790" height="8" fill="#000" opacity=".35"/>
<path d="M150 382 L186 382 L174 603 L138 603Z M810 382 L850 382 L858 603 L818 603Z" fill="#2c1d13"/><path d="M150 382 L186 382 L180 470 L145 470Z" fill="#000" opacity=".35"/><path d="M810 382 L850 382 L850 470 L812 470Z" fill="#000" opacity=".35"/>
<path d="M270 310 L410 286 L436 340 L294 358Z" fill="#d5c29c" stroke="#65482c" stroke-width="2"/>
<path d="M430 300 L568 318 L548 370 L420 350Z" fill="#e0cfa9" stroke="#65482c" stroke-width="2"/>
<g stroke="#8b6942" stroke-width="2">{''.join(f'<path d="M{302 + i * 6} {316 + i * 2} L386 {303 + i * 3}"/>' for i in range(4))}</g>
<g stroke="#8b6942" stroke-width="2">{''.join(f'<path d="M{462} {326 + i * 7} L538 {337 + i * 7}"/>' for i in range(4))}</g>
<ellipse cx="633" cy="325" rx="33" ry="19" fill="#12100d" stroke="#d3a35f" stroke-width="2"/>
<path d="M690 320 L690 252" stroke="#302114" stroke-width="3"/><path d="M656 252 L724 252 L708 230 L674 230Z" fill="#e2c58c" stroke="#a57b45" stroke-width="2"/>
<circle cx="690" cy="248" r="92" fill="#d3a35f" opacity=".13" filter="url(#blur)"/>
<path d="M910 86 L910 300" stroke="#5a3d27" stroke-width="4"/><circle cx="910" cy="306" r="20" fill="none" stroke="#a27a48" stroke-width="5"/><circle cx="910" cy="334" r="23" fill="none" stroke="#a27a48" stroke-width="3"/>
<path d="M658 480 L860 480 M690 480 L690 600 M830 480 L830 600" stroke="#2c1d13" stroke-width="8"/>
<path d="M0 522 L1600 522 M0 546 L1600 546 M0 572 L1600 572 M0 596 L1600 596" stroke="#3d2a1c" stroke-width="2" opacity=".7"/>
{figure(1230, 552, .9)}
</g>"""


def scene_two() -> str:
    return f"""<g opacity=".3">{city(-50, 220, 1700, 420, .28)}</g>
<rect width="1600" height="600" fill="#120d09" opacity=".28"/>
{study()}
<g fill="#a39a83" opacity=".28"><path d="M1038 120 L1482 120 L1400 420 L1110 420Z"/></g>"""


def market() -> str:
    return f"""<g>
<ellipse cx="1110" cy="540" rx="610" ry="46" fill="#000" opacity=".48" filter="url(#blur)"/>
{roof(100, 244, 850, 94)}
<rect x="170" y="260" width="720" height="270" fill="url(#wall)" stroke="#76522e" stroke-width="3"/><rect x="170" y="260" width="720" height="270" fill="url(#brick)" opacity=".35"/>
<g fill="#17110d"><rect x="225" y="280" width="125" height="220" stroke="#6d4a29" stroke-width="2"/><rect x="500" y="280" width="125" height="220" stroke="#6d4a29" stroke-width="2"/></g>
<rect x="660" y="300" width="220" height="205" fill="#3e2b19" stroke="#a47a47" stroke-width="3"/>
<path d="M675 305 L865 305 L850 495 L690 495Z" fill="url(#lampRay)" opacity=".72"/><path d="M690 305 L710 305 L700 488 L678 488Z" fill="#000" opacity=".25"/>
<circle cx="780" cy="390" r="155" fill="#ca7b37" opacity=".12" filter="url(#blur)"/>
<g fill="url(#sack)" stroke="#b39258" stroke-width="2">
<ellipse cx="1050" cy="395" rx="66" ry="56"/><ellipse cx="1170" cy="365" rx="74" ry="68"/><ellipse cx="1305" cy="395" rx="70" ry="58"/><ellipse cx="1120" cy="460" rx="90" ry="50"/><ellipse cx="1255" cy="470" rx="65" ry="45"/>
</g>
<ellipse cx="1180" cy="505" rx="245" ry="42" fill="#9e7c43" opacity=".25"/><g filter="url(#blur6)" opacity=".34"><ellipse cx="1145" cy="352" rx="46" ry="26" fill="#ffe2ae"/><ellipse cx="1298" cy="382" rx="40" ry="22" fill="#ffe2ae"/><ellipse cx="1088" cy="402" rx="34" ry="18" fill="#ffe2ae"/></g><g fill="#000" opacity=".35"><ellipse cx="1130" cy="505" rx="85" ry="12"/><ellipse cx="1260" cy="514" rx="70" ry="10"/></g>
<g fill="#c09a5c" opacity=".7">{''.join(f'<circle cx="{1060 + (i * 37) % 480}" cy="{505 + (i * 19) % 40}" r="1.7"/>' for i in range(90))}</g>
<ellipse cx="300" cy="500" rx="230" ry="28" fill="#000" opacity=".55" filter="url(#blur)"/>
<rect x="120" y="430" width="350" height="28" fill="url(#wood)" stroke="#a47b4c" stroke-width="3"/><rect x="120" y="430" width="350" height="7" fill="#ffe7b5" opacity=".2"/><rect x="120" y="449" width="350" height="8" fill="#000" opacity=".35"/><path d="M160 458 L190 458 L176 605 L146 605Z M392 458 L424 458 L440 605 L408 605Z" fill="#291c12"/>
<path d="M215 366 L382 350 L400 424 L232 438Z" fill="#d5c39c" stroke="#6e4d2d" stroke-width="2"/>
<g stroke="#8e6a3e" stroke-width="2.2">{''.join(f'<path d="M{242} {380 + i * 11} L356 {369 + i * 9}"/>' for i in range(5))}</g>
<g stroke="#9e3629" stroke-width="4"><path d="M300 356 L314 434 M338 355 L352 430"/></g>
{lantern(980, 220, 1)}
<rect x="1110" y="170" width="260" height="110" fill="#ddc89e" stroke="#6b4b2d" stroke-width="2"/>
<g stroke="#6e5032" stroke-width="2">{''.join(f'<path d="M{1132} {190 + i * 15} L1338 {190 + i * 15}"/>' for i in range(5))}</g>
<g fill="#2e2116">{''.join(f'<circle cx="{1314}" cy="{190 + i * 15}" r="10"/>' for i in range(5))}</g>
<g fill="none" stroke="#3d2a1a" stroke-width="5"><path d="M80 350 L80 555 M430 350 L430 555 M1000 350 L1000 555 M1430 350 L1430 555"/></g>
{figure(760, 545, .82)}
</g>"""


def scene_seventh() -> str:
    return f"""{moon(1300, 100, 38)}<g opacity=".23">{city(-100, 80, 1800, 420, .42)}</g>
<rect x="0" y="0" width="1600" height="600" fill="url(#fade)" opacity=".16"/>
{market()}
<rect x="0" y="550" width="1600" height="50" fill="#100c08" opacity=".75"/>
<g opacity=".25" filter="url(#blur)"><ellipse cx="1110" cy="530" rx="420" ry="42" fill="#b79562"/></g>"""


def cabinet() -> str:
    return f"""<g>
<rect x="0" y="0" width="1600" height="600" fill="#231810"/>
<rect x="0" y="536" width="1600" height="64" fill="url(#ground)"/>
<rect x="70" y="100" width="360" height="280" fill="#162024" stroke="#684928" stroke-width="7"/>
<clipPath id="cabWin"><rect x="78" y="108" width="344" height="264"/></clipPath>
<g clip-path="url(#cabWin)" opacity=".55">{city(20, 80, 460, 320, .6)}</g>
<circle cx="215" cy="200" r="56" fill="#dcc79e" opacity=".5"/><g fill="none" stroke="#684928" stroke-width="5"><path d="M190 100 L190 380 M300 100 L300 380 M410 100 L410 380 M72 240 L428 240"/></g>
<path d="M80 380 L430 380 L660 555 L300 555Z" fill="#bfa980" opacity=".12"/>
<ellipse cx="1035" cy="536" rx="390" ry="34" fill="#000" opacity=".6" filter="url(#blur)"/>
<rect x="778" y="118" width="535" height="410" fill="url(#cabWood)" stroke="#8e653a" stroke-width="5"/><rect x="778" y="118" width="535" height="410" fill="url(#woodgrain)" opacity=".55"/>
<path d="M1313 118 L1352 118 L1352 520 L1313 520Z" fill="#1c110a" opacity=".65"/><path d="M740 122 L1348 122 L1380 94 L710 94Z" fill="#4d321d" stroke="#a07845" stroke-width="3"/>
<rect x="760" y="138" width="570" height="32" fill="#4f3420" stroke="#a07845" stroke-width="2"/>
<g>{''.join(f'<rect x="800" y="{180 + r * 94}" width="490" height="72" fill="#3c2918" stroke="#a07845" stroke-width="3"/><circle cx="1045" cy="{216 + r * 94}" r="9" fill="#bf9555"/>' for r in range(4))}</g>
<path d="M818 368 L1280 368 L1316 408 L850 414Z" fill="#090705" stroke="#b39258" stroke-width="3"/><path d="M850 414 L1316 408 L1316 420 L850 426Z" fill="#000" opacity=".45"/>
<path d="M850 414 L1316 408 L1316 474 L850 480Z" fill="#51351f" stroke="#a07845" stroke-width="3"/>
<path d="M920 360 L1140 348 L1178 388 L956 400Z" fill="#d5c29c" stroke="#60442a" stroke-width="2"/>
<path d="M620 478 L760 462 L790 506 L650 526Z" fill="#c7b38d" stroke="#60442a" stroke-width="2"/><path d="M700 480 L748 475 L760 500 L718 508Z" fill="#47301e"/>
<g fill="#d0632d" opacity=".7">{''.join(f'<ellipse cx="{490 + (i * 31) % 180}" cy="{510 + (i * 13) % 50}" rx="{4 + i % 5}" ry="2"/>' for i in range(22))}</g>
<circle cx="270" cy="545" r="210" fill="#d36a2e" opacity=".2" filter="url(#blur)"/><circle cx="255" cy="540" r="80" fill="#ff9d4f" opacity=".16" filter="url(#blur6)"/>
<path d="M1090 470 L1090 600 M1010 470 L1210 470 M1030 470 L1030 600" stroke="#24170f" stroke-width="8"/>
<path d="M0 540 L1600 540 M0 554 L1600 554 M0 568 L1600 568 M0 582 L1600 582" stroke="#4a3320" stroke-width="2" opacity=".65"/>
</g>"""


def scene_cabinet() -> str:
    return f"""{cabinet()}"""


def scene_menu() -> str:
    return f"""<g opacity=".72">{city(-80, 150, 1760, 500, .7)}</g>
<rect x="0" y="0" width="1600" height="600" fill="url(#fade)" opacity=".72"/>
{tree(90, 560, 420, 1)}{tree(1510, 560, 380, -1)}
{moon(1180, 130, 56)}
<path d="M0 520 L360 492 L760 516 L1120 494 L1600 520 L1600 600 L0 600Z" fill="#0f0c09" opacity=".9"/>
<ellipse cx="330" cy="530" rx="160" ry="36" fill="#21190f" stroke="#887044" stroke-width="4"/>
<ellipse cx="330" cy="528" rx="124" ry="22" fill="#0c1211" stroke="#6a4c2d" stroke-width="2"/>
<path d="M230 500 L230 410 L430 410 L430 500" fill="none" stroke="#6b4a2b" stroke-width="7"/>
<path d="M210 410 L330 350 L450 410 L446 428 L330 374 L214 428Z" fill="#2d1f14" stroke="#a07845" stroke-width="3"/>
{lantern(240, 438, 1)}{lantern(1240, 410, 1)}{lantern(1430, 418, 1)}
<g opacity=".55" filter="url(#blur)"><ellipse cx="760" cy="530" rx="740" ry="38" fill="#9b8060"/></g>""" + foreground_menu()


def depth_well() -> str:
    return f"""<g>
<ellipse cx="650" cy="545" rx="330" ry="38" fill="#000" opacity=".55" filter="url(#blur)"/>
<ellipse cx="1130" cy="548" rx="290" ry="34" fill="#000" opacity=".45" filter="url(#blur)"/>
<path d="M530 310 L530 486 L584 486 L584 310Z" fill="#ffe2ad" opacity=".07"/>
<path d="M714 310 L770 310 L770 486 L714 486Z" fill="#000" opacity=".28"/>
<path d="M524 310 L790 310 L806 330 L510 330Z" fill="#160f0a" opacity=".7"/>
<g fill="none" stroke="#d5b77b" opacity=".24">{''.join(f'<path d="M{535 + i * 19} 332 Q{545 + i * 19} 390 {535 + i * 19} 482"/>' for i in range(11))}</g>
<g fill="none" stroke="#20140c" opacity=".55">{''.join(f'<path d="M{530 + i * 20} 348 L{530 + i * 20} 486"/>' for i in range(12))}</g>
<ellipse cx="650" cy="480" rx="140" ry="48" fill="none" stroke="#d6b274" opacity=".3"/>
<path d="M550 480 Q610 464 650 480 T750 482" fill="none" stroke="#e5d09e" opacity=".25"/>
<path d="M566 493 Q630 485 716 492" fill="none" stroke="#e5d09e" opacity=".18"/>
<path d="M526 330 L510 330 L510 500 L526 500Z" fill="#000" opacity=".37"/>
<path d="M0 506 L1600 506 L1600 600 L0 600Z" fill="url(#ground)" opacity=".75"/>
<g fill="none" stroke="#6d5636" opacity=".22"><path d="M0 520 L1600 512 M0 540 L1600 530 M0 565 L1600 555"/></g>
<path d="M1160 348 L1580 338" stroke="#000" stroke-width="20" opacity=".18" filter="url(#blur)"/>
<g transform="rotate(-8 1280 360)"><rect x="1160" y="350" width="310" height="28" fill="#a17a48" opacity=".28"/></g>
</g>"""


def depth_moved() -> str:
    return f"""<g>
<ellipse cx="520" cy="478" rx="260" ry="26" fill="#000" opacity=".8"/>
<path d="M285 455 Q520 475 760 453 L760 470 Q520 494 285 470Z" fill="#000" opacity=".5"/>
<path d="M320 450 Q520 430 735 450" fill="none" stroke="#fff2cd" opacity=".18" stroke-width="3"/>
<path d="M332 405 Q530 382 716 405" fill="none" stroke="#f1dcae" opacity=".14" stroke-width="2"/>
<path d="M746 402 Q850 438 970 462 L970 508 Q830 484 730 455Z" fill="url(#lampRay)" opacity=".55" filter="url(#blur)"/>
<path d="M100 174 L510 90 L970 174 L970 196 L510 118 L100 196Z" fill="#000" opacity=".34"/>
<path d="M118 180 L510 102 L962 180" fill="none" stroke="#ffdf9f" opacity=".16" stroke-width="3"/>
<g fill="#000" opacity=".35"><path d="M80 500 L1600 500 L1600 600 L80 600Z"/></g>
<g fill="none" stroke="#c9b17c" opacity=".18"><path d="M110 510 C300 530 480 500 650 518 S960 540 1160 512 S1430 528 1600 510"/></g>
<ellipse cx="1296" cy="510" rx="230" ry="14" fill="#d4a25f" opacity=".08" filter="url(#blur)"/>
</g>"""


def depth_two() -> str:
    return f"""<g>
<rect x="0" y="520" width="1600" height="80" fill="url(#ground)" opacity=".9"/>
<g stroke="#6c4c2f" opacity=".3"><path d="M0 540 L1600 528 M0 560 L1600 548 M0 582 L1600 568"/></g>
<ellipse cx="500" cy="505" rx="440" ry="40" fill="#000" opacity=".55" filter="url(#blur)"/>
<ellipse cx="1080" cy="520" rx="320" ry="28" fill="#000" opacity=".4" filter="url(#blur)"/>
<path d="M108 338 L900 338 L900 360 L108 360Z" fill="#000" opacity=".35"/>
<path d="M120 382 L160 382 L146 606 L108 606Z" fill="#000" opacity=".5" filter="url(#blur)"/>
<path d="M806 382 L846 382 L860 606 L822 606Z" fill="#000" opacity=".45" filter="url(#blur)"/>
<g filter="url(#smallShadow)"><path d="M270 310 L410 286 L436 340 L294 358Z" fill="url(#paperShade)" stroke="#7f5c38" stroke-width="2"/><path d="M430 300 L568 318 L548 370 L420 350Z" fill="url(#paperShade)" stroke="#7f5c38" stroke-width="2"/></g>
<g opacity=".18" fill="#000"><path d="M280 338 L424 316 L438 340 L294 360Z"/><path d="M438 342 L566 350 L548 370 L420 350Z"/></g>
<rect x="640" y="382" width="170" height="26" fill="#000" opacity=".28" filter="url(#blur)"/>
<path d="M1040 112 L1500 112 L1500 138 L1040 138Z" fill="#000" opacity=".25"/>
<path d="M1040 420 L1500 420 L1500 444 L1040 444Z" fill="#000" opacity=".25"/>
<g fill="none" stroke="#e4c991" opacity=".12"><path d="M1030 110 L1500 110 M1040 112 L1040 440 M1490 112 L1490 440"/></g>
<g fill="none" stroke="#000" opacity=".4"><path d="M910 86 L910 304 M1070 86 L1070 480 M1120 86 L1120 480"/></g>
<ellipse cx="1280" cy="520" rx="180" ry="18" fill="#000" opacity=".4"/>
</g>"""


def depth_seventh() -> str:
    return f"""<g>
<ellipse cx="1110" cy="540" rx="620" ry="46" fill="#000" opacity=".48" filter="url(#blur)"/>
<path d="M100 260 L100 518 L154 518 L154 260Z" fill="#000" opacity=".32"/>
<path d="M832 260 L886 260 L886 518 L832 518Z" fill="#000" opacity=".38"/>
<path d="M930 280 L1250 280 L1250 330 L930 330Z" fill="#000" opacity=".26"/>
<g filter="url(#smallShadow)">
<path d="M215 366 L382 350 L400 424 L232 438Z" fill="url(#paperShade)" stroke="#6e4d2d" stroke-width="2"/>
</g>
<path d="M225 426 L405 410 L414 430 L236 446Z" fill="#000" opacity=".3" filter="url(#blur)"/>
<path d="M1040 430 Q1210 410 1390 436 L1390 472 Q1210 448 1040 468Z" fill="#000" opacity=".46"/>
<g fill="none" stroke="#f0d498" opacity=".2"><path d="M1070 395 Q1160 370 1250 398 M1100 452 Q1200 428 1320 460"/></g>
<path d="M90 260 L900 260 L900 280 L90 280Z" fill="#000" opacity=".4"/>
<path d="M120 244 L540 154 L960 244 L960 264 L540 186 L120 264Z" fill="#000" opacity=".25"/>
<g fill="none" stroke="#f1d596" opacity=".12"><path d="M980 220 L1140 220 L1140 330 M1000 350 L1450 350"/></g>
</g>"""


def depth_cabinet() -> str:
    return f"""<g>
<ellipse cx="1035" cy="542" rx="390" ry="34" fill="#000" opacity=".58" filter="url(#blur)"/>
<path d="M1313 118 L1313 520 L1360 520 L1360 118Z" fill="#000" opacity=".3"/>
<path d="M778 118 L1313 118 L1313 150 L778 150Z" fill="#000" opacity=".26"/>
<g fill="#000" opacity=".37"><path d="M800 252 L1290 252 L1290 266 L800 266Z"/><path d="M800 346 L1290 346 L1290 360 L800 360Z"/><path d="M800 440 L1290 440 L1290 454 L800 454Z"/></g>
<g fill="none" stroke="#f2d49a" opacity=".16"><path d="M800 180 L1290 180 M800 274 L1290 274 M800 368 L1290 368 M800 462 L1290 462"/></g>
<path d="M0 540 L1600 540 L1600 600 L0 600Z" fill="url(#ground)" opacity=".86"/>
<g fill="none" stroke="#6d4d2d" opacity=".28"><path d="M0 558 L1600 552 M0 578 L1600 570"/></g>
<path d="M70 100 L430 100 L430 382 L70 382Z" fill="#000" opacity=".28"/>
<path d="M70 382 L430 382 L660 555 L300 555Z" fill="url(#lampRay)" opacity=".4"/>
<path d="M620 478 L760 462 L790 506 L650 526Z" fill="none" stroke="#e0bd7e" opacity=".25"/>
<path d="M700 480 L748 475 L760 500 L718 508Z" fill="#000" opacity=".3"/>
<path d="M920 360 L1140 348 L1178 388 L956 400Z" fill="#000" opacity=".3" filter="url(#blur)"/>
<path d="M1010 470 L1210 470 L1210 486 L1010 486Z" fill="#000" opacity=".4"/>
<g filter="url(#blur)" opacity=".35"><path d="M460 520 Q560 480 660 520" fill="none" stroke="#ea7a39" stroke-width="22"/></g>
</g>"""



SCENES = {
    "case-well.svg": scene_well(),
    "case-moved.svg": scene_moved(),
    "case-two.svg": scene_two(),
    "case-seventh.svg": scene_seventh(),
    "case-cabinet.svg": scene_cabinet(),
    "menu-town.svg": scene_menu(),
}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, scene in SCENES.items():
        text = BASE.replace("__STARS__", STARS).replace("__SCENE__", scene)
        (OUT / name).write_text(text, encoding="utf-8")
        print("wrote", name, len(text))


if __name__ == "__main__":
    main()
